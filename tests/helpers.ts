import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../server/app.ts';
import { createContext } from '../server/bootstrap.ts';
import { loadConfig } from '../server/config.ts';
import type { AppContext } from '../server/context.ts';
import { createPgliteDb, type Db } from '../server/db/index.ts';
import { migrate } from '../server/db/migrations.ts';
import { seedDemoData } from '../server/seed/demo.ts';
import type { EmailService, EmailTemplate } from '../server/services/email.ts';
import { createPaystackClient } from '../server/services/paystack.ts';

export const TEST_ORIGIN = 'http://mms.test';
export const PAYSTACK_TEST_KEY = 'sk_test_fake_key_for_unit_tests';
export const DEMO_PASSWORD = 'Demo-Password-123';

type GatewayStatus = 'success' | 'failed' | 'abandoned' | 'pending';

/** A stand-in for api.paystack.co that records calls and answers from in-memory state. */
export function createFakePaystack() {
  const initialized = new Map<string, { amount: number; email: string }>();
  /** What /transaction/verify returns per reference; set by tests. */
  const outcomes = new Map<string, { status: GatewayStatus; amount?: number; currency?: string }>();
  const calls: Array<{ method: string; path: string; body: unknown }> = [];
  let transferStatus: 'pending' | 'success' | 'otp' = 'pending';
  let failTransfers = false;

  const reply = (data: unknown, ok = true, status = 200) =>
    new Response(JSON.stringify(ok ? { status: true, message: 'ok', data } : { status: false, message: String(data) }), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path: url.pathname + url.search, body });

    if (url.pathname === '/transaction/initialize') {
      initialized.set(body.reference, { amount: body.amount, email: body.email });
      return reply({ authorization_url: `https://checkout.paystack.test/${body.reference}`, reference: body.reference, access_code: 'x' });
    }
    if (url.pathname.startsWith('/transaction/verify/')) {
      const ref = decodeURIComponent(url.pathname.split('/').pop()!);
      const init = initialized.get(ref);
      if (!init) return reply('Transaction reference not found', false, 400);
      const o = outcomes.get(ref) ?? { status: 'pending' as const };
      return reply({
        id: 1000 + calls.length,
        status: o.status,
        reference: ref,
        amount: o.amount ?? init.amount,
        currency: o.currency ?? 'NGN',
        channel: 'card',
        gateway_response: o.status === 'success' ? 'Approved' : o.status === 'failed' ? 'Declined' : null,
        paid_at: o.status === 'success' ? new Date().toISOString() : null,
      });
    }
    if (url.pathname === '/bank') {
      return reply([
        { name: 'Guaranty Trust Bank', code: '058', active: true },
        { name: 'Access Bank', code: '044', active: true },
        { name: 'Old Bank', code: '999', active: false },
      ]);
    }
    if (url.pathname === '/bank/resolve') {
      const acct = url.searchParams.get('account_number');
      if (acct === '0000000000') return reply('Could not resolve account name', false, 422);
      return reply({ account_name: 'CHIDI OKAFOR', account_number: acct });
    }
    if (url.pathname === '/transferrecipient') return reply({ recipient_code: `RCP_${body.account_number}` });
    if (url.pathname === '/transfer') {
      if (failTransfers) return reply('Insufficient balance', false, 400);
      return reply({ transfer_code: `TRF_${body.reference}`, reference: body.reference, status: transferStatus, amount: body.amount });
    }
    return reply(`Unhandled fake Paystack path ${url.pathname}`, false, 404);
  }) as typeof fetch;

  return {
    fetch: fetchImpl,
    calls,
    outcomes,
    setTransferStatus: (s: typeof transferStatus) => (transferStatus = s),
    setFailTransfers: (v: boolean) => (failTransfers = v),
    /** Signs a webhook body the way Paystack does. */
    sign: (raw: string) => crypto.createHmac('sha512', PAYSTACK_TEST_KEY).update(raw).digest('hex'),
  };
}

export type FakePaystack = ReturnType<typeof createFakePaystack>;

export function createFakeEmail() {
  const sent: Array<EmailTemplate & { to: string }> = [];
  const service: EmailService = {
    configured: true,
    async send(to, message) {
      sent.push({ to, ...message });
    },
  };
  const last = <T extends EmailTemplate['template']>(template: T) =>
    [...sent].reverse().find((m) => m.template === template) as (Extract<EmailTemplate, { template: T }> & { to: string }) | undefined;
  return { service, sent, last };
}

/** Minimal cookie-keeping HTTP client for one browser session. */
export class TestClient {
  cookie: string | null = null;
  constructor(private baseUrl: string) {}

  async request(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Origin: TEST_ORIGIN,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      redirect: 'manual',
    });
    const setCookie = res.headers.getSetCookie();
    for (const c of setCookie) {
      const [pair] = c.split(';');
      const [name, value] = pair.split('=');
      if (name === 'mms_session') this.cookie = value ? `${name}=${value}` : null;
    }
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, json, text, headers: res.headers };
  }

  get(path: string) {
    return this.request('GET', path);
  }
  post(path: string, body: unknown = {}) {
    return this.request('POST', path, body);
  }
  put(path: string, body: unknown = {}) {
    return this.request('PUT', path, body);
  }
  patch(path: string, body: unknown = {}) {
    return this.request('PATCH', path, body);
  }
  delete(path: string) {
    return this.request('DELETE', path);
  }

  async login(email: string, password = DEMO_PASSWORD) {
    const res = await this.post('/api/auth/login', { email, password });
    if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
    return res;
  }
}

export interface TestServer {
  baseUrl: string;
  ctx: AppContext;
  db: Db;
  paystack: FakePaystack;
  email: ReturnType<typeof createFakeEmail>;
  /** Moves the server clock; null returns to real time. */
  setNow(date: Date | null): void;
  client(): TestClient;
  close(): Promise<void>;
}

export async function startTestServer(
  opts: { seed?: boolean; env?: Record<string, string>; paystack?: boolean } = {}
): Promise<TestServer> {
  const db = await createPgliteDb();
  await migrate(db);
  if (opts.seed !== false) await seedDemoData(db, { password: DEMO_PASSWORD });

  const config = loadConfig({ NODE_ENV: 'test', APP_URL: TEST_ORIGIN, CRON_SECRET: 'cron-test-secret', ...opts.env });
  const paystack = createFakePaystack();
  const email = createFakeEmail();
  let fixedNow: Date | null = null;
  const ctx = createContext(config, db, {
    paystack: createPaystackClient(opts.paystack === false ? null : PAYSTACK_TEST_KEY, paystack.fetch),
    email: email.service,
    now: () => fixedNow ?? new Date(),
  });
  const app = createApp(ctx, { loadTemplate: async () => '<html><head><title>x</title></head><body></body></html>' });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    baseUrl,
    ctx,
    db,
    paystack,
    email,
    setNow: (d) => (fixedNow = d),
    client: () => new TestClient(baseUrl),
    async close() {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await db.close();
    },
  };
}

/** A Lagos-time Thursday / Wednesday at noon, for payout rules. */
export const THURSDAY = new Date('2027-01-07T11:00:00.000Z');
export const WEDNESDAY = new Date('2027-01-06T11:00:00.000Z');
