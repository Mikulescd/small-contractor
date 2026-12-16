# RoofCRM

Multi-tenant CRM for roofing contractors. See `CLAUDE.md` (project rules) and `docs/SPEC.md` (MVP scope).

## Setup

Requires Node 24+, pnpm, Docker Desktop, and the Supabase CLI.

```sh
pnpm install
supabase start                 # local Postgres/Auth/Storage (Docker must be running)
cp .env.example .env.local     # fill in URL + publishable key from `supabase status`
pnpm db:types                  # regenerate src/lib/database.types.ts
pnpm dev
```

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run the app at http://localhost:3000 |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Checks to run before every commit |
| `pnpm test:e2e` | Playwright on a production build (375px phone + desktop; needs `supabase start`) |
| `pnpm test:db` | pgTAP tests for RLS / tenancy (needs `supabase start`) |
| `supabase db reset` | Re-run all migrations + seed locally |
| `pnpm db:types` | Regenerate DB types after a migration |
