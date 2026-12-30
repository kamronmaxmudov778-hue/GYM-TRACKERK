'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createClient } = require('@libsql/client');

const WORKOUT_TYPES = new Set([
  'legs',
  'chest',
  'back',
  'arms',
  'shoulders',
  'abs',
  'cardio',
  'full'
]);

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 дней

const MOCK_WORKOUTS = [
  {
    date: '2026-12-27',
    type: 'legs',
    notes: 'Хорошее самочувствие, добавил вес',
    exercises: [
      {
        name: 'Приседания со штангой',
        sets: [
          { weight: 60, reps: 12 },
          { weight: 80, reps: 10 },
          { weight: 100, reps: 6 }
        ]
      },
      {
        name: 'Румынская тяга',
        sets: [
          { weight: 70, reps: 10 },
          { weight: 80, reps: 8 }
        ]
      }
    ],
    createdAt: 1735257600000,
    updatedAt: 1735257600000
  },
  {
    date: '2026-12-25',
    type: 'chest',
    notes: '',
    exercises: [
      {
        name: 'Жим лёжа',
        sets: [
          { weight: 70, reps: 10 },
          { weight: 80, reps: 8 },
          { weight: 90, reps: 5 }
        ]
      },
      {
        name: 'Разводка гантелей на наклонной скамье',
        sets: [
          { weight: 16, reps: 12 },
          { weight: 16, reps: 12 }
        ]
      }
    ],
    createdAt: 1735084800000,
    updatedAt: 1735084800000
  },
  {
    date: '2026-12-23',
    type: 'back',
    notes: 'Акцент на широчайшие, контролируемый негатив',
    exercises: [
      {
        name: 'Подтягивания широким хватом',
        sets: [
          { weight: 0, reps: 12 },
          { weight: 10, reps: 8 },
          { weight: 10, reps: 8 }
        ]
      },
      {
        name: 'Тяга штанги в наклоне',
        sets: [
          { weight: 60, reps: 10 },
          { weight: 70, reps: 8 },
          { weight: 70, reps: 8 }
        ]
      }
    ],
    createdAt: 1734912000000,
    updatedAt: 1734912000000
  }
];

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash).split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function resolveClientConfig(options = {}) {
  if (options.dbPath === ':memory:') {
    return { url: ':memory:', mode: 'memory' };
  }

  const tursoUrl = options.url || process.env.TURSO_DATABASE_URL;
  const tursoToken = options.authToken || process.env.TURSO_AUTH_TOKEN;

  if (tursoUrl) {
    return {
      url: tursoUrl,
      authToken: tursoToken || undefined,
      mode: 'turso'
    };
  }

  const localPath = options.dbPath || path.join(__dirname, 'data', 'workouts.db');
  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  return {
    url: `file:${localPath.replace(/\\/g, '/')}`,
    mode: 'local-sqlite'
  };
}

