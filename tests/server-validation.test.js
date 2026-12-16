import test from 'node:test';
import assert from 'node:assert/strict';
import {
  requireUuid,
  validateCaseMetadata,
  validateCaseName,
  validateCredentials,
  validateRecord,
} from '../server/utils/validation.js';
import { userView, sessionView } from '../server/views/auth.view.js';

test('server validators normalize account and case input and reject invalid payloads', () => {
  assert.deepEqual(validateCredentials({ email: ' A@Example.com ', password: 'long-enough-password' }), {
    email: 'a@example.com',
    password: 'long-enough-password',
  });
  assert.equal(validateCaseName('  Research  '), 'Research');
  assert.deepEqual(validateCaseMetadata({ active: 'section' }, 100), { active: 'section' });
  assert.throws(() => validateCredentials({ email: 'nope', password: 'short' }), {
    code: 'invalid_email',
  });
  assert.throws(() => validateCaseName(' '), { code: 'invalid_case_name' });
  assert.throws(() => validateCaseMetadata([], 100), { code: 'invalid_case_metadata' });
  assert.throws(() => validateCaseMetadata({ large: 'x'.repeat(100) }, 20), {
    code: 'metadata_too_large',
  });
});

test('record validation restricts collection names, ids and serialized size', () => {
  const id = '920c4683-e52b-4d18-9811-bb1f26fed5b3';
  assert.deepEqual(validateRecord('cards', id, { text: 'note' }, 100), { text: 'note' });
  assert.equal(requireUuid(id), id);
  assert.throws(() => validateRecord('users', id, {}, 100), { code: 'invalid_collection' });
  assert.throws(() => validateRecord('cards', 'not-an-id', {}, 100), { code: 'invalid_id' });
  assert.throws(() => validateRecord('cards', id, { text: 'x'.repeat(100) }, 10), {
    code: 'record_too_large',
  });
});

test('auth views do not serialize password hashes', () => {
  const user = { id: 'user-id', email: 'person@example.com', password_hash: 'secret-hash' };
  assert.deepEqual(userView(user), { id: user.id, email: user.email });
  assert.deepEqual(sessionView(user, 'token'), {
    user: { id: user.id, email: user.email },
    token: 'token',
  });
});
