# Prompts to paste into Claude Code, in order

Run each one, test what it built, commit, then move on.

**1. Scaffold**
> Read CLAUDE.md and docs/SPEC.md. Scaffold a Next.js (App Router, TypeScript, Tailwind) app with pnpm in this folder without overwriting CLAUDE.md, docs/, or supabase/. Add shadcn/ui, zod, react-hook-form, Vitest, and Playwright. Set up Supabase client helpers for server and browser using @supabase/ssr. Add .env.example. Plan first, then build.

**2. Database**
> Review supabase/migrations/0001_init.sql against the spec and suggest fixes before applying. Then add a migration for signup: a secure function that creates a company plus an owner membership for the current user. Add crew-only RLS so crew users only see jobs they're assigned to. Generate TypeScript types.

**3. Auth & company setup**
> Build sign up, log in, log out, and an onboarding step that creates the company. Add an app shell with mobile bottom navigation (Jobs, Contacts, Calendar, More) and a desktop sidebar.

**4. Contacts & properties**
> Build contacts list with search, create/edit forms, and properties on the contact detail page. Mobile-first.

**5. Jobs & pipeline**
> Build jobs: create from a contact/property, a kanban pipeline by stage with drag-and-drop, list view with filters, and a job detail page with insurance fields and an activity timeline. Log stage changes to job_activity.

**6. Photos**
> Add photo/document upload on the job page using the phone camera, stored in Supabase Storage at {company_id}/{job_id}/..., with storage policies enforcing tenant isolation. Show a photo grid.

**7. Seed + tests**
> Create seed data for two companies with realistic roofing jobs, and write tests proving company A can never read company B's data.