function createDatabase(options = {}) {
  const config = resolveClientConfig(options);
  const client = createClient({
    url: config.url,
    authToken: config.authToken
  });

  let initialized = false;
  let initPromise = null;

  async function insertWorkoutInTx(tx, userId, workout) {
    await tx.execute({
      sql: `INSERT INTO workouts (id, user_id, date, type, notes, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        workout.id,
        userId,
        workout.date,
        workout.type,
        workout.notes || '',
        workout.createdAt,
        workout.updatedAt
      ]
    });

    for (let exIdx = 0; exIdx < workout.exercises.length; exIdx++) {
      const ex = workout.exercises[exIdx];
      const exId = crypto.randomUUID();

      await tx.execute({
        sql: `INSERT INTO exercises (id, workout_id, name, sort_order)
              VALUES (?, ?, ?, ?)`,
        args: [exId, workout.id, ex.name, exIdx]
      });

      for (let setIdx = 0; setIdx < ex.sets.length; setIdx++) {
        const s = ex.sets[setIdx];
        await tx.execute({
          sql: `INSERT INTO sets (exercise_id, weight, reps, sort_order)
                VALUES (?, ?, ?, ?)`,
          args: [exId, s.weight, s.reps, setIdx]
        });
      }
    }
  }

  async function ensureInitialized() {
    if (initialized) return;
    if (initPromise) return initPromise;

    initPromise = (async () => {
      const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
      await client.executeMultiple(schemaSql);

      // Миграция существующей таблицы workouts: добавить user_id если отсутствует
      const colsRes = await client.execute('PRAGMA table_info(workouts)');
      const hasUserId = colsRes.rows.some((r) => r.name === 'user_id');
      if (!hasUserId) {
        await client.execute(
          'ALTER TABLE workouts ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE'
        );
      }
      await client.execute(
        'CREATE INDEX IF NOT EXISTS idx_workouts_user ON workouts(user_id, date DESC, created_at DESC)'
      );

      initialized = true;
    })();

    return initPromise;
  }

  async function hydrateWorkouts(workoutRows) {
    if (workoutRows.length === 0) return [];

    const placeholders = workoutRows.map(() => '?').join(', ');
    const workoutIds = workoutRows.map((w) => w.id);

    const exRes = await client.execute({
      sql: `SELECT id, workout_id, name, sort_order
            FROM exercises
            WHERE workout_id IN (${placeholders})
            ORDER BY sort_order ASC`,
      args: workoutIds
    });

    const setsByExercise = new Map();
    if (exRes.rows.length > 0) {
      const exPlaceholders = exRes.rows.map(() => '?').join(', ');
      const exIds = exRes.rows.map((e) => e.id);
      const setsRes = await client.execute({
        sql: `SELECT exercise_id, weight, reps, sort_order
              FROM sets
              WHERE exercise_id IN (${exPlaceholders})
              ORDER BY sort_order ASC`,
        args: exIds
      });

      for (const s of setsRes.rows) {
        if (!setsByExercise.has(s.exercise_id)) {
          setsByExercise.set(s.exercise_id, []);
        }
        setsByExercise.get(s.exercise_id).push({
          weight: Number(s.weight),
          reps: Number(s.reps)
        });
      }
    }

    const exercisesByWorkout = new Map();
    for (const ex of exRes.rows) {
      if (!exercisesByWorkout.has(ex.workout_id)) {
        exercisesByWorkout.set(ex.workout_id, []);
      }
      exercisesByWorkout.get(ex.workout_id).push({
        id: ex.id,
        name: ex.name,
        sets: setsByExercise.get(ex.id) || []
      });
    }

    return workoutRows.map((w) => ({
      id: w.id,
      date: w.date,
      type: w.type,
      notes: w.notes,
      exercises: exercisesByWorkout.get(w.id) || [],
      createdAt: Number(w.created_at),
      updatedAt: Number(w.updated_at)
    }));
  }

  return {
    WORKOUT_TYPES,
    mode: config.mode,

    async init() {
      await ensureInitialized();
    },

    // === Пользователи и сессии ===
    async createUser({ username, email, password }) {
      await ensureInitialized();
      const normalizedEmail = email.trim().toLowerCase();
      const trimmedUsername = username.trim();

      const existing = await client.execute({
        sql: 'SELECT id, email, username FROM users WHERE email = ? OR username = ?',
        args: [normalizedEmail, trimmedUsername]
      });
      if (existing.rows.length > 0) {
        const dup = existing.rows[0];
        if (dup.email === normalizedEmail) {
          throw Object.assign(new Error('Пользователь с таким email уже существует'), {
            statusCode: 409
          });
        }
        throw Object.assign(new Error('Это имя пользователя уже занято'), {
          statusCode: 409
        });
      }

      const userId = crypto.randomUUID();
      const now = Date.now();
      const passwordHash = hashPassword(password);

      const tx = await client.transaction('write');
      try {
        await tx.execute({
          sql: 'INSERT INTO users (id, username, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)',
          args: [userId, trimmedUsername, normalizedEmail, passwordHash, now]
        });

        // Демонстрационные тренировки для нового пользователя
        for (const mock of MOCK_WORKOUTS) {
          await insertWorkoutInTx(tx, userId, {
            ...mock,
            id: crypto.randomUUID()
          });
        }

        await tx.commit();
      } catch (err) {
        await tx.rollback();
        throw err;
      }

      return { id: userId, username: trimmedUsername, email: normalizedEmail };
    },

    async authenticateUser({ email, password }) {
      await ensureInitialized();
      const normalizedEmail = email.trim().toLowerCase();
      const res = await client.execute({
        sql: 'SELECT id, username, email, password_hash FROM users WHERE email = ?',
        args: [normalizedEmail]
      });
      if (res.rows.length === 0) return null;

      const user = res.rows[0];
      if (!verifyPassword(password, user.password_hash)) return null;

      return {
        id: user.id,
        username: user.username,
        email: user.email
      };
    },

    async createSession(userId) {
      await ensureInitialized();
      const token = crypto.randomBytes(32).toString('hex');
      const now = Date.now();
      const expiresAt = now + SESSION_TTL_MS;

      await client.execute({
        sql: 'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
        args: [token, userId, now, expiresAt]
      });

      return { token, expiresAt };
    },

    async getUserBySession(token) {
      await ensureInitialized();
      if (!token) return null;

      const res = await client.execute({
        sql: `SELECT u.id, u.username, u.email, s.expires_at
              FROM sessions s
              JOIN users u ON u.id = s.user_id
              WHERE s.token = ?`,
        args: [token]
      });
      if (res.rows.length === 0) return null;

      const row = res.rows[0];
      if (Number(row.expires_at) < Date.now()) {
        await client.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });
        return null;
      }

      return {
        id: row.id,
        username: row.username,
        email: row.email
      };
    },

    async deleteSession(token) {
      await ensureInitialized();
      if (!token) return;
      await client.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });
    },

    // === Тренировки (изолированы по userId) ===
    async getAllWorkouts(userId, typeFilter = 'all') {
      await ensureInitialized();
      const res =
        typeFilter && typeFilter !== 'all'
          ? await client.execute({
              sql: 'SELECT * FROM workouts WHERE user_id = ? AND type = ? ORDER BY date DESC, created_at DESC',
              args: [userId, typeFilter]
            })
          : await client.execute({
              sql: 'SELECT * FROM workouts WHERE user_id = ? ORDER BY date DESC, created_at DESC',
              args: [userId]
            });
      return hydrateWorkouts(res.rows);
    },

    async getWorkoutById(userId, id) {
      await ensureInitialized();
      const res = await client.execute({
        sql: 'SELECT * FROM workouts WHERE id = ? AND user_id = ?',
        args: [id, userId]
      });
      if (res.rows.length === 0) return null;
      const list = await hydrateWorkouts([res.rows[0]]);
      return list[0];
    },

    async createWorkout(userId, payload) {
      await ensureInitialized();
      const now = Date.now();
      const workout = {
        id: crypto.randomUUID(),
        date: payload.date,
        type: payload.type,
        notes: payload.notes || '',
        exercises: payload.exercises.map((ex) => ({
          name: ex.name,
          sets: ex.sets.map((s) => ({ weight: s.weight, reps: s.reps }))
        })),
        createdAt: typeof payload.createdAt === 'number' ? payload.createdAt : now,
        updatedAt: typeof payload.updatedAt === 'number' ? payload.updatedAt : now
      };

      const tx = await client.transaction('write');
      try {
        await insertWorkoutInTx(tx, userId, workout);
        await tx.commit();
      } catch (err) {
        await tx.rollback();
        throw err;
      }

      return this.getWorkoutById(userId, workout.id);
    },

    async updateWorkout(userId, id, payload) {
      await ensureInitialized();
      const existingRes = await client.execute({
        sql: 'SELECT id, created_at FROM workouts WHERE id = ? AND user_id = ?',
        args: [id, userId]
      });
      if (existingRes.rows.length === 0) return null;

      const now = Date.now();
      const updated = {
        id,
        date: payload.date,
        type: payload.type,
        notes: payload.notes || '',
        exercises: payload.exercises.map((ex) => ({
          id: crypto.randomUUID(),
          name: ex.name,
          sets: ex.sets.map((s) => ({ weight: s.weight, reps: s.reps }))
        })),
        createdAt: Number(existingRes.rows[0].created_at),
        updatedAt: now
      };

      const tx = await client.transaction('write');
      try {
        await tx.execute({ sql: 'DELETE FROM exercises WHERE workout_id = ?', args: [id] });
        await tx.execute({
          sql: 'UPDATE workouts SET date = ?, type = ?, notes = ?, updated_at = ? WHERE id = ? AND user_id = ?',
          args: [updated.date, updated.type, updated.notes, updated.updatedAt, id, userId]
        });

        for (let exIdx = 0; exIdx < updated.exercises.length; exIdx++) {
          const ex = updated.exercises[exIdx];
          await tx.execute({
            sql: 'INSERT INTO exercises (id, workout_id, name, sort_order) VALUES (?, ?, ?, ?)',
            args: [ex.id, id, ex.name, exIdx]
          });
          for (let setIdx = 0; setIdx < ex.sets.length; setIdx++) {
            const s = ex.sets[setIdx];
            await tx.execute({
              sql: 'INSERT INTO sets (exercise_id, weight, reps, sort_order) VALUES (?, ?, ?, ?)',
              args: [ex.id, s.weight, s.reps, setIdx]
            });
          }
        }
        await tx.commit();
      } catch (err) {
        await tx.rollback();
        throw err;
      }

      return this.getWorkoutById(userId, id);
    },

    async deleteWorkout(userId, id) {
      await ensureInitialized();
      const res = await client.execute({
        sql: 'DELETE FROM workouts WHERE id = ? AND user_id = ?',
        args: [id, userId]
      });
      return res.rowsAffected > 0;
    },

    async replaceAllWorkouts(userId, workouts) {
      await ensureInitialized();
      const tx = await client.transaction('write');
      try {
        await tx.execute({ sql: 'DELETE FROM workouts WHERE user_id = ?', args: [userId] });
        for (const w of workouts) {
          const now = Date.now();
          await insertWorkoutInTx(tx, userId, {
            id: crypto.randomUUID(),
            date: w.date,
            type: w.type,
            notes: w.notes || '',
            exercises: w.exercises.map((ex) => ({
              name: ex.name,
              sets: ex.sets.map((s) => ({ weight: s.weight, reps: s.reps }))
            })),
            createdAt: typeof w.createdAt === 'number' ? w.createdAt : now,
            updatedAt: typeof w.updatedAt === 'number' ? w.updatedAt : now
          });
        }
        await tx.commit();
      } catch (err) {
        await tx.rollback();
        throw err;
      }

      return this.getAllWorkouts(userId);
    },

    close() {
      client.close();
    }
  };
}

module.exports = { createDatabase, WORKOUT_TYPES };
