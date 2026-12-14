import fs from 'node:fs';
import path from 'node:path';

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory()
      ? walk(path.join(directory, entry.name))
      : [path.join(directory, entry.name)],
  );
}

const bad = [];
for (const file of walk('apps/web/src').filter(file => file.endsWith('.js'))) {
  const source = fs.readFileSync(file, 'utf8');
  for (const match of source.matchAll(/(?:from\s*|import\()['"]([^'"]+)['"]/g)) {
    const specifier = match[1].split('?')[0];
    if (!specifier.startsWith('.')) continue;
    const target = path.resolve(path.dirname(file), specifier);
    if (!fs.existsSync(target)) bad.push(`${file} -> ${specifier}`);
  }
}

if (bad.length) {
  console.error(bad.join('\n'));
  process.exit(1);
}

console.log('All relative source imports resolve');
