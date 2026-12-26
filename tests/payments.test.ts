import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startTestServer, type TestServer } from './helpers.ts';

let srv: TestServer;
before(async () => {
  srv = await startTestServer();
});
after(async () => {
  await srv.close();
});

async function webhook(event: string, data: Record<string, unknown>, signature?: string) {
  const raw = JSON.stringify({ event, data });
  const res = await fetch(`${srv.baseUrl}/api/webhooks/paystack`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-paystack-signature': signature ?? srv.paystack.sign(raw) },
    body: raw,
  });
  return res.status;
}

describe('buying credits through Paystack', () => {
  test('initiate → Paystack success → verify credits the wallet exactly once', async () => {
    const c = srv.client();
    await c.login('exhausted@mmsplus.ng');
    const before = (await c.get('/api/auth/me')).json.wallet.totalCredits;

    const init = await c.post('/api/payments/initiate', { packageId: 'pkg-basic', paymentMethod: 'card' });
    assert.equal(init.status, 201);
    assert.match(init.json.authorizationUrl, /^https:\/\/checkout\.paystack\.test\//);
    const ref = init.json.payment.transactionRef;
    const sent = srv.paystack.calls.find((x) => x.path === '/transaction/initialize')!.body as Record<string, unknown>;
    assert.equal(sent.amount, 100000, 'amount is sent in kobo');
    assert.equal(sent.callback_url, 'http://mms.test/payments/callback');

    // Still pending at Paystack: nothing credited yet.
    const pending = await c.post('/api/payments/verify', { reference: ref });
    assert.equal(pending.status, 202);
    assert.equal(pending.json.wallet.totalCredits, before);

    srv.paystack.outcomes.set(ref, { status: 'success' });
    const ok = await c.post('/api/payments/verify', { reference: ref });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.status, 'verified');
    assert.equal(ok.json.wallet.totalCredits, before + 100);
    assert.equal(srv.email.last('purchase_receipt')?.to, 'exhausted@mmsplus.ng');

    // Callback replay and the webhook both arrive afterwards: no double credit.
    const again = await c.post('/api/payments/verify', { reference: ref });
    assert.equal(again.json.alreadyVerified, true);
    assert.equal(await webhook('charge.success', { reference: ref, amount: 100000 }), 200);
    const after = (await c.get('/api/auth/me')).json.wallet.totalCredits;
    assert.equal(after, before + 100);
  });

  test('first purchase by a referred reader rewards the referrer', async () => {
    // Tunde was referred by Amaka in the seed and just bought above.
    const amaka = srv.client();
    await amaka.login('reader@mmsplus.ng');
    const refs = await amaka.get('/api/referrals/me');
    const tunde = refs.json.referrals.find((r: { status: string }) => r.status === 'rewarded');
    assert.ok(tunde, 'Amaka should have a rewarded referral');
  });

  test('webhook alone can settle a payment (reader closed the tab)', async () => {
    const c = srv.client();
    await c.login('funke@lagosports.ng');
    const before = (await c.get('/api/auth/me')).json.wallet.totalCredits;
    const init = await c.post('/api/payments/initiate', { packageId: 'pkg-starter' });
    const ref = init.json.payment.transactionRef;
    srv.paystack.outcomes.set(ref, { status: 'success' });
    assert.equal(await webhook('charge.success', { reference: ref }), 200);
    // Exact replay of the same webhook is ignored.
    assert.equal(await webhook('charge.success', { reference: ref }), 200);
    assert.equal((await c.get('/api/auth/me')).json.wallet.totalCredits, before + 50);
  });

  test('a paid amount lower than the package price is refused and flagged', async () => {
    const c = srv.client();
    await c.login('emeka@onitshatrade.ng');
    const before = (await c.get('/api/auth/me')).json.wallet.totalCredits;
    const init = await c.post('/api/payments/initiate', { packageId: 'pkg-mega' });
    const ref = init.json.payment.transactionRef;
    srv.paystack.outcomes.set(ref, { status: 'success', amount: 100 });
    const res = await c.post('/api/payments/verify', { reference: ref });
    assert.equal(res.status, 402);
    assert.equal(res.json.wallet.totalCredits, before);
    const alert = await srv.db.one<{ alert_type: string }>('SELECT alert_type FROM fraud_alerts WHERE reference_id = $1', [ref]);
    assert.equal(alert?.alert_type, 'PAYMENT_AMOUNT_MISMATCH');
  });

  test('failed payments add nothing', async () => {
    const c = srv.client();
    await c.login('aisha@abujaenergy.ng');
    const before = (await c.get('/api/auth/me')).json.wallet.totalCredits;
    const init = await c.post('/api/payments/initiate', { packageId: 'pkg-basic' });
    const ref = init.json.payment.transactionRef;
    srv.paystack.outcomes.set(ref, { status: 'failed' });
    const res = await c.post('/api/payments/verify', { reference: ref });
    assert.equal(res.status, 402);
    assert.equal(res.json.status, 'failed');
    assert.equal((await c.get('/api/auth/me')).json.wallet.totalCredits, before);
  });

  test('webhooks with a bad signature are rejected', async () => {
    const c = srv.client();
    await c.login('sola@ibadancargo.ng');
    const init = await c.post('/api/payments/initiate', { packageId: 'pkg-basic' });
    const ref = init.json.payment.transactionRef;
    srv.paystack.outcomes.set(ref, { status: 'success' });
    assert.equal(await webhook('charge.success', { reference: ref }, 'deadbeef'), 401);
    const payment = await srv.db.one<{ status: string }>('SELECT status FROM payment_transactions WHERE transaction_ref = $1', [ref]);
    assert.equal(payment?.status, 'pending');
  });

  test('a reader cannot verify somebody else’s payment', async () => {
    const owner = srv.client();
    await owner.login('kemi@apapalogistics.ng');
    const ref = (await owner.post('/api/payments/initiate', { packageId: 'pkg-basic' })).json.payment.transactionRef;
    const other = srv.client();
    await other.login('reader@mmsplus.ng');
    assert.equal((await other.post('/api/payments/verify', { reference: ref })).status, 403);
  });

  test('without a Paystack key, buying is switched off (no simulated payments)', async () => {
    const off = await startTestServer({ paystack: false });
    try {
      const c = off.client();
      await c.login('reader@mmsplus.ng');
      assert.equal((await c.post('/api/payments/initiate', { packageId: 'pkg-basic' })).status, 503);
      assert.equal((await off.client().get('/api/settings/public')).json.paymentsEnabled, false);
    } finally {
      await off.close();
    }
  });
});
