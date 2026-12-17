# ContractorCRM

Multi-tenant CRM for general contractors. See `CLAUDE.md` (project rules) and `docs/SPEC.md` (MVP scope).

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
| `pnpm db:seed` | Load (or refresh) the demo companies below, keeping your own local accounts |
| `supabase db reset` | Wipe the local database, re-run all migrations + seed |
| `pnpm db:types` | Regenerate DB types after a migration |

## Demo data (local only)

`supabase/seed.sql` creates two companies with realistic jobs in every stage, insurance
claims, crew assignments and timelines. Log in with any of these; the password is `password123`.

| Company | Owner | Sales | Office | Crew |
| --- | --- | --- | --- | --- |
| Summit Roofing (Denver) | owner@summit.example | sales@summit.example | office@summit.example | crew@summit.example, crew2@summit.example |
| Gulf Coast Exteriors (Houston) | owner@gulfcoast.example | sales@gulfcoast.example | office@gulfcoast.example | crew@gulfcoast.example |

Log in as both companies (e.g. in a normal and a private window) to see they never share data.
Crew logins show only their assigned jobs.

## Team invites

Owners and admins invite people from **More → Team**. There's no email sending yet: the app shows a link to copy or share (text it to crew). The link:

- works for 7 days, and only for the invited email (they sign up or log in with it; the database checks the email matches and is confirmed);
- shows up again on the company setup page after signing up, so the sign-up confirmation email still leads them to it. While an invite is open they can only join that team, not start their own company;
- is refused if that email is already in another company (no company switcher yet).

"New link" replaces an invite's link (the old one stops working). Only the link's SHA-256 hash is stored. Only owners can invite or make owners; a company always keeps one owner.

## Tenant isolation tests

`supabase/tests/tenant_isolation_test.sql` probes **every** table with a `company_id` column, so new
tables are covered automatically. As a company A owner, as company A crew, and while signed out, it
tries to read, update, delete or insert company B rows, or move A rows into B. It also fails if a table
is missing RLS or `company_id`, a policy is open to anonymous users, a view skips RLS, a storage
bucket is public, or a new `SECURITY DEFINER` function appears that hasn't been reviewed.
