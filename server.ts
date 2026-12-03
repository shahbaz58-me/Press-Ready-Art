import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use((req: Request, res: Response, next) => {
    const reqPath = req.path.toLowerCase();
    if (
      reqPath === '/admin' ||
      reqPath.startsWith('/admin.') ||
      reqPath.startsWith('/admin/') ||
      reqPath === '/brief' ||
      reqPath.startsWith('/brief.') ||
      reqPath.startsWith('/brief/') ||
      reqPath === '/account' ||
      reqPath.startsWith('/account/') ||
      reqPath === '/portal' ||
      reqPath.startsWith('/portal/') ||
      reqPath.startsWith('/api/')
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true, backend: 'supabase' });
  });

  app.get(['/privacy-policy', '/privacy'], (req: Request, res: Response, next) => {
    if (process.env.NODE_ENV === 'production') {
      res.sendFile(path.resolve(__dirname, 'dist', 'privacy-policy.html'));
    } else {
      req.url = '/privacy-policy.html';
      next();
    }
  });

  app.get('/terms-of-service', (req: Request, res: Response, next) => {
    if (process.env.NODE_ENV === 'production') {
      res.sendFile(path.resolve(__dirname, 'dist', 'terms-of-service.html'));
    } else {
      req.url = '/terms-of-service.html';
      next();
    }
  });

  return app;
}

async function startServer(): Promise<void> {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

const isMainEntry =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainEntry) {
  void startServer();
}
