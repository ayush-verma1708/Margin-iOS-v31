import pg from 'pg';
import { config } from './env.js';

export function createPool(connectionString = config.databaseUrl) {
  return new pg.Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    application_name: 'margin-api',
  });
}
