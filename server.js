'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createDatabase, WORKOUT_TYPES } = require('./db');

const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const STATIC_FILES = new Map([
  ['/', { file: 'index.html', type: 'text/html; charset=utf-8' }],
  ['/index.html', { file: 'index.html', type: 'text/html; charset=utf-8' }],
  ['/styles.css', { file: 'styles.css', type: 'text/css; charset=utf-8' }],
  ['/app.js', { file: 'app.js', type: 'application/javascript; charset=utf-8' }]
]);

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB
const SESSION_COOKIE_NAME = 'gym_session';
const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 дней

function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader) return result;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) result[key] = val;
  });
  return result;
}

function buildSessionCookie(token, maxAge = SESSION_MAX_AGE_SEC, isSecure = false) {
  const securePart = isSecure ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${securePart}`;
}

function validateAuthRegister(data) {
  const errors = [];
  if (!data || typeof data !== 'object') return ['Ожидается объект данных'];
  const username = typeof data.username === 'string' ? data.username.trim() : '';
  const email = typeof data.email === 'string' ? data.email.trim() : '';
  const password = typeof data.password === 'string' ? data.password : '';

  if (username.length < 2 || username.length > 40) {
    errors.push('Имя пользователя должно быть от 2 до 40 символов');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push('Укажите корректный email');
  }
  if (password.length < 6) {
    errors.push('Пароль должен содержать не менее 6 символов');
  }
  return errors;
}

function validateWorkoutPayload(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return ['Ожидается объект тренировки'];
  }

  if (typeof data.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) {
    errors.push('Укажите корректную дату (YYYY-MM-DD)');
  }

  if (typeof data.type !== 'string' || !WORKOUT_TYPES.has(data.type)) {
    errors.push('Выберите корректный тип тренировки');
  }

  if (data.notes !== undefined && data.notes !== null) {
    if (typeof data.notes !== 'string') {
      errors.push('Заметки должны быть строкой');
    } else if (data.notes.length > 500) {
      errors.push('Заметки не должны превышать 500 символов');
    }
  }

  if (!Array.isArray(data.exercises) || data.exercises.length === 0) {
    errors.push('Добавьте хотя бы одно упражнение с подходами');
    return errors;
  }

  data.exercises.forEach((ex, i) => {
    if (!ex || typeof ex !== 'object') {
      errors.push(`Упражнение #${i + 1}: некорректный формат`);
      return;
    }
    const name = typeof ex.name === 'string' ? ex.name.trim() : '';
    if (!name) {
      errors.push(`Упражнение #${i + 1}: укажите название`);
    }
    if (!Array.isArray(ex.sets) || ex.sets.length === 0) {
      errors.push(`Упражнение "${name || '#' + (i + 1)}": добавьте хотя бы один подход`);
      return;
    }
    ex.sets.forEach((s, j) => {
      if (!s || typeof s !== 'object') {
        errors.push(`Упражнение "${name}", подход #${j + 1}: некорректный формат`);
        return;
      }
      if (typeof s.weight !== 'number' || Number.isNaN(s.weight) || s.weight < 0) {
        errors.push(`Упражнение "${name}", подход #${j + 1}: вес должен быть >= 0`);
      }
      if (!Number.isInteger(s.reps) || s.reps < 1) {
        errors.push(`Упражнение "${name}", подход #${j + 1}: повторения должны быть целым числом >= 1`);
      }
    });
  });

  return errors;
}

