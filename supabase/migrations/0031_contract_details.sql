-- 0031: what a customer contract needs, collected before any document is made.
--   companies     legal name for documents (the app keeps showing `name`), address, license #,
--                 warranty web address. Owners and admins edit them (existing policy).
--   memberships   job title, printed when the person signs for the company. Only owners and admins
--                 change it, so nobody gives themselves a title.
--   scope_items   the company's scope list (Sales settings): Roofing and Additional trades items,
--                 each with optional choices, a number and a short text. Used items are retired,
--                 not deleted.
--   job_contracts one row per job: second owner, deductible timing, notes, exclusions, estimated dates.
--   job_scope     the scope items picked for a job, with their answers.
--   job_values    gains upgrades_cents; money stays where crew only see it with the switch (0030).

-- ============================================================
-- Company and team member details
-- ============================================================
alter table companies
  add column legal_name text check (length(trim(legal_name)) between 1 and 200),
  add column address text check (length(trim(address)) between 1 and 300),
  add column license_number text check (length(trim(license_number)) between 1 and 100),
  add column warranty_url text check (length(warranty_url) <= 500 and warranty_url ~ '^https?://[^\s]+$');

alter table memberships add column job_title text check (length(trim(job_title)) between 1 and 100);

create function public.memberships_job_title_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null and current_user in ('authenticated', 'anon')
     and new.job_title is distinct from old.job_title and not public.is_admin(new.company_id) then
    raise exception 'Only owners and admins can change job titles' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger memberships_job_title_guard before update of job_title on memberships
  for each row execute function public.memberships_job_title_guard();

-- ============================================================
-- Scope list
-- ============================================================
create function public.scope_choices_ok(p_choices text[]) returns boolean
language sql immutable set search_path = '' as $$
  select cardinality(p_choices) <= 10
    and coalesce(bool_and(length(trim(c)) between 1 and 40 and c = trim(c)), true)
    and count(distinct lower(c)) = count(*)
  from unnest(p_choices) c
$$;

create table scope_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  section text not null check (section in ('roofing', 'trades')),
  name text not null check (length(trim(name)) between 1 and 80),
  choices text[] not null default '{}' check (public.scope_choices_ok(choices)),
  number_label text check (length(trim(number_label)) between 1 and 40),
  text_label text check (length(trim(text_label)) between 1 and 40),
  position integer not null default 0,
  retired_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id)
);
create unique index scope_items_name_key on scope_items (company_id, lower(name));
create trigger scope_items_updated_at before update on scope_items
  for each row execute function public.set_updated_at();

create table job_contracts (
  job_id uuid primary key,
  company_id uuid not null references companies(id) on delete cascade,
  owner2_name text check (length(trim(owner2_name)) between 1 and 120),
  owner2_phone text check (length(owner2_phone) <= 30),
  owner2_email text check (length(owner2_email) <= 254),
  deductible_timing text check (deductible_timing in ('signing', 'commencement')),
  notes text check (length(notes) <= 4000),
  exclusions text check (length(exclusions) <= 4000),
  estimated_start date,
  estimated_completion date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (job_id, company_id) references jobs (id, company_id) on delete cascade,
  -- A second owner's phone or email means nothing without their name.
  check (owner2_name is not null or (owner2_phone is null and owner2_email is null)),
  check (estimated_completion >= estimated_start)
);
create index on job_contracts (company_id);
create trigger job_contracts_updated_at before update on job_contracts
  for each row execute function public.set_updated_at();

-- A used item can't be deleted (restrict): it's retired instead.
create table job_scope (
  job_id uuid not null,
  item_id uuid not null,
  company_id uuid not null references companies(id) on delete cascade,
  choice text,
  amount numeric(9, 2) check (amount >= 0),
  detail text check (length(trim(detail)) between 1 and 200),
  created_at timestamptz not null default now(),
  primary key (job_id, item_id),
  foreign key (job_id, company_id) references jobs (id, company_id) on delete cascade,
  foreign key (item_id, company_id) references scope_items (id, company_id) on delete restrict
);
create index on job_scope (company_id);
create index on job_scope (item_id);

