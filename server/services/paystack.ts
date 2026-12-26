import crypto from 'node:crypto';
import { HttpError } from '../http.ts';

/**
 * Thin client for the Paystack REST API (https://paystack.com/docs/api).
 * All amounts are in kobo. Every call goes through `fetchImpl` so tests can fake Paystack.
 */

export type PaystackChannel = 'card' | 'bank' | 'ussd' | 'bank_transfer' | 'mobile_money' | 'qr';

export interface InitializeInput {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  channels?: PaystackChannel[];
  metadata?: Record<string, unknown>;
}

export interface PaystackTransaction {
  status: 'success' | 'failed' | 'abandoned' | 'ongoing' | 'pending' | 'processing' | 'queued' | 'reversed';
  reference: string;
  amount: number;
  currency: string;
  channel: string | null;
  gateway_response: string | null;
  id: number;
  paid_at: string | null;
}

export interface PaystackTransfer {
  transfer_code: string;
  reference: string;
  status: 'pending' | 'success' | 'failed' | 'reversed' | 'otp' | 'received' | 'processing' | 'abandoned' | 'blocked' | 'rejected';
  amount: number;
}

export interface PaystackClient {
  readonly configured: boolean;
  initializeTransaction(input: InitializeInput): Promise<{ authorizationUrl: string; reference: string }>;
  verifyTransaction(reference: string): Promise<PaystackTransaction>;
  listBanks(): Promise<Array<{ name: string; code: string }>>;
  resolveAccount(accountNumber: string, bankCode: string): Promise<{ accountName: string; accountNumber: string }>;
  createTransferRecipient(input: { name: string; accountNumber: string; bankCode: string }): Promise<string>;
  initiateTransfer(input: { amountKobo: number; recipientCode: string; reference: string; reason: string }): Promise<PaystackTransfer>;
  /** True when the x-paystack-signature header matches the raw request body. */
  verifyWebhookSignature(rawBody: Buffer, signature: string | undefined): boolean;
}

const BASE_URL = 'https://api.paystack.co';

export function createPaystackClient(secretKey: string | null, fetchImpl: typeof fetch = fetch): PaystackClient {
  let bankCache: { at: number; banks: Array<{ name: string; code: string }> } | null = null;

  const call = async <T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> => {
    if (!secretKey) {
      throw new HttpError(503, 'Payments are not configured yet. Add PAYSTACK_SECRET_KEY to the server environment.');
    }
    let res: Response;
    try {
      res = await fetchImpl(`${BASE_URL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (err) {
      console.error('[paystack] network error', err);
      throw new HttpError(502, 'Could not reach Paystack. Please try again in a moment.');
    }
    const json = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: T };
    if (!res.ok || json.status === false) {
      throw new HttpError(res.status >= 500 ? 502 : 400, json.message || `Paystack request failed (${res.status}).`, {
        provider: 'paystack',
      });
    }
    return json.data as T;
  };

  return {
    configured: Boolean(secretKey),

    async initializeTransaction(input) {
      const data = await call<{ authorization_url: string; reference: string }>('POST', '/transaction/initialize', {
        email: input.email,
        amount: input.amountKobo,
        currency: 'NGN',
        reference: input.reference,
        callback_url: input.callbackUrl,
        channels: input.channels,
        metadata: input.metadata,
      });
      return { authorizationUrl: data.authorization_url, reference: data.reference };
    },

    async verifyTransaction(reference) {
      return call<PaystackTransaction>('GET', `/transaction/verify/${encodeURIComponent(reference)}`);
    },

    async listBanks() {
      if (bankCache && Date.now() - bankCache.at < 6 * 60 * 60 * 1000) return bankCache.banks;
      const data = await call<Array<{ name: string; code: string; active: boolean; is_deleted?: boolean }>>(
        'GET',
        '/bank?country=nigeria&currency=NGN&perPage=200'
      );
      const banks = data
        .filter((b) => b.active && !b.is_deleted)
        .map((b) => ({ name: b.name, code: b.code }))
        .sort((a, b) => a.name.localeCompare(b.name));
      bankCache = { at: Date.now(), banks };
      return banks;
    },

    async resolveAccount(accountNumber, bankCode) {
      const data = await call<{ account_name: string; account_number: string }>(
        'GET',
        `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`
      );
      return { accountName: data.account_name, accountNumber: data.account_number };
    },

    async createTransferRecipient(input) {
      const data = await call<{ recipient_code: string }>('POST', '/transferrecipient', {
        type: 'nuban',
        name: input.name,
        account_number: input.accountNumber,
        bank_code: input.bankCode,
        currency: 'NGN',
      });
      return data.recipient_code;
    },

    async initiateTransfer(input) {
      return call<PaystackTransfer>('POST', '/transfer', {
        source: 'balance',
        amount: input.amountKobo,
        recipient: input.recipientCode,
        reference: input.reference,
        reason: input.reason,
      });
    },

    verifyWebhookSignature(rawBody, signature) {
      if (!secretKey || !signature) return false;
      const expected = crypto.createHmac('sha512', secretKey).update(rawBody).digest('hex');
      const a = Buffer.from(signature);
      const b = Buffer.from(expected);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    },
  };
}
