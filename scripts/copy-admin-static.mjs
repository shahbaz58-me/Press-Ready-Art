import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
await mkdir(path.join(root, 'dist'), { recursive: true });
await copyFile(
  path.join(root, 'admin.html'),
  path.join(root, 'dist', 'admin.html')
);
console.log('Copied private admin.html into dist as static output.');
