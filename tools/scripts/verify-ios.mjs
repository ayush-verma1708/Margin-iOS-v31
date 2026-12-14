import { stat } from 'node:fs/promises';
import path from 'node:path';

const publicDir = 'ios/App/App/public';
const required = [
  'index.html',
  'app.js',
  'style.css',
  'vendor/pdf.compat.min.js',
  'vendor/pdf.worker.compat.min.js',
  'vendor/word-converter.js',
  'vendor/review-pdf.js',
  'vendor/word-fonts/DejaVuSans.ttf',
];

for (const file of required) {
  const result = await stat(path.join(publicDir, file)).catch(() => null);
  if (!result?.isFile()) {
    throw new Error(`Missing iOS web asset: ${file}`);
  }
}

console.log(`Verified ${required.length} iOS web assets in ${publicDir}`);
