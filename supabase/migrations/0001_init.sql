-- RoofCRM initial schema (Phase 1). Multi-tenant via company_id + RLS.

create extension if not exists "pgcrypto";

-- ---------- Tenancy ----------
create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  logo_path text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create type user_role as enum ('owner','admin','sales','office','crew');

create table memberships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role user_role not null default 'sales',
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  unique (company_id, user_id)
);

-- Helper: companies the current user belongs to
create or replace function public.my_company_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select company_id from memberships where user_id = auth.uid()
$$;

-- ---------- CRM ----------
create table contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  kind text not null default 'person' check (kind in ('person','business')),
  first_name text,
  last_name text,
  business_name text,
  email text,
  phone text,
  source text,              -- referral, door knock, web, storm, etc.
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table properties (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  street text not null,
  city text,
  state text,
  zip text,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);

create type job_stage as enum (
  'lead','inspection_scheduled','estimate_sent','signed','scheduled',
  'in_progress','complete','invoiced','paid','lost'
);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  contact_id uuid not null references contacts(id),
  property_id uuid references properties(id),
  title text not null,
  job_type text not null default 'replacement',   -- replacement, repair, inspection, gutters, other
  stage job_stage not null default 'lead',
  lost_reason text,
  is_insurance boolean not null default false,
  insurance_carrier text,
  claim_number text,
  adjuster_name text,
  adjuster_phone text,
  deductible_cents integer,
  date_of_loss date,
  estimated_value_cents integer,
  owner_user_id uuid references auth.users(id),   -- sales rep responsible
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table job_assignments (
  job_id uuid not null references jobs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  company_id uuid not null references companies(id) on delete cascade,
  primary key (job_id, user_id)
);

create table job_activity (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade,
  user_id uuid references auth.users(id),
  kind text not null default 'note',   -- note, stage_change, upload, email, sms, system
  body text,
  data jsonb,
  created_at timestamptz not null default now()
);

create table job_files (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade,
  storage_path text not null,          -- {company_id}/{job_id}/{uuid}.jpg
  kind text not null default 'photo',  -- photo, document
  caption text,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- ---------- Indexes ----------
create index on memberships (user_id);
create index on contacts (company_id);
create index on properties (company_id, contact_id);
create index on jobs (company_id, stage);
create index on job_activity (job_id, created_at desc);
create index on job_files (job_id);

-- ---------- updated_at trigger ----------
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger jobs_updated_at before update on jobs
  for each row execute function set_updated_at();

-- ---------- Row Level Security ----------
alter table companies       enable row level security;
alter table memberships     enable row level security;
alter table contacts        enable row level security;
alter table properties      enable row level security;
alter table jobs            enable row level security;
alter table job_assignments enable row level security;
alter table job_activity    enable row level security;
alter table job_files       enable row level security;

create policy "members read own company" on companies
  for select using (id in (select my_company_ids()));
create policy "members read memberships" on memberships
  for select using (company_id in (select my_company_ids()));

-- Generic tenant policy for business tables
do $$
declare t text;
begin
  foreach t in array array['contacts','properties','jobs','job_assignments','job_activity','job_files'] loop
    execute format(
      'create policy "tenant isolation" on %I for all
         using (company_id in (select my_company_ids()))
         with check (company_id in (select my_company_ids()));', t);
  end loop;
end $$;

-- NOTE: crew-only restrictions (see only assigned jobs) and company signup
-- (create company + owner membership) are handled in a follow-up migration.
