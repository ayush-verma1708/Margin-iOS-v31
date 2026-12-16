import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, validateConfig } from './config/env.js';
import { createPool } from './config/database.js';
import { createApp } from './app.js';

const directory = path.dirname(fileURLToPath(import.meta.url));

export async function startServer() {
  validateConfig(config);
  await mkdir(config.storagePath, { recursive: true });
  const pool = createPool();
  await pool.query(await readFile(path.join(directory, 'migrations/001_initial.sql'), 'utf8'));
  const app = createApp({ pool, config });
  const server = await new Promise((resolve, reject) => {
    const instance = app.listen(config.port, () => resolve(instance));
    instance.once('error', reject);
  });
  console.log(`Margin API listening on port ${config.port}`);

  const shutdown = async () => {
    server.close(async error => {
      await pool.end();
      if (error) {
        console.error('Server shutdown failed:', error);
        process.exitCode = 1;
      }
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return { server, pool };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch(error => {
    console.error('Could not start Margin API:', error);
    process.exitCode = 1;
  });
}
