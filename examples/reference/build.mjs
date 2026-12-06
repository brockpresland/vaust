import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const dist = resolve('dist');
const app = resolve(dist, 'reference');
const html = await readFile(resolve(app, 'index.html'), 'utf8');
const entry = html.match(/src="\.\/(assets\/[A-Za-z0-9_-]+\.js)"/)?.[1];
if (!entry) {
  throw new Error('Vite did not emit the reference app entry');
}

const theme = resolve(dist, 'vaust-reference');
await rm(theme, { recursive: true, force: true });
await rm(resolve(dist, 'vaust-reference.zip'), { force: true });
await mkdir(theme, { recursive: true });
await cp('examples/reference/theme', theme, { recursive: true });
await cp(resolve(app, 'assets'), resolve(theme, 'assets'), { recursive: true });
await writeFile(resolve(theme, 'asset.php'), `<?php return '${entry}';\n`);
await execFileSync('zip', ['-qr', resolve(dist, 'vaust-reference.zip'), 'vaust-reference'], { cwd: dist });

const headless = resolve(dist, 'headless');
await rm(headless, { recursive: true, force: true });
await mkdir(headless, { recursive: true });
await cp(resolve(app, 'assets'), resolve(headless, 'assets'), { recursive: true });
await cp('examples/reference/server.mjs', resolve(headless, 'server.mjs'));
await cp('packages/core/src/wordpress-rest.js', resolve(headless, 'wordpress-rest.mjs'));
await writeFile(resolve(headless, 'entry.json'), JSON.stringify(entry));
