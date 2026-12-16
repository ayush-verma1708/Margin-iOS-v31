import { stat } from 'node:fs/promises';
import path from 'node:path';

const publicDir = 'ios/App/App/public';
const required = [
  'index.html',
  'index.js',
  'assets/index.css',
  'assets/pdf.worker.compat.min.js',
  'assets/word-converter.js',
  'assets/review-pdf.js',
  'assets/DejaVuSans.ttf',
];

for (const file of required) {
  const result = await stat(path.join(publicDir, file)).catch(() => null);
  if (!result?.isFile()) {
    throw new Error(`Missing iOS web asset: ${file}`);
  }
}

console.log(`Verified ${required.length} iOS web assets in ${publicDir}`);
