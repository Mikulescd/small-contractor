# ContractorCRM — MVP Spec

## Goal
One app a small-to-mid roofing company can run on day to day: lead → inspection → estimate → signed → scheduled → complete → invoiced → paid.
Integrate (don't rebuild) accounting via QuickBooks Online.

## Job pipeline stages (configurable per company; these are defaults)
`lead` → `signed` → `scheduled` → `complete` → `invoiced` → `paid`
Plus terminal state `lost` (with reason).

## Phase 1 — Foundation (weeks 1–4)
- [ ] Sign up creates a Company + owner user; owner can invite users by email with a role
- [ ] Contacts: create/edit/search homeowners & businesses (name, phone, email, notes)
- [ ] Properties: address(es) per contact
- [ ] Jobs: create a job for a property; job type (replacement, repair, inspection, gutters, other); insurance vs retail
- [ ] Pipeline board (kanban by stage, drag to move) + list view with filters
- [ ] Job detail page: info, stage, assigned users, notes/activity timeline
- [ ] Photo & document upload from phone camera to a job (Supabase Storage, tenant-scoped paths)
- [ ] Insurance fields on job: carrier, claim #, adjuster name/phone, deductible, date of loss

## Phase 2 — Estimates (weeks 5–8)
- [ ] Company price list (products/services with unit, cost, price)
- [ ] Estimate templates (e.g. "Full tear-off, architectural shingle")
- [ ] Estimate builder: sections + line items, quantity × price, tax, discount, totals
- [ ] Good / Better / Best options on one estimate
- [ ] Branded PDF (company logo, colors, terms)
- [ ] Send estimate by email/SMS link; homeowner views and e-signs on phone
- [ ] Signing moves the job to `signed` automatically

## Phase 3 — Schedule & Money (weeks 9–12)
- [ ] Crews (named groups of users / subcontractors)
- [ ] Calendar: schedule jobs to crews by day; crew mobile "My jobs today" view
- [ ] Crew can mark started/complete and upload completion photos
  - "Started" logs a timeline note (kind `note`, `data.event = 'crew_started'`); it does not change the stage
  - "Complete" moves the job from `scheduled` to `complete`
- [ ] Invoices from signed estimate (deposit / progress / final)
- [ ] Online payment via Stripe payment link; mark paid manually for checks
- [ ] QuickBooks Online sync: customers + invoices + payments
- [ ] Subscription billing for our customers (Stripe) + plan limits

## Later (not MVP)
Material ordering (ABC Supply / SRS / QXO APIs), EagleView/Hover measurement import, insurance supplement tracking, commissions, customer portal, reporting dashboard, native mobile apps, offline mode.

## User stories to test against
- As a **sales rep**, I can create a lead from my phone in under 60 seconds.
- As a **sales rep**, I can build and send an estimate from a template on my phone at the kitchen table.
- As a **homeowner**, I can open the estimate link, pick an option, and sign without creating an account.
- As **office staff**, I can see every job by stage and who owns it.
- As a **crew lead**, I see only today's jobs, address with map link, and can upload photos.
- As an **owner**, I can see pipeline value by stage and what's unpaid.
