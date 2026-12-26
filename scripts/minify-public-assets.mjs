import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { transform } from 'esbuild';

const assets = [
  { source: 'public/agency-animations.js', output: 'dist/agency-animations.js', loader: 'js' },
  { source: 'public/agency-styles.css', output: 'dist/agency-styles.css', loader: 'css' },
  { source: 'public/brand-system.css', output: 'dist/brand-system.css', loader: 'css' },
  { source: 'public/blog.css', output: 'dist/blog.css', loader: 'css' },
  { source: 'public/de-styles.css', output: 'dist/de-styles.css', loader: 'css' },
  { source: 'public/de-site.js', output: 'dist/de-site.js', loader: 'js' },
  { source: 'public/de-packages.js', output: 'dist/de-packages.js', loader: 'js' },
];

const assetHashes = {};
for (const asset of assets) {
  const source = await readFile(asset.source, 'utf8');
  const options = { loader: asset.loader, minify: true, legalComments: 'none' };
  if (asset.loader === 'js') options.target = 'es2020';
  const result = await transform(source, options);
  await writeFile(asset.output, result.code, 'utf8');
  assetHashes[asset.output] = createHash('sha256').update(result.code).digest('hex').slice(0, 8);
  console.log('Minified ' + asset.source + ' -> ' + asset.output);
}

const STRUCTURAL_TAG =
  'html|head|meta|link|title|base|body|header|footer|main|nav|section|article|aside|ul|ol|li|div|form|fieldset|table|thead|tbody|tfoot|tr|td|th|picture|source|hr|br|script|style|noscript';
const BOTH_STRUCTURAL_GAP_RX = new RegExp(
  `(<(?:\\/?(?:${STRUCTURAL_TAG})|!DOCTYPE)(?:\\s[^>]*)?>)\\s+(?=<\\/?(?:${STRUCTURAL_TAG})(?:\\s|>|\\/))`,
  'gi'
);
const TRIM_INNER_LEAD_RX = new RegExp(
  `<((?:${STRUCTURAL_TAG}|p|h[1-6]|label|button|option|title))(\\b[^>]*)>\\s+`,
  'gi'
);
const TRIM_INNER_TRAIL_RX = new RegExp(
  `\\s+</((?:${STRUCTURAL_TAG}|p|h[1-6]|label|button|option|title))>`,
  'gi'
);

export function minifyHtml(source) {
  const preserved = [];
  let out = source.replace(/<(pre|textarea|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (match, tag) => {
    let value = match;
    if (/^script$/i.test(tag) && /type=["']application\/ld\+json["']/i.test(match)) {
      value = match.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/i, (m, open, body, close) => {
        try {
          return open + JSON.stringify(JSON.parse(body)) + close;
        } catch {
          return m;
        }
      });
    }
    const token = `___PRA_PRESERVED_${preserved.length}___`;
    preserved.push(value);
    return token;
  });

  out = out.replace(/<!--(?!\s*\[if\b|\s*\/?email_off\s*-->)[\s\S]*?-->/gi, '');
  out = out.replace(/\s+/g, ' ');

  let prev;
  do {
    prev = out;
    out = out.replace(BOTH_STRUCTURAL_GAP_RX, '$1');
  } while (out !== prev);

  out = out.replace(TRIM_INNER_LEAD_RX, '<$1$2>');
  out = out.replace(TRIM_INNER_TRAIL_RX, '</$1>');
  out = out.replace(/___PRA_PRESERVED_(\d+)___/g, (_, idx) => preserved[Number(idx)]);
  return out.trim() + '\n';
}

async function collectHtmlFiles(dir) {
  const results = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectHtmlFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      results.push(full);
    }
  }
  return results;
}

const versionedAssetTargets = [
  { attr: 'src', publicPath: '/agency-animations.js', distPath: 'dist/agency-animations.js' },
  { attr: 'href', publicPath: '/agency-styles.css', distPath: 'dist/agency-styles.css' },
  { attr: 'href', publicPath: '/brand-system.css', distPath: 'dist/brand-system.css' },
  { attr: 'href', publicPath: '/de-styles.css', distPath: 'dist/de-styles.css' },
  { attr: 'src', publicPath: '/de-site.js', distPath: 'dist/de-site.js' },
  { attr: 'src', publicPath: '/de-packages.js', distPath: 'dist/de-packages.js' },
];

const htmlFiles = await collectHtmlFiles('dist');
for (const target of htmlFiles) {
  const raw = await readFile(target, 'utf8');
  let minified = minifyHtml(raw);
  for (const asset of versionedAssetTargets) {
    const hash = assetHashes[asset.distPath];
    if (!hash) continue;
    const escapedPath = asset.publicPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`${asset.attr}="${escapedPath}(?:\\?v=[^"]+)?"`, 'g');
    minified = minified.replace(rx, `${asset.attr}="${asset.publicPath}?v=${hash}"`);
  }
  await writeFile(target, minified, 'utf8');
  console.log(`Minified ${target} (${raw.length} -> ${minified.length} bytes)`);
}
