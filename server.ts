import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createApiApp } from './server/app.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

async function startLocalServer() {
  const app = createApiApp();

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    // Ensure /ui serves the SPA cleanly under Vite dev middleware
    app.use('/ui', (req, res, next) => {
      if (req.path === '/' || req.path === '') {
        req.url = '/';
      }
      next();
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use('/ui/assets', express.static(path.join(distDir, 'assets')));
      app.use('/ui', express.static(distDir));
      app.use(express.static(distDir));
    }

    app.get(['/ui', '/ui/*', '*'], (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TikClean server listening on http://0.0.0.0:${PORT}`);
  });
}

startLocalServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
