import type { AppConfig } from './config.ts';
import type { AppContext } from './context.ts';
import type { Db } from './db/index.ts';
import { createEmailService } from './services/email.ts';
import { createPaystackClient } from './services/paystack.ts';

/** Builds the request context from config and a database connection. */
export function createContext(config: AppConfig, db: Db, overrides: Partial<AppContext> = {}): AppContext {
  return {
    db,
    config,
    paystack: createPaystackClient(config.paystackSecretKey),
    email: createEmailService(db, { apiKey: config.resendApiKey, from: config.emailFrom }),
    now: () => new Date(),
    ...overrides,
  };
}
