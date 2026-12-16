import { cp, mkdir, rm } from 'node:fs/promises';

const source = 'www';
const target = 'ios/App/App/public';

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true });
