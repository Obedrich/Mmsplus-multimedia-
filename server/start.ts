import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { createApp } from './app.ts';
import { createContext } from './bootstrap.ts';
import { loadConfig } from './config.ts';
import { createPostgresDb } from './db/index.ts';
import { migrate } from './db/migrations.ts';
import { loadEnvFiles } from './env.ts';

/**
 * Self-hosted production server (any Node host): serves the built front end and the API.
 * Run `npm run build` first. Vercel does not use this file.
 */
async function main() {
  loadEnvFiles();
  const config = loadConfig();
  if (!config.databaseUrl) throw new Error('DATABASE_URL is required.');
  const db = createPostgresDb(config.databaseUrl);
  await migrate(db, (m) => console.log(`[start] ${m}`));

  const distDir = path.resolve('dist');
  const template = await fs.readFile(path.join(distDir, 'index.html'), 'utf8');
  const app = createApp(createContext(config, db), {
    loadTemplate: async () => template,
    mountFrontend: (a) => {
      a.use('/assets', express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y' }));
      a.use(express.static(distDir, { index: false }));
      a.get('/{*splat}', (_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8').send(template);
      });
    },
  });

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, () => console.log(`[start] MMS PLUS listening on port ${port}`));
}

main().catch((err) => {
  console.error('[start] Failed to start:', err);
  process.exit(1);
});
