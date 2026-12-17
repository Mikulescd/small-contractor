# ContractorCRM — Project Instructions for Claude Code

Multi-tenant SaaS CRM for roofing contractors (later: other trades).
First customer / design partner: one roofing company currently using ~20 separate apps.
Goal: replace their most painful apps with one simple, mobile-friendly system we can sell to many companies.

Read `docs/SPEC.md` for the MVP scope and user stories before starting any feature.

## Tech stack (do not swap without asking)
- TypeScript everywhere, strict mode
- Next.js (App Router) — web app + server actions / route handlers
- Tailwind CSS + shadcn/ui for components
- Supabase: Postgres, Auth, Storage (photos/docs), Row Level Security
- Stripe (subscriptions for our customers; payment links/invoices for homeowners) — later phase
- Resend for email, Twilio for SMS — later phase
- Hosting: Vercel
- Package manager: pnpm
- Validation: zod. Forms: react-hook-form.
- Tests: Vitest for logic, Playwright for key flows

## Non-negotiable rules
1. **Multi-tenancy:** every business table has `company_id uuid not null`. RLS policies restrict all reads/writes to the user's company. Never query without tenant scoping; never use the service-role key in client code.
2. **Mobile-first UI:** crews and sales reps use phones on job sites. Every screen must work at 375px wide. Big tap targets.
3. **No one-off customer code.** Customer-specific behavior goes into per-company settings/templates, never `if (company === ...)`.
4. **Database changes only via migrations** in `supabase/migrations/`. Regenerate types after each migration (`supabase gen types typescript --local > src/lib/database.types.ts`).
5. Keep it simple: prefer server components and server actions; avoid adding libraries without a clear reason.
6. Money is stored as integer cents. Timestamps are `timestamptz`.
7. Secrets live in `.env.local` (never committed). Keep `.env.example` updated.

## Roles
`owner`, `admin`, `sales`, `office`, `crew`. Crew sees only jobs assigned to them and can upload photos / update status.

## Workflow
- Work in small steps. For each feature: plan → migration (if needed) → server logic → UI → test → commit.
- Run `pnpm lint && pnpm typecheck && pnpm test` before saying a task is done.
- Commit after each working step with a clear message.
- When unsure about a product decision, ask instead of guessing.

## Commands
- `pnpm dev` — run app locally
- `supabase start` — local Supabase (requires Docker)
- `supabase db reset` — re-run all migrations + seed locally
- `pnpm test` / `pnpm test:e2e`
