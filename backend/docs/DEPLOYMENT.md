# Deployment Guide (Part 1B Backend)

This backend is a small Express API that receives scraped data from the Chrome extension and stores it via Prisma/Postgres.

## Requirements

- Node.js 18+
- PostgreSQL 13+

## Environment

Create a `.env` file (do **not** commit it). Start from the provided example:

- Copy `backend/.env.example` to `backend/.env`
- Fill in:
  - `DATABASE_URL`
  - `EXTENSION_JWT_SECRET`

## Database migrations

From `backend/`:

- Local dev (creates/applies migrations):

```bash
npm run prisma:migrate:dev
```

- Deploy/prod (applies already-created migrations):

```bash
npm run prisma:migrate:deploy
```

## Run (prod)

```bash
npm install
npm run prisma:generate
npm start
```

The server defaults to `http://localhost:3000` (see `PORT` usage in `src/server.js` if you add it).

## Notes

- The extension authenticates using `POST /api/extension/auth` with `userId` + `apiKey`, receiving a JWT.
- The extension then syncs data via `POST /api/extension/sync` with `Authorization: Bearer <token>`.

