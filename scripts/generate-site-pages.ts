import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { renderAboutPageHtml } from '../src/site/AboutPage';
import { renderContactPageHtml } from '../src/site/ContactPage';
import { SERVICE_PAGES, ServiceRouteSlug } from '../src/site/data';
import {
  DE_SERVICE_CONFIGS,
  renderDeHomePageHtml,
  renderDePackagesPageHtml,
  renderDeServicePageHtml,
  renderDeServicesHubPageHtml,
} from '../src/site/german/pages';
import { renderHomePageHtml } from '../src/site/HomePage';
import {
  renderPrivacyPolicyPageHtml,
  renderTermsOfServicePageHtml,
} from '../src/site/LegalPages';
import { renderPackagesPageHtml } from '../src/site/PackagesPage';
import { renderServicePageHtml } from '../src/site/ServicePageTemplate';
import { renderServicesHubPageHtml } from '../src/site/ServicesHubPage';
// @ts-ignore
import { buildStaticSitemapXml } from '../functions/sitemap.xml.js';

async function generate() {
  const rootDir = process.cwd();
  const servicesDir = path.join(rootDir, 'services');
  const deDir = path.join(rootDir, 'public', 'de');
  const deLeistungenDir = path.join(deDir, 'leistungen');
  const deLegacyServicesDir = path.join(deDir, 'services');
  await mkdir(servicesDir, { recursive: true });
  await mkdir(deLeistungenDir, { recursive: true });

  await writeFile(path.join(rootDir, 'index.html'), renderHomePageHtml(), 'utf8');
  console.log('Generated index.html');

  await writeFile(path.join(rootDir, 'about.html'), renderAboutPageHtml(), 'utf8');
  console.log('Generated about.html');

  await writeFile(path.join(rootDir, 'contact.html'), renderContactPageHtml(), 'utf8');
  console.log('Generated contact.html');

  await writeFile(path.join(rootDir, 'packages.html'), renderPackagesPageHtml(), 'utf8');
  console.log('Generated packages.html');

  await writeFile(path.join(rootDir, 'privacy-policy.html'), renderPrivacyPolicyPageHtml(), 'utf8');
  console.log('Generated privacy-policy.html');

  await writeFile(path.join(rootDir, 'terms-of-service.html'), renderTermsOfServicePageHtml(), 'utf8');
  console.log('Generated terms-of-service.html');

  await writeFile(path.join(servicesDir, 'index.html'), renderServicesHubPageHtml(), 'utf8');
  console.log('Generated services/index.html');

  for (const slug of Object.keys(SERVICE_PAGES) as ServiceRouteSlug[]) {
    const config = SERVICE_PAGES[slug];
    const targetPath = path.join(servicesDir, `${slug}.html`);
    const html = renderServicePageHtml(config);
    await writeFile(targetPath, html, 'utf8');
    console.log(`Generated services/${slug}.html`);
  }

  // German /de/ hub, /de/pakete, /de/leistungen/ hub, and /de/leistungen/<slug>/ service pages
  await writeFile(path.join(deDir, 'index.html'), renderDeHomePageHtml(), 'utf8');
  console.log('Generated public/de/index.html');

  await writeFile(path.join(deDir, 'pakete.html'), renderDePackagesPageHtml(), 'utf8');
  console.log('Generated public/de/pakete.html');

  await writeFile(path.join(deLeistungenDir, 'index.html'), renderDeServicesHubPageHtml(), 'utf8');
  console.log('Generated public/de/leistungen/index.html');

  for (const config of DE_SERVICE_CONFIGS) {
    const slugDir = path.join(deLeistungenDir, config.slug);
    await mkdir(slugDir, { recursive: true });
    await writeFile(path.join(slugDir, 'index.html'), renderDeServicePageHtml(config, false), 'utf8');
    console.log(`Generated public/de/leistungen/${config.slug}/index.html`);

    // Remove legacy flat German HTML copies so 301 redirects handle old URLs cleanly
    await rm(path.join(deDir, `${config.slug}.html`), { force: true });
  }

  // Remove legacy /de/services/* duplicate HTML directory so 301 redirects always fire
  await rm(deLegacyServicesDir, { recursive: true, force: true });

  // Regenerate public/sitemap.xml from the single source of truth in functions/sitemap.xml.js
  await writeFile(path.join(rootDir, 'public', 'sitemap.xml'), buildStaticSitemapXml(), 'utf8');
  console.log('Generated public/sitemap.xml');
}

generate().catch((error) => {
  console.error('Failed to generate site pages:', error);
  process.exit(1);
});
