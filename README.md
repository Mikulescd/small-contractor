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

## Settings and permissions

**More → Settings → User permissions** shows what each role can do. Owners can switch these per role (`role_permissions` table, always on for owners):

- **See all jobs and contacts** (sales and office; on by default). Off means they only reach their own jobs (assigned to them, or they're the sales rep) and contacts (on those jobs, or added by them). RLS enforces it through `can_access_job()` and `can_access_contact()`; use those in the policies of any new table that hangs off a job or contact. A job they create is assigned to them automatically.
- **See the training link** (on by default).
- **Send password resets to teammates** (on for admins by default).

Admins can only view it, and other roles don't see Settings. Everything else a role can do is fixed by the RLS policies. `src/lib/auth/permissions.ts` only describes those rules, so keep the two in step.

**Company profile** (owners and admins) edits the company name, phone, email and logo. Logos are in the private `company-logos` bucket at `{company_id}/{uuid}.png|jpg`; the whole team can see them, and they show on the More page.

**Education link** (owners and admins) puts a Training button under More.

**Third-party credentials** (owners only) stores DocuSign API settings in `integration_credentials`. The private key is encrypted in Supabase Vault and no app user can read it back. Nothing uses these credentials yet.

## Password resets

- **Forgot password?** on the login page emails a reset link.
- **More → Team → Reset password** emails one to a teammate. The sender never sees the link or the password.

Saving a new password logs out that person's other devices. A device that's in use can take up to an hour, until its current session token expires.

## Email links

Signup and reset emails use Supabase's **default templates** (the free plan can't edit them). `createEmailLinkClient()` requests them in a way that makes the link work in any browser, not just the one that asked; links land on `/auth/callback`. Always use it for anything that sends an auth email: the normal server client's links only work in the browser that asked.

## Tenant isolation tests

`supabase/tests/tenant_isolation_test.sql` probes **every** table with a `company_id` column, so new
tables are covered automatically. As a company A owner, as company A crew, and while signed out, it
tries to read, update, delete or insert company B rows, or move A rows into B. It also fails if a table
is missing RLS or `company_id`, a policy is open to anonymous users, a view skips RLS, a storage
bucket is public, or a new `SECURITY DEFINER` function appears that hasn't been reviewed.
