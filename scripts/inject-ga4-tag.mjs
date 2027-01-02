import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const MARKER = 'data-pra-consent';
const consentTag =
  '<link rel="stylesheet" href="/pra-consent.css" />\n' +
  '<script src="/pra-consent.js" defer ' + MARKER + '></script>';

async function collectHtmlFiles(directory, relativeDirectory = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);
    const relativePath = path.join(relativeDirectory, entry.name);

    if (entry.isDirectory()) {
      files.push(
        ...(await collectHtmlFiles(absolutePath, relativePath)),
      );
      continue;
    }

    if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) {
      files.push({
        absolutePath,
        relativePath,
      });
    }
  }

  return files;
}

function isAdminHtml(relativePath) {
  const segments = relativePath.split(path.sep);
  return (
    segments.some((segment) => segment.toLowerCase() === 'admin') ||
    path.basename(relativePath).toLowerCase() === 'admin.html'
  );
}

function hasExpectedTag(html, relativePath) {
  const hasMarker = html.includes(MARKER);
  if (!hasMarker) {
    throw new Error(
      'Consent verification failed for dist/' + relativePath +
      ': consent bootstrap marker is missing.',
    );
  }
}

async function main() {
  const htmlFiles = await collectHtmlFiles(DIST_DIR);

  if (htmlFiles.length === 0) {
    throw new Error('No HTML files were found in the dist directory.');
  }

  let taggedCount = 0;
  let skippedAdminCount = 0;

  for (const file of htmlFiles) {
    const relativePath = file.relativePath;

    if (isAdminHtml(relativePath)) {
      skippedAdminCount += 1;
      continue;
    }

    const html = await readFile(file.absolutePath, 'utf8');
    if (html.includes(MARKER)) {
      hasExpectedTag(html, relativePath);
      continue;
    }

    if (!/<\/head\s*>/i.test(html)) {
      throw new Error(
        'Cannot inject GA4 into dist/' + relativePath +
        ': closing </head> tag is missing.',
      );
    }

    const updatedHtml = html.replace(
      /<\/head\s*>/i,
      consentTag + '\n</head>',
    );

    await writeFile(file.absolutePath, updatedHtml, 'utf8');
    hasExpectedTag(updatedHtml, relativePath);
    taggedCount += 1;
  }

  const requiredFiles = [
    'index.html',
    'about.html',
    'services/manual-vector-tracing.html',
    'de/index.html',
    'brief.html',
  ];

  for (const relativePath of requiredFiles) {
    const absolutePath = path.join(DIST_DIR, relativePath);
    const html = await readFile(absolutePath, 'utf8');
    hasExpectedTag(html, relativePath);
  }

  console.log(
    'Consent build injection complete: ' +
    taggedCount + ' HTML file(s) tagged; ' +
    skippedAdminCount + ' admin HTML file(s) skipped.',
  );
  console.log(
    'Verified required public pages: ' + requiredFiles.join(', '),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
