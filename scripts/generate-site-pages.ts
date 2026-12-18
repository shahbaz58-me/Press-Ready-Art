import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { renderAboutPageHtml } from '../src/site/AboutPage';
import { SERVICE_PAGES, ServiceRouteSlug } from '../src/site/data';
import { renderHomePageHtml } from '../src/site/HomePage';
import { renderServicePageHtml } from '../src/site/ServicePageTemplate';

async function generate() {
  const rootDir = process.cwd();
  const servicesDir = path.join(rootDir, 'services');
  await mkdir(servicesDir, { recursive: true });

  await writeFile(path.join(rootDir, 'index.html'), renderHomePageHtml(), 'utf8');
  console.log('Generated index.html');

  const aboutPath = path.join(rootDir, 'about.html');
  await writeFile(aboutPath, renderAboutPageHtml(), 'utf8');
  console.log('Generated about.html');

  for (const slug of Object.keys(SERVICE_PAGES) as ServiceRouteSlug[]) {
    const config = SERVICE_PAGES[slug];
    const targetPath = path.join(servicesDir, `${slug}.html`);
    const html = renderServicePageHtml(config);
    await writeFile(targetPath, html, 'utf8');
    console.log(`Generated services/${slug}.html`);
  }
}

generate().catch((error) => {
  console.error('Failed to generate site pages:', error);
  process.exit(1);
});
