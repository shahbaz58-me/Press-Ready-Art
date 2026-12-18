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
      reqPath === '/your-order' ||
      reqPath.startsWith('/your-order/') ||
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

  app.get('/services/color-separation-prepress', (_req: Request, res: Response) => {
    res.redirect(301, '/services/color-separations');
  });

  app.get('/services/packaging-dielines', (_req: Request, res: Response) => {
    res.redirect(301, '/services/custom-packaging-dieline-design');
  });

  app.get(['/privacy', '/privacy.html', '/privacy-policy.html'], (_req: Request, res: Response) => {
    res.redirect(301, '/privacy-policy');
  });

  app.get('/terms-of-service.html', (_req: Request, res: Response) => {
    res.redirect(301, '/terms-of-service');
  });

  app.get(['/authority-catalog', '/authority-catalog/', '/authority-catalog.html'], (_req: Request, res: Response) => {
    res.redirect(301, '/about');
  });

  app.get(['/de', '/germany', '/prepress-services-germany'], (_req: Request, res: Response) => {
    res.redirect(301, '/de/');
  });

  app.all('/sitemap.xml', async (req: Request, res: Response, next) => {
    try {
      // @ts-ignore
      const { onRequest } = await import('./functions/sitemap.xml.js');
      const fullUrl = `http://localhost:${PORT}${req.originalUrl}`;
      const request = new Request(fullUrl, {
        method: req.method,
        headers: req.headers as any,
      });
      const response = await onRequest({ request, env: {} });
      res.status(response.status);
      response.headers.forEach((val: string, key: string) => {
        res.setHeader(key, val);
      });
      const body = await response.text();
      res.send(body);
    } catch (err) {
      next(err);
    }
  });

  app.all(['/blog', '/blog/*'], async (req: Request, res: Response, next) => {
    try {
      // @ts-ignore
      const { onRequest } = await import('./functions/blog/[[slug]].js');
      const fullUrl = `http://localhost:${PORT}${req.originalUrl}`;
      const request = new Request(fullUrl, {
        method: req.method,
        headers: req.headers as any,
      });
      const pathname = req.path.replace(/^\/blog\/?/, '');
      const slugParam = pathname ? pathname.split('/').filter(Boolean) : [];
      const response = await onRequest({
        request,
        params: { slug: slugParam },
        env: {},
      });
      res.status(response.status);
      response.headers.forEach((val: string, key: string) => {
        res.setHeader(key, val);
      });
      const body = await response.text();
      res.send(body);
    } catch (err) {
      next(err);
    }
  });


  const staticHtmlRoutes: Record<string, string> = {
    '/about': 'about.html',
    '/your-order': 'brief.html',
    '/brief': 'brief.html',
    '/privacy-policy': 'privacy-policy.html',
    '/terms-of-service': 'terms-of-service.html',
    '/services/manual-vector-tracing': 'services/manual-vector-tracing.html',
    '/services/color-separations': 'services/color-separations.html',
    '/services/custom-packaging-dieline-design': 'services/custom-packaging-dieline-design.html',
    '/services/apparel-artwork': 'services/apparel-artwork.html',
    '/services/pod-prepress-vector-design': 'services/pod-prepress-vector-design.html',
    '/de/': 'de/index.html',
    '/de/services/verpackungsdruckvorstufe': 'de/services/verpackungsdruckvorstufe.html',
    '/de/services/manuelle-vektorisierung': 'de/services/manuelle-vektorisierung.html',
    '/de/services/farbseparation-druckvorstufe': 'de/services/farbseparation-druckvorstufe.html',
    '/de/services/textildruck-artwork': 'de/services/textildruck-artwork.html',
  };

  Object.entries(staticHtmlRoutes).forEach(([routePath, targetFile]) => {
    app.get(routePath, (req: Request, res: Response, next) => {
      if (process.env.NODE_ENV === 'production') {
        res.sendFile(path.resolve(__dirname, 'dist', targetFile));
      } else {
        req.url = '/' + targetFile;
        next();
      }
    });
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
