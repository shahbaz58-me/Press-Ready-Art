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

  app.get(['/admin', '/admin/'], (_req: Request, res: Response) => {
    res.redirect(301, '/admin.html');
  });

  app.get('/packages.html', (_req: Request, res: Response) => {
    res.redirect(301, '/packages');
  });

  app.get(['/contact.html', '/contact-us', '/contact-us/'], (_req: Request, res: Response) => {
    res.redirect(301, '/contact');
  });

  app.get('/contact/', (req: Request, res: Response, next) => {
    if (req.originalUrl.split('?')[0] === '/contact/') {
      return res.redirect(301, '/contact');
    }
    next();
  });

  app.get(['/authority-catalog', '/authority-catalog/', '/authority-catalog.html'], (_req: Request, res: Response) => {
    res.redirect(301, '/about');
  });

  app.get('/services', (req: Request, res: Response, next) => {
    if (req.originalUrl.split('?')[0] === '/services') {
      return res.redirect(301, '/services/');
    }
    next();
  });

  app.get('/services/index.html', (_req: Request, res: Response) => {
    res.redirect(301, '/services/');
  });

  app.get(['/de', '/germany', '/prepress-services-germany'], (req: Request, res: Response, next) => {
    if (req.path === '/de/') return next();
    res.redirect(301, '/de/');
  });

  app.get('/de/leistungen', (req: Request, res: Response, next) => {
    if (req.originalUrl.split('?')[0] === '/de/leistungen') {
      return res.redirect(301, '/de/leistungen/');
    }
    next();
  });

  const germanServiceRedirects: Array<[string | string[], string]> = [
    [['/de/verpackungsdruckvorstufe', '/de/verpackungsdruckvorstufe/', '/de/verpackungsdruckvorstufe.html', '/de/services/verpackungsdruckvorstufe', '/de/services/verpackungsdruckvorstufe/', '/de/leistungen/verpackungsdruckvorstufe'], '/de/leistungen/verpackungsdruckvorstufe/'],
    [['/de/manuelle-vektorisierung', '/de/manuelle-vektorisierung/', '/de/manuelle-vektorisierung.html', '/de/services/manuelle-vektorisierung', '/de/services/manuelle-vektorisierung/', '/de/leistungen/manuelle-vektorisierung'], '/de/leistungen/manuelle-vektorisierung/'],
    [['/de/farbseparation', '/de/farbseparation/', '/de/farbseparation.html', '/de/services/farbseparation-druckvorstufe', '/de/services/farbseparation-druckvorstufe/', '/de/leistungen/farbseparation'], '/de/leistungen/farbseparation/'],
    [['/de/textildruck-artwork', '/de/textildruck-artwork/', '/de/textildruck-artwork.html', '/de/services/textildruck-artwork', '/de/services/textildruck-artwork/', '/de/leistungen/textildruck-artwork'], '/de/leistungen/textildruck-artwork/'],
    [['/de/pod-druckvorstufe', '/de/pod-druckvorstufe/', '/de/pod-druckvorstufe.html', '/de/leistungen/pod-druckvorstufe'], '/de/leistungen/pod-druckvorstufe/'],
  ];

  germanServiceRedirects.forEach(([sources, target]) => {
    app.get(sources, (req: Request, res: Response, next) => {
      if (req.originalUrl.split('?')[0] === target) return next();
      return res.redirect(301, target);
    });
  });

  app.get(['/HTML', '/HTML/', '/html', '/html/'], (_req: Request, res: Response) => {
    res.redirect(301, '/brief');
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
    '/contact': 'contact.html',
    '/packages': 'packages.html',
    '/services/': 'services/index.html',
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
    '/de/pakete': 'de/pakete.html',
    '/de/leistungen/': 'de/leistungen/index.html',
    '/de/leistungen/verpackungsdruckvorstufe/': 'de/leistungen/verpackungsdruckvorstufe/index.html',
    '/de/leistungen/manuelle-vektorisierung/': 'de/leistungen/manuelle-vektorisierung/index.html',
    '/de/leistungen/farbseparation/': 'de/leistungen/farbseparation/index.html',
    '/de/leistungen/pod-druckvorstufe/': 'de/leistungen/pod-druckvorstufe/index.html',
    '/de/leistungen/textildruck-artwork/': 'de/leistungen/textildruck-artwork/index.html',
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
    app.use((req: Request, res: Response, next) => {
      const reqPath = req.path;
      const isHtmlRequest =
        req.method === 'GET' &&
        (req.headers.accept || '').includes('text/html') &&
        !reqPath.startsWith('/@') &&
        !reqPath.startsWith('/src/') &&
        !reqPath.startsWith('/node_modules/') &&
        !reqPath.startsWith('/assets/') &&
        !reqPath.includes('.');
      const knownPaths = new Set([
        '/',
        '/about',
        '/contact',
        '/packages',
        '/services/',
        '/your-order',
        '/brief',
        '/privacy-policy',
        '/terms-of-service',
        '/blog',
        '/services/manual-vector-tracing',
        '/services/color-separations',
        '/services/custom-packaging-dieline-design',
        '/services/apparel-artwork',
        '/services/pod-prepress-vector-design',
        '/de/',
        '/de/pakete',
        '/de/leistungen/',
        '/de/leistungen/verpackungsdruckvorstufe/',
        '/de/leistungen/manuelle-vektorisierung/',
        '/de/leistungen/farbseparation/',
        '/de/leistungen/pod-druckvorstufe/',
        '/de/leistungen/textildruck-artwork/',
      ]);
      if (isHtmlRequest && !knownPaths.has(reqPath) && !reqPath.startsWith('/blog/')) {
        return res.status(404).sendFile(path.resolve(__dirname, 'public', '404.html'));
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.status(404).sendFile(path.resolve(distDir, '404.html'));
    });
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
