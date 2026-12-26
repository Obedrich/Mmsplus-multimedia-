import fs from 'node:fs';
import dotenv from 'dotenv';

/** Loads .env.local then .env (first one wins), like Vite and `vercel env pull` expect. */
export function loadEnvFiles(): void {
  for (const file of ['.env.local', '.env']) {
    if (fs.existsSync(file)) dotenv.config({ path: file, quiet: true });
  }
}
