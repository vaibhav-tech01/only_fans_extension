# OnlyFans Extension Integration Backend (Part 1B)

Backend API + PostgreSQL schema to receive and store scraped OnlyFans data from a Chrome extension.

## Requirements

- Node.js 18+ (recommended)
- PostgreSQL 13+

## Setup

1. Install deps

```bash
npm install
```

2. Create a database and set env vars

- Copy `.env.example` to `.env` and fill values (**do not commit** `.env`).

3. Create / migrate the database

You have two options:

#### Option A (fresh / empty database) — Prisma-managed migrations

- Create an empty Postgres database (no tables)
- Set `DATABASE_URL` in `.env`
- Run:

```bash
npm run prisma:migrate:dev
```

#### Option B (existing database already created by the SQL files) — baseline it into Prisma

Use this when you already ran the SQL files and you **do not** want Prisma to try to recreate tables.

- Ensure your existing DB schema matches `prisma/schema.prisma`
- Create a separate empty shadow database and set `SHADOW_DATABASE_URL` in `.env`
- Create a baseline migration file (does not apply changes):

```bash
npm run prisma:migrate:create -- --name init
```

- Mark that migration as already applied in the existing DB:

```bash
npx prisma migrate status
npx prisma migrate resolve --applied <migration_folder_name>
```

After baselining, all future schema changes should be made via Prisma migrations, and deployed via:

```bash
npm run prisma:migrate:deploy
```

4. Legacy SQL migrations

The `migrations/*.sql` files are the legacy/manual way to create the schema. Keep them until you’ve successfully baselined Prisma in the environment(s) you care about. After that, you can archive/remove them.

## Run

```bash
npm run dev
```

Server defaults to http://localhost:3000.

## Docs

- docs/API_DOCUMENTATION.md
- docs/TESTING_GUIDE.md
- docs/DEPLOYMENT.md
