import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startTestServer, TEST_ORIGIN, type TestServer } from './helpers.ts';

let srv: TestServer;
before(async () => {
  srv = await startTestServer();
});
after(async () => {
  await srv.close();
});

const tokenFrom = (link: string) => new URL(link).searchParams.get('token')!;

describe('sessions', () => {
  test('login sets an httpOnly session cookie and /me restores the user', async () => {
    const c = srv.client();
    const res = await c.post('/api/auth/login', { email: 'reader@mmsplus.ng', password: 'Demo-Password-123' });
    assert.equal(res.status, 200);
    const cookie = res.headers.getSetCookie().find((h) => h.startsWith('mms_session='))!;
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.equal(res.json.user.email, 'reader@mmsplus.ng');

    const me = await c.get('/api/auth/me');
    assert.equal(me.json.user.id, 'usr-reader-active');
    assert.ok(me.json.wallet.totalCredits > 0);
  });

  test('a session token is not accepted in a Bearer header', async () => {
    const c = srv.client();
    await c.login('reader@mmsplus.ng');
    const token = c.cookie!.split('=')[1];
    const anon = srv.client();
    const me = await anon.request('GET', '/api/auth/me', undefined, { Authorization: `Bearer ${token}` });
    assert.equal(me.json.user, null);
  });

  test('wrong password is rejected with a generic message', async () => {
    const res = await srv.client().post('/api/auth/login', { email: 'reader@mmsplus.ng', password: 'nope-nope' });
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'Incorrect email or password.');
  });

  test('logout-all signs out every session', async () => {
    const a = srv.client();
    const b = srv.client();
    await a.login('zainab@mmsplus.ng');
    await b.login('zainab@mmsplus.ng');
    assert.equal((await a.post('/api/auth/logout-all')).status, 200);
    assert.equal((await b.get('/api/auth/me')).json.user, null);
  });

  test('a forged cookie is ignored', async () => {
    const c = srv.client();
    c.cookie = 'mms_session=eyJ1c2VySWQiOiJ1c3ItYWRtaW4tbmdvemkiLCJ2IjoxLCJleHAiOjk5OTk5OTk5OTk5OTl9.forged';
    assert.equal((await c.get('/api/auth/me')).json.user, null);
    assert.equal((await c.get('/api/admin/overview')).status, 401);
  });
});

describe('demo login', () => {
  test('is switched off unless ENABLE_DEMO_LOGIN is set', async () => {
    const res = await srv.client().post('/api/auth/demo-login', { demoUserId: 'usr-reader-active' });
    assert.equal(res.status, 404);
  });

  test('never offers the admin account', async () => {
    const demo = await startTestServer({ env: { ENABLE_DEMO_LOGIN: 'true' } });
    try {
      const ok = await demo.client().post('/api/auth/demo-login', { demoUserId: 'usr-reader-active' });
      assert.equal(ok.status, 200);
      const adminTry = await demo.client().post('/api/auth/demo-login', { demoUserId: 'usr-admin-ngozi' });
      assert.equal(adminTry.status, 400);
    } finally {
      await demo.close();
    }
  });
});

describe('registration and email', () => {
  test('register, verify email, then reset password', async () => {
    const c = srv.client();
    const reg = await c.post('/api/auth/register', { name: 'Ada Lovelace', email: 'Ada@Example.com', password: 'first-password-1' });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.user.email, 'ada@example.com');
    assert.equal(reg.json.user.emailVerified, false);

    const mail = srv.email.last('verify_email')!;
    assert.equal(mail.to, 'ada@example.com');
    assert.equal((await c.post('/api/auth/verify-email', { token: tokenFrom(mail.link) })).status, 200);
    assert.equal((await c.get('/api/auth/me')).json.user.emailVerified, true);
    // Tokens are single-use.
    assert.equal((await c.post('/api/auth/verify-email', { token: tokenFrom(mail.link) })).status, 400);

    const forgot = await srv.client().post('/api/auth/forgot-password', { email: 'ada@example.com' });
    assert.equal(forgot.status, 200);
    const reset = srv.email.last('reset_password')!;
    const r = await srv.client().post('/api/auth/reset-password', { token: tokenFrom(reset.link), password: 'second-password-2' });
    assert.equal(r.status, 200);

    // Old session is gone, old password fails, new one works.
    assert.equal((await c.get('/api/auth/me')).json.user, null);
    assert.equal((await srv.client().post('/api/auth/login', { email: 'ada@example.com', password: 'first-password-1' })).status, 401);
    assert.equal((await srv.client().post('/api/auth/login', { email: 'ada@example.com', password: 'second-password-2' })).status, 200);
  });

  test('forgot-password answers the same for unknown emails', async () => {
    const before = srv.email.sent.length;
    const res = await srv.client().post('/api/auth/forgot-password', { email: 'nobody@example.com' });
    assert.equal(res.status, 200);
    assert.equal(srv.email.sent.length, before);
  });

  test('duplicate email gets a clear 409', async () => {
    const res = await srv.client().post('/api/auth/register', { name: 'Someone', email: 'reader@mmsplus.ng', password: 'whatever-123' });
    assert.equal(res.status, 409);
  });

  test('input is validated', async () => {
    const res = await srv.client().post('/api/auth/register', { name: 'X', email: 'not-an-email', password: 'short' });
    assert.equal(res.status, 400);
    assert.ok(res.json.error);
  });

  test('signup cannot pick the admin role', async () => {
    const res = await srv.client().post('/api/auth/register', { name: 'Sneaky', email: 'sneaky@example.com', password: 'password-123', role: 'admin' });
    assert.equal(res.status, 201);
    assert.equal(res.json.user.role, 'reader');
  });
});

describe('request guards', () => {
  test('cross-site POSTs are blocked', async () => {
    const res = await srv.client().request('POST', '/api/auth/login', { email: 'reader@mmsplus.ng', password: 'x' }, { Origin: 'https://evil.example' });
    assert.equal(res.status, 403);
  });

  test('form-encoded POSTs are refused', async () => {
    const res = await srv.client().request('POST', '/api/auth/login', 'email=a&password=b', {
      Origin: TEST_ORIGIN,
      'Content-Type': 'application/x-www-form-urlencoded',
    });
    assert.equal(res.status, 415);
  });

  test('login is rate limited per email', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) {
      statuses.push((await srv.client().post('/api/auth/login', { email: 'exhausted@mmsplus.ng', password: `wrong-${i}` })).status);
    }
    assert.ok(statuses.includes(429), `expected a 429, got ${statuses.join(',')}`);
  });

  test('suspended users are signed out and cannot sign in', async () => {
    const admin = srv.client();
    await admin.login('admin@mmsplus.ng');
    const victim = srv.client();
    await victim.login('ibrahim@northernfreight.ng');
    assert.equal((await admin.patch('/api/admin/users/usr-r-1/status', { status: 'suspended' })).status, 200);
    assert.equal((await victim.get('/api/auth/me')).json.user, null);
    assert.equal((await srv.client().post('/api/auth/login', { email: 'ibrahim@northernfreight.ng', password: 'Demo-Password-123' })).status, 403);
    await admin.patch('/api/admin/users/usr-r-1/status', { status: 'active' });
  });

  test('security headers are set', async () => {
    const res = await srv.client().get('/api/health');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.ok(res.headers.get('content-security-policy'));
    assert.equal(res.headers.get('cache-control'), 'no-store');
  });
});