-- Answers must fit the item: a choice it offers, and a number or text only where it asks for one.
-- A retired item can stay on jobs that have it but can't be added to more. Error SC422.
create function public.job_scope_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_item public.scope_items;
begin
  select * into v_item from public.scope_items where id = new.item_id and company_id = new.company_id;
  if v_item.id is null then
    raise exception 'Unknown scope item' using errcode = 'SC422';
  end if;
  if tg_op = 'INSERT' and v_item.retired_at is not null then
    raise exception 'That scope item is retired' using errcode = 'SC422';
  end if;
  if (new.choice is not null and not new.choice = any(v_item.choices))
     or (new.amount is not null and v_item.number_label is null)
     or (new.detail is not null and v_item.text_label is null) then
    raise exception 'That answer doesn''t fit the scope item' using errcode = 'SC422';
  end if;
  return new;
end $$;
create trigger job_scope_guard before insert or update on job_scope
  for each row execute function public.job_scope_guard();

-- ============================================================
-- Upgrades: money, so it lives in job_values with the estimated value
-- ============================================================
alter table job_values alter column estimated_value_cents drop not null;
alter table job_values add column upgrades_cents integer check (upgrades_cents >= 0);
alter table job_values add constraint job_values_not_empty
  check (estimated_value_cents is not null or upgrades_cents is not null);

-- ============================================================
-- Access
-- ============================================================
alter table scope_items enable row level security;
alter table job_contracts enable row level security;
alter table job_scope enable row level security;

-- The whole team reads the list (crew see a job's scope); sales managers change it.
create policy scope_items_select on scope_items for select to authenticated
  using (company_id in (select public.my_company_ids()));
create policy scope_items_insert on scope_items for insert to authenticated
  with check (public.has_permission(company_id, 'manage_sales'));
create policy scope_items_update on scope_items for update to authenticated
  using (public.has_permission(company_id, 'manage_sales'))
  with check (public.has_permission(company_id, 'manage_sales'));
create policy scope_items_delete on scope_items for delete to authenticated
  using (public.has_permission(company_id, 'manage_sales'));

-- Whoever can see the job reads its contract details; staff who can see it change them.
create policy job_contracts_select on job_contracts for select to authenticated
  using (public.can_access_job(job_id));
create policy job_contracts_insert on job_contracts for insert to authenticated
  with check (public.is_staff(company_id) and public.can_access_job(job_id));
create policy job_contracts_update on job_contracts for update to authenticated
  using (public.is_staff(company_id) and public.can_access_job(job_id))
  with check (public.is_staff(company_id) and public.can_access_job(job_id));
create policy job_contracts_delete on job_contracts for delete to authenticated
  using (public.is_staff(company_id) and public.can_access_job(job_id));

create policy job_scope_select on job_scope for select to authenticated
  using (public.can_access_job(job_id));
create policy job_scope_insert on job_scope for insert to authenticated
  with check (public.is_staff(company_id) and public.can_access_job(job_id));
create policy job_scope_update on job_scope for update to authenticated
  using (public.is_staff(company_id) and public.can_access_job(job_id))
  with check (public.is_staff(company_id) and public.can_access_job(job_id));
create policy job_scope_delete on job_scope for delete to authenticated
  using (public.is_staff(company_id) and public.can_access_job(job_id));

revoke all on scope_items, job_contracts, job_scope from anon, authenticated;
grant select, insert, update, delete on scope_items, job_contracts, job_scope to authenticated;
grant all on scope_items, job_contracts, job_scope to service_role;
revoke execute on function public.scope_choices_ok(text[]) from public, anon;
grant execute on function public.scope_choices_ok(text[]) to authenticated, service_role;
