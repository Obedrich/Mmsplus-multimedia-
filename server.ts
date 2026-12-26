import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type { UserRole, UserStatus } from './src/types/mms.ts';
import { attachAuthLookup } from './server/auth.ts';
import { getDb } from './server/db.ts';
import { createApiRouter } from './server/routes.ts';

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT ?? 3000);
  const db = getDb();

  app.use(express.json({ limit: '1mb' }));

  app.use(
    attachAuthLookup((userId) => {
      const row = db
        .prepare('SELECT id, name, email, role, status FROM users WHERE id = ?')
        .get(userId) as
        | { id: string; name: string; email: string; role: UserRole; status: UserStatus }
        | undefined;
      return row;
    })
  );

  app.use('/api', createApiRouter(db));

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MMS PLUS server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MMS PLUS server:', err);
  process.exit(1);
});
