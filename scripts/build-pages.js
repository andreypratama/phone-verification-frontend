import fs from 'node:fs/promises';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');

const filesToCopy = [
  'index.html',
  'app.js',
  'styles.css',
  'web'
];

await fs.rm(distDir, { recursive: true, force: true });
await fs.mkdir(distDir, { recursive: true });

for (const entry of filesToCopy) {
  await fs.cp(path.join(rootDir, entry), path.join(distDir, entry), { recursive: true });
}

await fs.writeFile(path.join(distDir, '.nojekyll'), '');
console.log(`GitHub Pages artifact prepared in ${distDir}`);
