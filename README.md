# Учёт тренировок (Workout Tracker)

Одностраничное веб-приложение для учёта силовых тренировок с backend на **Node.js** и базой данных **Turso (libSQL / SQLite)**.

**Демо (Vercel):** https://gym-trackerk.vercel.app

## Подключение Turso

1. Создайте базу данных в Turso (через [app.turso.tech](https://app.turso.tech) или Turso CLI):
   ```bash
   turso db create gym-tracker
   turso db show --url gym-tracker
   turso db tokens create gym-tracker
   ```
2. Скопируйте `.env.example` в `.env` и укажите ваши параметры:
   ```env
   PORT=3000
   TURSO_DATABASE_URL=libsql://gym-tracker-yourname.turso.io
   TURSO_AUTH_TOKEN=your-token-here
   ```
3. (Опционально) Применить SQL-схему вручную через CLI:
   ```bash
   turso db shell gym-tracker < schema.sql
   ```
   При запуске `server.js` таблицы и начальные демо-данные создаются автоматически, если база пуста.

## Запуск

```bash
npm install
npm start
```

Приложение будет доступно по адресу `http://localhost:3000`.
Если `TURSO_DATABASE_URL` не задан, сервер автоматически использует локальный файл SQLite `data/workouts.db`.

## Тесты

```bash
npm test
```
