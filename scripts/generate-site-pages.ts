import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { renderAboutPageHtml } from '../src/site/AboutPage';
import { SERVICE_PAGES, ServiceRouteSlug } from '../src/site/data';
import {
  DE_SERVICE_CONFIGS,
  renderDeHomePageHtml,
  renderDePackagesPageHtml,
  renderDeServicePageHtml,
} from '../src/site/german/pages';
import { renderHomePageHtml } from '../src/site/HomePage';
import {
  renderPrivacyPolicyPageHtml,
  renderTermsOfServicePageHtml,
} from '../src/site/LegalPages';
import { renderPackagesPageHtml } from '../src/site/PackagesPage';
import { renderServicePageHtml } from '../src/site/ServicePageTemplate';

async function generate() {
  const rootDir = process.cwd();
  const servicesDir = path.join(rootDir, 'services');
  const deDir = path.join(rootDir, 'public', 'de');
  const deServicesDir = path.join(deDir, 'services');
  await mkdir(servicesDir, { recursive: true });
  await mkdir(deServicesDir, { recursive: true });

  await writeFile(path.join(rootDir, 'index.html'), renderHomePageHtml(), 'utf8');
  console.log('Generated index.html');

  const aboutPath = path.join(rootDir, 'about.html');
  await writeFile(aboutPath, renderAboutPageHtml(), 'utf8');
  console.log('Generated about.html');

  await writeFile(path.join(rootDir, 'packages.html'), renderPackagesPageHtml(), 'utf8');
  console.log('Generated packages.html');

  await writeFile(path.join(rootDir, 'privacy-policy.html'), renderPrivacyPolicyPageHtml(), 'utf8');
  console.log('Generated privacy-policy.html');

  await writeFile(path.join(rootDir, 'terms-of-service.html'), renderTermsOfServicePageHtml(), 'utf8');
  console.log('Generated terms-of-service.html');

  for (const slug of Object.keys(SERVICE_PAGES) as ServiceRouteSlug[]) {
    const config = SERVICE_PAGES[slug];
    const targetPath = path.join(servicesDir, `${slug}.html`);
    const html = renderServicePageHtml(config);
    await writeFile(targetPath, html, 'utf8');
    console.log(`Generated services/${slug}.html`);
  }

  // German /de/ hub, canonical service pages, /de/pakete, and legacy /de/services/* aliases
  await writeFile(path.join(deDir, 'index.html'), renderDeHomePageHtml(), 'utf8');
  console.log('Generated public/de/index.html');

  await writeFile(path.join(deDir, 'pakete.html'), renderDePackagesPageHtml(), 'utf8');
  console.log('Generated public/de/pakete.html');

  for (const config of DE_SERVICE_CONFIGS) {
    await writeFile(path.join(deDir, `${config.slug}.html`), renderDeServicePageHtml(config, false), 'utf8');
    console.log(`Generated public/de/${config.slug}.html`);

    if (!config.legacyPath) continue;
    const legacyFile = path.basename(config.legacyPath) + '.html';
    await writeFile(path.join(deServicesDir, legacyFile), renderDeServicePageHtml(config, true), 'utf8');
    console.log(`Generated public/de/services/${legacyFile}`);
  }
}

generate().catch((error) => {
  console.error('Failed to generate site pages:', error);
  process.exit(1);
});
