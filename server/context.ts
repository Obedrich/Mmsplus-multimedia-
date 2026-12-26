import type { AppConfig } from './config.ts';
import type { Db } from './db/index.ts';
import type { EmailService } from './services/email.ts';
import type { PaystackClient } from './services/paystack.ts';

/** Everything a route handler needs, passed in so tests can swap any part. */
export interface AppContext {
  db: Db;
  config: AppConfig;
  paystack: PaystackClient;
  email: EmailService;
  /** Returns the current time; tests override it to check Thursday rules. */
  now: () => Date;
}
