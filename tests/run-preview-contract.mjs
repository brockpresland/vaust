import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerPreviewContract } from './preview-contract.mjs';

const adapterPath = process.argv[2];

if (!adapterPath) {
  process.stderr.write('Usage: npm run test:preview -- <preview adapter module>\n');
  process.exitCode = 1;
} else {
  const { theme, headless } = await import(pathToFileURL(resolve(adapterPath)).href);
  registerPreviewContract({ theme, headless });
}
