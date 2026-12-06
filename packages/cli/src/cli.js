#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { generateAcfTypes } from './acf-types.js';

const command = process.argv[2] ?? 'help';

if (command === 'help') {
  console.log('Usage: vaust acf-types <WordPress REST OPTIONS JSON file or ->');
} else if (command === 'acf-types') {
  try {
    const source = process.argv[3];
    if (!source) throw new Error('Provide a WordPress REST OPTIONS JSON file or - for stdin.');
    process.stdout.write(generateAcfTypes(JSON.parse(readFileSync(source === '-' ? 0 : source, 'utf8'))));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
} else {
  console.error(`Unknown command: ${command}`);
  process.exitCode = 1;
}

