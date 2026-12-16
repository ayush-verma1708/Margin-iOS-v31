import { HttpError } from './errors.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const recordCollections = new Set([
  'cards',
  'strokes',
  'anchors',
  'links',
  'marks',
  'pdfAnnotations',
]);

export function requireUuid(value, field = 'id') {
  if (typeof value !== 'string' || !uuidPattern.test(value)) {
    throw new HttpError(400, `${field} must be a UUID`, 'invalid_id');
  }
  return value;
}

export function validateCredentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!emailPattern.test(email) || email.length > 254) {
    throw new HttpError(400, 'Enter a valid email address.', 'invalid_email');
  }
  if (password.length < 12 || password.length > 256) {
    throw new HttpError(400, 'Password must be between 12 and 256 characters.', 'invalid_password');
  }
  return { email, password };
}

export function validateCaseName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 120) {
    throw new HttpError(400, 'Case name must contain 1 to 120 characters.', 'invalid_case_name');
  }
  return name;
}

export function validateCaseMetadata(value, maxBytes) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'Case metadata must be a JSON object.', 'invalid_case_metadata');
  }
  if (Buffer.byteLength(JSON.stringify(value)) > maxBytes) {
    throw new HttpError(413, 'Case metadata exceeds the configured size limit.', 'metadata_too_large');
  }
  return value;
}

export function validateRecord(collection, id, data, maxBytes) {
  if (!recordCollections.has(collection)) {
    throw new HttpError(400, 'Unsupported case record collection.', 'invalid_collection');
  }
  requireUuid(id, 'recordId');
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new HttpError(400, 'Record data must be a JSON object.', 'invalid_record');
  }
  if (Buffer.byteLength(JSON.stringify(data)) > maxBytes) {
    throw new HttpError(413, 'Record exceeds the configured size limit.', 'record_too_large');
  }
  return data;
}
