import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';

function fakePool() {
  const users = new Map();
  const cases = new Map();
  return {
    async query(sql, values = []) {
      if (sql.includes('FROM users WHERE email = $1')) {
        return { rows: [users.get(values[0])].filter(Boolean) };
      }
      if (sql.includes('INSERT INTO users')) {
        const [id, email, password_hash] = values;
        const user = { id, email, password_hash };
        users.set(email, user);
        return { rows: [{ id, email }] };
      }
      if (sql.includes('INSERT INTO cases')) {
        const [id, owner_id, name] = values;
        const item = { id, owner_id, name, metadata: {}, created_at: new Date(), updated_at: new Date() };
        cases.set(id, item);
        return { rows: [item] };
      }
      if (sql.includes('FROM cases WHERE owner_id = $1 AND id = $2')) {
        const item = cases.get(values[1]);
        return { rows: item?.owner_id === values[0] ? [item] : [] };
      }
      if (sql.includes('UPDATE cases SET metadata = $3::jsonb')) {
        const item = cases.get(values[1]);
        if (item?.owner_id !== values[0]) return { rows: [] };
        item.metadata = JSON.parse(values[2]);
        return { rows: [item] };
      }
      if (sql.includes('FROM cases WHERE owner_id = $1 ORDER BY')) {
        return { rows: [...cases.values()].filter(item => item.owner_id === values[0]) };
      }
      throw new Error(`Unexpected SQL in API test: ${sql}`);
    },
  };
}

async function withApi(run) {
  const app = createApp({
    pool: fakePool(),
    config: {
      allowRegistration: true,
      corsOrigins: ['http://localhost:5173'],
      jwtSecret: 'test-secret-with-more-than-thirty-two-characters',
      tokenLifetime: '1h',
      storagePath: 'server/storage/test',
      maxPdfBytes: 1024 * 1024,
      maxRecordBytes: 12 * 1024,
    },
  });
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  try {
    await run(`http://127.0.0.1:${server.address().port}/api/v1`);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test('health endpoint is public and account APIs issue a redacted authenticated session', async () => {
  await withApi(async base => {
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok' });

    const response = await fetch(`${base}/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: '  RESEARCH@example.com ', password: 'a-safe-test-password' }),
    });
    assert.equal(response.status, 201);
    const session = await response.json();
    assert.equal(session.user.email, 'research@example.com');
    assert.equal(typeof session.token, 'string');
    assert.equal('password_hash' in session.user, false);

    const current = await fetch(`${base}/auth/me`, {
      headers: { authorization: `Bearer ${session.token}` },
    });
    assert.equal(current.status, 200);
    assert.deepEqual((await current.json()).user, session.user);
  });
});

test('case routes require authentication and do not reveal another account’s case', async () => {
  await withApi(async base => {
    async function register(email) {
      const response = await fetch(`${base}/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password: 'a-safe-test-password' }),
      });
      return response.json();
    }

    const first = await register('first@example.com');
    const second = await register('second@example.com');
    const unauthenticated = await fetch(`${base}/cases`);
    assert.equal(unauthenticated.status, 401);

    const created = await fetch(`${base}/cases`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${first.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ name: 'Private case' }),
    });
    assert.equal(created.status, 201);
    const { case: item } = await created.json();

    const metadataResponse = await fetch(`${base}/cases/${item.id}/metadata`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${first.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ activeTab: 'research' }),
    });
    assert.equal(metadataResponse.status, 200);
    assert.deepEqual((await metadataResponse.json()).case.metadata, { activeTab: 'research' });

    const hidden = await fetch(`${base}/cases/${item.id}`, {
      headers: { authorization: `Bearer ${second.token}` },
    });
    assert.equal(hidden.status, 404);
  });
});

test('record routes reject unknown collections before reaching persistence', async () => {
  await withApi(async base => {
    const registered = await fetch(`${base}/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'records@example.com', password: 'a-safe-test-password' }),
    });
    const { token } = await registered.json();
    const result = await fetch(`${base}/cases/920c4683-e52b-4d18-9811-bb1f26fed5b3/records/private/920c4683-e52b-4d18-9811-bb1f26fed5b3`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'not an allowed collection' }),
    });
    assert.equal(result.status, 400);
    assert.equal((await result.json()).error.code, 'invalid_collection');
  });
});
