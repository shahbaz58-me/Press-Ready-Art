import { readFile, writeFile } from 'node:fs/promises';
import { transform } from 'esbuild';

const assets = [
  { source: 'public/agency-animations.js', output: 'dist/agency-animations.js', loader: 'js' },
  { source: 'public/agency-styles.css', output: 'dist/agency-styles.css', loader: 'css' },
  { source: 'public/blog.css', output: 'dist/blog.css', loader: 'css' },
];

for (const asset of assets) {
  const source = await readFile(asset.source, 'utf8');
  const options = { loader: asset.loader, minify: true, legalComments: 'none' };
  if (asset.loader === 'js') options.target = 'es2020';
  const result = await transform(source, options);
  await writeFile(asset.output, result.code, 'utf8');
  console.log('Minified ' + asset.source + ' -> ' + asset.output);
}