function sendJson(res, statusCode, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function sendNoContent(res, extraHeaders = {}) {
  res.writeHead(204, extraHeaders);
  res.end();
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Слишком большой размер запроса'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        reject(Object.assign(new Error('Пустое тело запроса'), { statusCode: 400 }));
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Некорректный JSON'), { statusCode: 400 }));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function createRequestHandler(options = {}) {
  const db = createDatabase(options);

  async function getAuthUser(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token) return null;
    return db.getUserBySession(token);
  }

  function isHttps(req) {
    return req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket?.encrypted);
  }

  const handler = async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const pathname = url.pathname;

      // === Health ===
      if (pathname === '/api/health' && req.method === 'GET') {
        await db.init();
        sendJson(res, 200, { status: 'ok', db: db.mode });
        return;
      }

      // === Auth Routes ===
      if (pathname === '/api/auth/register' && req.method === 'POST') {
        const payload = await readJsonBody(req);
        const errors = validateAuthRegister(payload);
        if (errors.length > 0) {
          sendJson(res, 400, { error: errors.join('\n'), errors });
          return;
        }
        const user = await db.createUser(payload);
        const session = await db.createSession(user.id);
        sendJson(res, 201, { user }, { 'Set-Cookie': buildSessionCookie(session.token, SESSION_MAX_AGE_SEC, isHttps(req)) });
        return;
      }

      if (pathname === '/api/auth/login' && req.method === 'POST') {
        const payload = await readJsonBody(req);
        const email = typeof payload?.email === 'string' ? payload.email : '';
        const password = typeof payload?.password === 'string' ? payload.password : '';
        if (!email.trim() || !password) {
          sendJson(res, 400, { error: 'Укажите email и пароль' });
          return;
        }
        const user = await db.authenticateUser({ email, password });
        if (!user) {
          sendJson(res, 401, { error: 'Неверный email или пароль' });
          return;
        }
        const session = await db.createSession(user.id);
        sendJson(res, 200, { user }, { 'Set-Cookie': buildSessionCookie(session.token, SESSION_MAX_AGE_SEC, isHttps(req)) });
        return;
      }

      if (pathname === '/api/auth/logout' && req.method === 'POST') {
        const cookies = parseCookies(req.headers.cookie);
        const token = cookies[SESSION_COOKIE_NAME];
        if (token) {
          await db.deleteSession(token);
        }
        sendNoContent(res, { 'Set-Cookie': buildSessionCookie('', 0, isHttps(req)) });
        return;
      }

      if (pathname === '/api/auth/me' && req.method === 'GET') {
        const user = await getAuthUser(req);
        if (!user) {
          sendJson(res, 401, { error: 'Не авторизован' });
          return;
        }
        sendJson(res, 200, { user });
        return;
      }

      // === Protected Workout Routes ===
      if (pathname.startsWith('/api/workouts')) {
        const user = await getAuthUser(req);
        if (!user) {
          sendJson(res, 401, { error: 'Требуется авторизация' });
          return;
        }

        if (pathname === '/api/workouts' && req.method === 'GET') {
          const type = url.searchParams.get('type') || 'all';
          const workouts = await db.getAllWorkouts(user.id, type);
          sendJson(res, 200, workouts);
          return;
        }

        if (pathname === '/api/workouts' && req.method === 'POST') {
          const payload = await readJsonBody(req);
          const errors = validateWorkoutPayload(payload);
          if (errors.length > 0) {
            sendJson(res, 400, { error: errors.join('\n'), errors });
            return;
          }
          const created = await db.createWorkout(user.id, {
            ...payload,
            notes: (payload.notes || '').trim(),
            exercises: payload.exercises.map((ex) => ({
              ...ex,
              name: ex.name.trim()
            }))
          });
          sendJson(res, 201, created);
          return;
        }

        if (pathname === '/api/workouts/import' && req.method === 'POST') {
          const payload = await readJsonBody(req);
          if (!Array.isArray(payload)) {
            sendJson(res, 400, { error: 'Ожидается массив тренировок' });
            return;
          }
          for (let i = 0; i < payload.length; i++) {
            const errors = validateWorkoutPayload(payload[i]);
            if (errors.length > 0) {
              sendJson(res, 400, {
                error: `Тренировка #${i + 1}: ${errors.join(', ')}`,
                errors
              });
              return;
            }
          }
          const normalized = payload.map((w) => ({
            ...w,
            notes: (w.notes || '').trim(),
            exercises: w.exercises.map((ex) => ({
              ...ex,
              name: ex.name.trim()
            }))
          }));
          const imported = await db.replaceAllWorkouts(user.id, normalized);
          sendJson(res, 200, imported);
          return;
        }

        const workoutMatch = pathname.match(/^\/api\/workouts\/([^/]+)$/);
        if (workoutMatch) {
          const id = decodeURIComponent(workoutMatch[1]);

          if (req.method === 'GET') {
            const workout = await db.getWorkoutById(user.id, id);
            if (!workout) {
              sendJson(res, 404, { error: 'Тренировка не найдена' });
              return;
            }
            sendJson(res, 200, workout);
            return;
          }

          if (req.method === 'PUT') {
            const payload = await readJsonBody(req);
            const errors = validateWorkoutPayload(payload);
            if (errors.length > 0) {
              sendJson(res, 400, { error: errors.join('\n'), errors });
              return;
            }
            const updated = await db.updateWorkout(user.id, id, {
              ...payload,
              notes: (payload.notes || '').trim(),
              exercises: payload.exercises.map((ex) => ({
                ...ex,
                name: ex.name.trim()
              }))
            });
            if (!updated) {
              sendJson(res, 404, { error: 'Тренировка не найдена' });
              return;
            }
            sendJson(res, 200, updated);
            return;
          }

          if (req.method === 'DELETE') {
            const deleted = await db.deleteWorkout(user.id, id);
            if (!deleted) {
              sendJson(res, 404, { error: 'Тренировка не найдена' });
              return;
            }
            sendNoContent(res);
            return;
          }
        }
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'Маршрут не найден' });
        return;
      }

      // === Static Files ===
      const staticEntry = STATIC_FILES.get(pathname);
      if (staticEntry && (req.method === 'GET' || req.method === 'HEAD')) {
        const fullPath = path.join(__dirname, staticEntry.file);
        const content = fs.readFileSync(fullPath);
        res.writeHead(200, {
          'Content-Type': staticEntry.type,
          'Content-Length': content.length
        });
        res.end(req.method === 'HEAD' ? undefined : content);
        return;
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    } catch (err) {
      const status = err.statusCode || 500;
      console.error('Server error:', err);
      sendJson(res, status, { error: err.message || 'Внутренняя ошибка сервера' });
    }
  };

  return { handler, db };
}

function createAppServer(options = {}) {
  const { handler, db } = createRequestHandler(options);
  const server = http.createServer(handler);

  const origClose = server.close.bind(server);
  server.close = (cb) => {
    origClose((err) => {
      try {
        db.close();
      } catch {
        // ignore double close
      }
      if (cb) cb(err);
    });
  };

  return { server, db };
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  const { server } = createAppServer();

  server.listen(PORT, () => {
    console.log(`Workout Tracker server running at http://localhost:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createAppServer, createRequestHandler, validateWorkoutPayload };
