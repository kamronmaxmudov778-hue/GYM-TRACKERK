'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAppServer } = require('../server');

async function startTestServer() {
  const { server } = createAppServer({ dbPath: ':memory:' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

function extractSessionCookie(res) {
  const setCookie = res.headers.get('set-cookie');
  if (!setCookie) return '';
  return setCookie.split(';')[0];
}

test('API: auth (register, login, logout), per-user isolation, and CRUD', async () => {
  const srv = await startTestServer();
  try {
    // 1. Health check
    const healthRes = await fetch(`${srv.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { status: 'ok', db: 'memory' });

    // 2. Unauthenticated access is blocked (401)
    const unauthRes = await fetch(`${srv.baseUrl}/api/workouts`);
    assert.equal(unauthRes.status, 401);

    // 3. Register User A
    const regARes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Alex',
        email: 'alex@example.com',
        password: 'password123'
      })
    });
    assert.equal(regARes.status, 201);
    const cookieA = extractSessionCookie(regARes);
    assert.ok(cookieA.startsWith('gym_session='));
    const regAData = await regARes.json();
    assert.equal(regAData.user.username, 'Alex');

    // 4. Duplicate registration returns 409
    const dupRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Alex2',
        email: 'alex@example.com',
        password: 'password123'
      })
    });
    assert.equal(dupRes.status, 409);

    // 5. User A sees seeded mock workouts (3)
    const listARes = await fetch(`${srv.baseUrl}/api/workouts`, {
      headers: { Cookie: cookieA }
    });
    assert.equal(listARes.status, 200);
    const listA = await listARes.json();
    assert.equal(listA.length, 3);

    // 6. User A creates a workout
    const createRes = await fetch(`${srv.baseUrl}/api/workouts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        date: '2026-12-30',
        type: 'arms',
        notes: 'Личная тренировка Алекса',
        exercises: [
          {
            name: 'Подъём штанги на бицепс',
            sets: [{ weight: 30, reps: 12 }]
          }
        ]
      })
    });
    assert.equal(createRes.status, 201);
    const createdA = await createRes.json();
    assert.equal(createdA.notes, 'Личная тренировка Алекса');

    // 7. Register User B and verify User B does NOT see User A's created workout
    const regBRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Maria',
        email: 'maria@example.com',
        password: 'password123'
      })
    });
    assert.equal(regBRes.status, 201);
    const cookieB = extractSessionCookie(regBRes);

    const listBRes = await fetch(`${srv.baseUrl}/api/workouts`, {
      headers: { Cookie: cookieB }
    });
    const listB = await listBRes.json();
    assert.equal(listB.length, 3);
    assert.ok(!listB.some((w) => w.id === createdA.id));

    // User B cannot access or delete User A's workout
    const getAasB = await fetch(`${srv.baseUrl}/api/workouts/${createdA.id}`, {
      headers: { Cookie: cookieB }
    });
    assert.equal(getAasB.status, 404);

    // 8. User A updates & deletes their workout
    const updateRes = await fetch(`${srv.baseUrl}/api/workouts/${createdA.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        date: '2026-12-30',
        type: 'arms',
        notes: 'Обновлено',
        exercises: [{ name: 'Подъём штанги на бицепс', sets: [{ weight: 40, reps: 8 }] }]
      })
    });
    assert.equal(updateRes.status, 200);
    assert.equal((await updateRes.json()).notes, 'Обновлено');

    const delRes = await fetch(`${srv.baseUrl}/api/workouts/${createdA.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieA }
    });
    assert.equal(delRes.status, 204);

    // 9. Logout and Login
    const logoutRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookieA }
    });
    assert.equal(logoutRes.status, 204);

    const afterLogout = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Cookie: cookieA }
    });
    assert.equal(afterLogout.status, 401);

    const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alex@example.com', password: 'password123' })
    });
    assert.equal(loginRes.status, 200);
    const newCookieA = extractSessionCookie(loginRes);
    const meRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Cookie: newCookieA }
    });
    assert.equal(meRes.status, 200);
    assert.equal((await meRes.json()).user.email, 'alex@example.com');
  } finally {
    await srv.close();
  }
});
