import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const MEASUREMENT_ID = 'G-PJY6ZE4B3T';
const LOADER_URL =
  'https://www.googletagmanager.com/gtag/js?id=' + MEASUREMENT_ID;
const MARKER = 'data-pra-ga4';

const loaderTag =
  '<script async src="' + LOADER_URL + '"></script>';

const configTag = [
  '<script ' + MARKER + '>',
  '  window.dataLayer = window.dataLayer || [];',
  '  window.gtag = window.gtag || function () {',
  '    window.dataLayer.push(arguments);',
  '  };',
  "  window.gtag('js', new Date());",
  "  window.gtag('config', '" + MEASUREMENT_ID + "');",
  '</script>',
].join('\n');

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

function findLoaderIds(html) {
  const matches = [
    ...html.matchAll(
      /https:\/\/www\.googletagmanager\.com\/gtag\/js\?[^"'<> \t\r\n]*[?&]id=([^&"'<> \t\r\n]+)/g,
    ),
  ];
  return matches.map((match) => match[1]);
}

function hasExpectedTag(html, relativePath) {
  const hasMarker = html.includes(MARKER);
  const hasId = html.includes(MEASUREMENT_ID);
  const hasLoader = html.includes(LOADER_URL);

  if (!hasMarker || !hasId || !hasLoader) {
    throw new Error(
      'GA4 verification failed for dist/' + relativePath +
      ': marker, Measurement ID, or gtag.js loader is missing.',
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
    const loaderIds = findLoaderIds(html);
    const conflictingIds = loaderIds.filter(
      (id) => id !== MEASUREMENT_ID,
    );

    if (conflictingIds.length > 0) {
      throw new Error(
        'Conflicting Google tag ID in dist/' + relativePath +
        ': found ' + conflictingIds.join(', ') +
        ', expected ' + MEASUREMENT_ID + '.',
      );
    }

    if (loaderIds.length > 1) {
      throw new Error(
        'Multiple gtag.js loaders found in dist/' + relativePath +
        '; refusing to create duplicate tracking.',
      );
    }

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

    const additions = [
      loaderIds.length === 0 ? loaderTag : '',
      configTag,
    ]
      .filter(Boolean)
      .join('\n');

    const updatedHtml = html.replace(
      /<\/head\s*>/i,
      additions + '\n</head>',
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
    'GA4 build injection complete: ' +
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
