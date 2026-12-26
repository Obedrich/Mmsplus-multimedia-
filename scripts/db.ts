import fs from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from '../server/config.ts';
import { createPgliteDb, createPostgresDb, type Db } from '../server/db/index.ts';
import { loadEnvFiles } from '../server/env.ts';

/** Opens DATABASE_URL when set, otherwise the local PGlite database used by `npm run dev`. */
export async function openDatabase(): Promise<{ db: Db; label: string }> {
  loadEnvFiles();
  const url = loadConfig().databaseUrl;
  if (url) {
    const host = (() => {
      try {
        return new URL(url).host;
      } catch {
        return 'postgres';
      }
    })();
    return { db: createPostgresDb(url), label: `Postgres at ${host}` };
  }
  await fs.mkdir('data', { recursive: true });
  return { db: await createPgliteDb(path.resolve('data/pglite')), label: 'local PGlite (data/pglite)' };
}

/** True when the target looks like the live site's database. */
export function isProductionTarget(): boolean {
  return process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
}
