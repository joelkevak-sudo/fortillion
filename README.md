# FortKrillion

A once-a-day Fortnite trivia game in the browser. Seven prompts, 25 seconds each: give the rarest correct answer you can. The fewer players who name it, the higher you build.

Development plan: https://claude.ai/artifact/Mo7dVrmXBLLwVa3y9jjWpi

## Stack

| Part | Choice |
| --- | --- |
| Frontend | Vite + TypeScript, canvas pixel scene (`src/`) |
| Backend | Rust functions on Vercel's Rust runtime, one file per endpoint (`api/`), shared code in `lib/` |
| Database | Postgres (Neon via the Vercel Marketplace), schema in `db/` |

## Endpoints

| Route | What it returns |
| --- | --- |
| `GET /api/today` | Today's day number, next reset time (00:00 UTC), prompts ready, players today |
| `GET /api/health` | Runtime and database status |

## Setup

1. Add Neon Postgres to the Vercel project from the Marketplace. It sets `DATABASE_URL`.
2. Optionally set `LAUNCH_DATE` (YYYY-MM-DD, defaults to 2026-12-01). Day 1 is that date.
3. Apply the schema and schedule a year of days: paste `db/setup.sql` into the Neon SQL editor and run it, or run `DATABASE_URL=... npm run db:migrate -- 2026-12-01`.
4. Deploy: import the repo at vercel.com/new, or run `vercel deploy`.

## Local development

- Everything at once: `vercel dev`.
- Or separately: `VERCEL_DEV_PORT=3101 DATABASE_URL=... cargo run --bin today`, then `API_PROXY=http://localhost:3101 npm run dev`.
- Tests: `cargo test` and `npm run build`.
