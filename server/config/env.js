import 'dotenv/config';
import path from 'node:path';

const origins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,capacitor://localhost')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean);

export const config = {
  port: Number(process.env.PORT || 3000),
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || '',
  tokenLifetime: process.env.TOKEN_LIFETIME || '12h',
  allowRegistration: process.env.ALLOW_REGISTRATION === undefined
    ? process.env.NODE_ENV !== 'production'
    : process.env.ALLOW_REGISTRATION === 'true',
  corsOrigins: origins,
  storagePath: path.resolve(process.env.FILE_STORAGE_PATH || 'server/storage/private'),
  maxPdfBytes: Number(process.env.MAX_PDF_BYTES || 524288000),
  maxRecordBytes: Number(process.env.MAX_RECORD_BYTES || 12582912),
};

export function validateConfig(value = config) {
  if (!Number.isInteger(value.port) || value.port < 1 || value.port > 65535) {
    throw new Error('PORT must be a valid TCP port');
  }
  if (!value.databaseUrl) throw new Error('DATABASE_URL is required');
  if (value.jwtSecret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
  if (!Number.isSafeInteger(value.maxPdfBytes) || value.maxPdfBytes < 1) {
    throw new Error('MAX_PDF_BYTES must be a positive integer');
  }
  if (!Number.isSafeInteger(value.maxRecordBytes) || value.maxRecordBytes < 1) {
    throw new Error('MAX_RECORD_BYTES must be a positive integer');
  }
  return value;
}
