import { cp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';

const source = 'apps/web/src';
const targets = ['www', 'ios/App/App/public'];

for (const target of targets) {
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  await cp(source, target, { recursive: true });
}

for (const target of targets) {
  const compat = 'vendor/pdf.compat.min.mjs';
  const worker = 'vendor/pdf.worker.compat.min.mjs';
  await cp(`${source}/${compat}`, `${target}/vendor/pdf.compat.min.js`);
  await cp(`${source}/${worker}`, `${target}/vendor/pdf.worker.compat.min.js`);

  const enginePath = `${target}/features/documents/pdf-engine.js`;
  const engine = await readFile(enginePath, 'utf8');
  await writeFile(
    enginePath,
    engine
      .replace('pdf.compat.min.mjs', 'pdf.compat.min.js')
      .replace('pdf.worker.compat.min.mjs', 'pdf.worker.compat.min.js'),
  );
}
