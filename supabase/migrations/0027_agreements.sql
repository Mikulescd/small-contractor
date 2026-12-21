-- 0027: signing built into the app, starting with Independent Contractor Agreements.
-- An owner (or a role with the manage_sales switch) uploads the company's own PDF as a template and
-- places boxes on it. A sales rep signs on their phone, then an owner signs, and the finished PDF is
-- saved. The template's wording never changes; boxes only add the rate, dates, names and signatures.
-- When a template is ready, a new rep's tier, a tier change, or a rate change sends an agreement, and
-- the old tier stays in force until both have signed. Reps who were here before the first template
-- aren't asked; their first tier applies right away, and an owner can attach a copy they signed on paper.
--
-- Error codes the app maps to messages:
--   AG404 agreement not found, or not yours to act on   AG409 it's not waiting for that step
--   AG410 the template has been used                     AG422 bad input (effective date, signature, file)
--   AG424 no ready Independent Contractor Agreement template

-- ============================================================
-- Sales settings: how long signing links work (for customer agreements, later), and when this company
-- started using agreements (reps who joined before then aren't asked to sign one).
-- ============================================================
alter table sales_settings
  add column link_days integer not null default 7 check (link_days between 1 and 7),
  add column agreements_started_at timestamptz;

-- ============================================================
-- Templates. Boxes ("fields") are fractions of the page, so they fit any screen:
--   [{ id, type, signer?, page, x, y, w, h, format? }]
-- The app checks the details; the database checks the shape. Once used, a template is frozen
-- (agreements point at it); a new PDF means a new template, and the old one is retired.
-- ============================================================
create table agreement_templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  kind text not null default 'contractor' check (kind in ('contractor')),
  name text not null check (name = trim(name) and length(name) between 1 and 80),
  storage_path text not null unique,
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  pages jsonb not null check (jsonb_typeof(pages) = 'array' and jsonb_array_length(pages) between 1 and 50),
  fields jsonb not null default '[]' check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) <= 100),
  used_at timestamptz,
  retired_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  check (storage_path ~ ('^' || company_id::text || '/templates/[0-9a-f-]{36}\.pdf$'))
);
create unique index agreement_templates_active on agreement_templates (company_id, kind) where retired_at is null;
create trigger agreement_templates_updated_at before update on agreement_templates
  for each row execute function public.set_updated_at();

-- Ready = it has a box for the rep's signature and one for the owner's.
create function public.agreement_fields_ready(p_fields jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select exists (select 1 from jsonb_array_elements(p_fields) f where f ->> 'type' = 'signature' and f ->> 'signer' = 'rep')
     and exists (select 1 from jsonb_array_elements(p_fields) f where f ->> 'type' = 'signature' and f ->> 'signer' = 'owner')
$$;

create function public.ready_contractor_template(p_company_id uuid) returns public.agreement_templates
language sql stable set search_path = '' as $$
  select * from public.agreement_templates
  where company_id = p_company_id and kind = 'contractor' and retired_at is null
    and public.agreement_fields_ready(fields)
$$;

-- ============================================================
-- Agreements. Everything that was agreed is copied in (title, tier, rate, date, names), so a signed
-- agreement never changes when a tier, template or person changes later. Not tied to the membership:
-- signed agreements stay after someone leaves.
-- ============================================================
create table agreements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  kind text not null default 'contractor' check (kind in ('contractor')),
  title text not null check (length(title) between 1 and 80),
  template_id uuid,
  template_sha256 text,
  user_id uuid not null,
  rep_name text,
  rep_email text,
  tier_id uuid,
  tier_name text,
  rate_bp integer check (rate_bp between 1 and 10000),
  effective_date date not null check (effective_date between '2000-01-01' and '2100-12-31'),
  -- app: signed in ContractorCRM · upload: a copy signed elsewhere, attached by an owner
  source text not null default 'app' check (source in ('app', 'upload')),
  status text not null check (status in ('waiting_rep', 'waiting_owner', 'signed', 'declined', 'cancelled')),
  rep_signature text check (rep_signature ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and length(rep_signature) <= 300000),
  rep_signed_name text check (length(rep_signed_name) between 1 and 100),
  rep_signed_at timestamptz,
  rep_ip text check (length(rep_ip) <= 100),
  rep_device text check (length(rep_device) <= 500),
  owner_user_id uuid,
  owner_signature text check (owner_signature ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and length(owner_signature) <= 300000),
  owner_signed_name text check (length(owner_signed_name) between 1 and 100),
  owner_title text check (length(owner_title) <= 100),
  owner_signed_at timestamptz,
  owner_ip text check (length(owner_ip) <= 100),
  owner_device text check (length(owner_device) <= 500),
  decline_reason text check (length(decline_reason) <= 500),
  declined_at timestamptz,
  cancelled_at timestamptz,
  file_path text unique,
  file_sha256 text check (file_sha256 ~ '^[0-9a-f]{64}$'),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (template_id, company_id) references agreement_templates (id, company_id),
  foreign key (tier_id, company_id) references sales_tiers (id, company_id),
  check (file_path ~ ('^' || company_id::text || '/agreements/[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$')),
  check (source = 'upload' or template_id is not null),
  check (status <> 'signed' or (file_path is not null and file_sha256 is not null))
);
-- One open agreement per rep.
create unique index agreements_open on agreements (company_id, user_id) where status in ('waiting_rep', 'waiting_owner');
create index on agreements (company_id, user_id, created_at desc);
create index on agreements (template_id);
create index on agreements (tier_id);
create trigger agreements_updated_at before update on agreements
  for each row execute function public.set_updated_at();

-- ============================================================
-- Access. Everyone in the company can read templates (a rep's signing page shows theirs); only
-- people who manage sales change them. Agreements: those people, and the rep it's for. Nobody writes
-- agreements directly; the functions below do it.
-- ============================================================
alter table agreement_templates enable row level security;
alter table agreements enable row level security;

create policy agreement_templates_select on agreement_templates for select to authenticated
  using (company_id in (select public.my_company_ids()));
create policy agreement_templates_insert on agreement_templates for insert to authenticated
  with check (public.has_permission(company_id, 'manage_sales'));
create policy agreement_templates_update on agreement_templates for update to authenticated
  using (public.has_permission(company_id, 'manage_sales'))
  with check (public.has_permission(company_id, 'manage_sales'));
create policy agreement_templates_delete on agreement_templates for delete to authenticated
  using (public.has_permission(company_id, 'manage_sales'));

create policy agreements_select on agreements for select to authenticated
  using (public.has_permission(company_id, 'manage_sales') or user_id = (select auth.uid()));

revoke all on agreement_templates, agreements from anon, authenticated;
grant select, insert, update, delete on agreement_templates, agreements to authenticated;
grant all on agreement_templates, agreements to service_role;

-- Frozen once used; can't be deleted once used (retire it instead).
create function public.agreement_templates_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.used_at is not null and exists (select 1 from public.companies where id = old.company_id) then
      raise exception 'This template has been used' using errcode = 'AG410';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if old.used_at is not null then
      new.used_at := old.used_at;
      if new.storage_path <> old.storage_path or new.file_sha256 <> old.file_sha256 or new.pages <> old.pages
         or new.fields <> old.fields or new.kind <> old.kind then
        raise exception 'This template has been used' using errcode = 'AG410';
      end if;
    end if;
    if new.company_id <> old.company_id then
      raise exception 'Templates stay in their company' using errcode = 'AG403';
    end if;
  end if;
  -- Retiring is fine with agreements still open: they keep pointing at it and can still be signed.
  return new;
end $$;
create trigger agreement_templates_guard before insert or update or delete on agreement_templates
  for each row execute function public.agreement_templates_guard();

-- The first time a contractor template is ready, the company starts asking new reps to sign.
create function public.agreement_templates_started() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.sales_settings (company_id, agreements_started_at) values (new.company_id, now())
  on conflict (company_id) do update
    set agreements_started_at = coalesce(public.sales_settings.agreements_started_at, now());
  return null;
end $$;
create trigger agreement_templates_started after insert or update of fields, retired_at on agreement_templates
  for each row when (new.kind = 'contractor' and new.retired_at is null and public.agreement_fields_ready(new.fields))
  execute function public.agreement_templates_started();

-- ============================================================
-- Notices about agreements. They're about a person, so job_id is empty and agreement_id is set.
-- The phone gets the body only, which names no one.
--   sign_agreement       to the rep: ready to sign
--   countersign          to owners: the rep signed, add yours
--   agreement_signed     to the rep: both have signed
--   agreement_declined   to owners and people who manage sales: the rep declined
-- ============================================================
alter table notifications add column agreement_id uuid references agreements(id) on delete cascade;
create index on notifications (agreement_id);
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders', 'choose_tier',
  'sign_agreement', 'countersign', 'agreement_signed', 'agreement_declined'));
alter table notifications drop constraint notifications_job_check;
alter table notifications add constraint notifications_job_check check ((job_id is null) = (kind in (
  'choose_tier', 'sign_agreement', 'countersign', 'agreement_signed', 'agreement_declined')));
alter table notifications add constraint notifications_agreement_check check ((agreement_id is not null) = (kind in (
  'sign_agreement', 'countersign', 'agreement_signed', 'agreement_declined')));

alter table companies drop constraint companies_push_kinds_check;
alter table companies add constraint companies_push_kinds_check check (push_kinds <@ array[
  'scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders', 'choose_tier',
  'sign_agreement', 'countersign', 'agreement_signed', 'agreement_declined']);
alter table companies alter column push_kinds set default array[
  'scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders', 'choose_tier',
  'sign_agreement', 'countersign', 'agreement_signed', 'agreement_declined'];
update companies set push_kinds = push_kinds || array['sign_agreement', 'countersign', 'agreement_signed', 'agreement_declined'];

-- ============================================================
-- Starting an agreement (not callable directly). Cancels the rep's open one, if any.
-- ============================================================
create function public.agreement_notify(p_agreement_id uuid, p_kind text, p_user_ids uuid[], p_title text, p_body text)
returns void language sql set search_path = '' as $$
  insert into public.notifications (company_id, user_id, kind, title, body, dedupe_key, agreement_id)
  select a.company_id, u, p_kind, p_title, p_body, p_kind || ':' || a.id, a.id
  from public.agreements a cross join unnest(p_user_ids) u
  where a.id = p_agreement_id and u is not null
  on conflict (user_id, dedupe_key) do nothing
$$;

create function public.agreements_close(p_company_id uuid, p_user_id uuid) returns void
language sql set search_path = '' as $$
  with closed as (
    update public.agreements set status = 'cancelled', cancelled_at = now()
    where company_id = p_company_id and user_id = p_user_id and status in ('waiting_rep', 'waiting_owner')
    returning id)
  delete from public.notifications where agreement_id in (select id from closed)
$$;

create function public.start_rep_agreement(p_company_id uuid, p_user_id uuid, p_tier_id uuid, p_effective_date date)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_template public.agreement_templates;
  v_tier public.sales_tiers;
  v_member public.memberships;
  v_id uuid;
begin
  select * into v_template from public.ready_contractor_template(p_company_id);
  if v_template.id is null then
    raise exception 'No ready agreement template' using errcode = 'AG424';
  end if;
  if p_effective_date is null then
    raise exception 'Choose the effective date' using errcode = 'AG422';
  end if;
  select * into v_member from public.memberships where company_id = p_company_id and user_id = p_user_id;
  if v_member.role is distinct from 'sales' then
    raise exception 'Only sales reps have a tier' using errcode = 'ST422';
  end if;
  select * into v_tier from public.sales_tiers
  where id = p_tier_id and company_id = p_company_id and retired_at is null for update;
  if not found then
    raise exception 'That tier is retired' using errcode = 'ST423';
  end if;

  perform public.agreements_close(p_company_id, p_user_id);
  insert into public.agreements (company_id, title, template_id, template_sha256, user_id, rep_name, rep_email,
    tier_id, tier_name, rate_bp, effective_date, status, created_by)
  values (p_company_id, v_template.name, v_template.id, v_template.file_sha256, p_user_id, v_member.full_name, v_member.email,
    v_tier.id, v_tier.name, v_tier.rate_bp, p_effective_date, 'waiting_rep', (select auth.uid()))
  returning id into v_id;
  update public.agreement_templates set used_at = now() where id = v_template.id and used_at is null;
  update public.sales_tiers set used_at = now() where id = v_tier.id and used_at is null;
  perform public.agreement_notify(v_id, 'sign_agreement', array[p_user_id], v_template.name,
    'Your ' || v_template.name || ' is ready to sign.');
  return v_id;
end $$;

-- A rep's tier from an invite: an agreement if the company uses them, otherwise right away.
create function public.give_new_rep_tier(p_company_id uuid, p_user_id uuid, p_tier_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if (select id from public.ready_contractor_template(p_company_id)) is not null then
    perform public.start_rep_agreement(p_company_id, p_user_id, p_tier_id,
      (select (now() at time zone coalesce(time_zone, 'UTC'))::date from public.companies where id = p_company_id));
  else
    insert into public.sales_rep_tiers (company_id, user_id, tier_id) values (p_company_id, p_user_id, p_tier_id)
    on conflict (company_id, user_id) do nothing;
  end if;
end $$;

revoke execute on function public.agreement_notify(uuid, text, uuid[], text, text), public.agreements_close(uuid, uuid),
  public.start_rep_agreement(uuid, uuid, uuid, date), public.give_new_rep_tier(uuid, uuid, uuid)
  from public, anon, authenticated;

-- ============================================================
-- What the app calls
-- ============================================================
-- Picks a rep's tier. Returns what happened:
--   set        it applies now (no ready template, or a rep from before agreements gets their first tier)
--   sent       an agreement went to the rep; their tier changes once both have signed
--   same       nothing to do
--   cancelled  they're back on the tier they have, so the open agreement for another one was cancelled
-- p_send: send an agreement even for the tier they already have (a new copy, or after one was declined).
create function public.assign_rep_tier(p_company_id uuid, p_user_id uuid, p_tier_id uuid,
  p_effective_date date default null, p_send boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_member public.memberships;
  v_current uuid;
  v_started timestamptz;
  v_open public.agreements;
begin
  if not public.has_permission(p_company_id, 'manage_sales') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_member from public.memberships where company_id = p_company_id and user_id = p_user_id for update;
  if v_member.role is distinct from 'sales' then
    raise exception 'Only sales reps have a tier' using errcode = 'ST422';
  end if;
  select tier_id into v_current from public.sales_rep_tiers where company_id = p_company_id and user_id = p_user_id;
  select agreements_started_at into v_started from public.sales_settings where company_id = p_company_id;
  select * into v_open from public.agreements
  where company_id = p_company_id and user_id = p_user_id and status in ('waiting_rep', 'waiting_owner');

  if (select id from public.ready_contractor_template(p_company_id)) is null
     or (not p_send and v_current is null and v_open.id is null and v_member.created_at < v_started) then
    insert into public.sales_rep_tiers (company_id, user_id, tier_id) values (p_company_id, p_user_id, p_tier_id)
    on conflict (company_id, user_id) do update set tier_id = excluded.tier_id;
    return 'set';
  end if;
  if not p_send and v_current is not distinct from p_tier_id then
    if v_open.id is not null then
      perform public.agreements_close(p_company_id, p_user_id);
      return 'cancelled';
    end if;
    return 'same';
  end if;
  perform public.start_rep_agreement(p_company_id, p_user_id, p_tier_id, p_effective_date);
  return 'sent';
end $$;

-- After a tier's rate changes: everyone on it gets a new agreement at the new rate. That's reps on
-- it now with nothing open, plus anyone whose open agreement is for this tier. Returns how many.
create function public.send_tier_agreements(p_tier_id uuid, p_effective_date date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_company uuid := (select company_id from public.sales_tiers where id = p_tier_id);
  v_user uuid;
  v_count integer := 0;
begin
  if v_company is null or not public.has_permission(v_company, 'manage_sales') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if (select id from public.ready_contractor_template(v_company)) is null then
    return 0;
  end if;
  for v_user in
    select r.user_id from public.sales_rep_tiers r
    where r.tier_id = p_tier_id and not exists (
      select 1 from public.agreements a where a.company_id = r.company_id and a.user_id = r.user_id
        and a.status in ('waiting_rep', 'waiting_owner'))
    union
    select a.user_id from public.agreements a
    where a.company_id = v_company and a.tier_id = p_tier_id and a.status in ('waiting_rep', 'waiting_owner')
  loop
    perform public.start_rep_agreement(v_company, v_user, p_tier_id, p_effective_date);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

create function public.sign_agreement_as_rep(p_agreement_id uuid, p_signature text, p_name text,
  p_ip text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_a public.agreements;
begin
  select * into v_a from public.agreements where id = p_agreement_id and user_id = (select auth.uid()) for update;
  if not found or v_a.company_id not in (select public.my_company_ids()) then
    raise exception 'Agreement not found' using errcode = 'AG404';
  end if;
  if v_a.status <> 'waiting_rep' then
    raise exception 'This agreement is not waiting for you' using errcode = 'AG409';
  end if;
  if coalesce(trim(p_name), '') = '' or p_signature is null then
    raise exception 'Sign and type your name' using errcode = 'AG422';
  end if;
  update public.agreements set status = 'waiting_owner', rep_signature = p_signature, rep_signed_name = trim(p_name),
    rep_signed_at = now(), rep_ip = left(p_ip, 100), rep_device = left(p_device, 500)
  where id = v_a.id;
  delete from public.notifications where agreement_id = v_a.id and kind = 'sign_agreement';
  perform public.agreement_notify(v_a.id, 'countersign',
    array(select user_id from public.memberships where company_id = v_a.company_id and role = 'owner'),
    coalesce(v_a.rep_name, v_a.rep_email, 'Sales rep'), 'A sales rep signed their ' || v_a.title || '. Add your signature.');
end $$;

-- The app makes the finished PDF with both signatures, saves it, then calls this with its path and
-- fingerprint. p_signed_at is the time printed on the PDF.
create function public.sign_agreement_as_owner(p_agreement_id uuid, p_signature text, p_name text, p_title text,
  p_signed_at timestamptz, p_file_path text, p_file_sha256 text, p_ip text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_a public.agreements;
begin
  select * into v_a from public.agreements where id = p_agreement_id for update;
  if not found or not public.has_role(v_a.company_id, array['owner']::public.user_role[]) then
    raise exception 'Agreement not found' using errcode = 'AG404';
  end if;
  if v_a.status <> 'waiting_owner' then
    raise exception 'This agreement is not waiting for an owner' using errcode = 'AG409';
  end if;
  if coalesce(trim(p_name), '') = '' or p_signature is null or p_signed_at is null
     or abs(extract(epoch from now() - p_signed_at)) > 900
     or p_file_path not like v_a.company_id::text || '/agreements/' || v_a.id::text || '/%'
     or not exists (select 1 from storage.objects where bucket_id = 'agreements' and name = p_file_path) then
    raise exception 'Bad signature or file' using errcode = 'AG422';
  end if;
  update public.agreements set status = 'signed', owner_user_id = (select auth.uid()), owner_signature = p_signature,
    owner_signed_name = trim(p_name), owner_title = nullif(trim(p_title), ''), owner_signed_at = p_signed_at,
    owner_ip = left(p_ip, 100), owner_device = left(p_device, 500), file_path = p_file_path, file_sha256 = p_file_sha256
  where id = v_a.id;
  -- The new tier is in force now.
  if v_a.tier_id is not null then
    insert into public.sales_rep_tiers (company_id, user_id, tier_id) values (v_a.company_id, v_a.user_id, v_a.tier_id)
    on conflict (company_id, user_id) do update set tier_id = excluded.tier_id;
  end if;
  delete from public.notifications where agreement_id = v_a.id and kind = 'countersign';
  perform public.agreement_notify(v_a.id, 'agreement_signed', array[v_a.user_id], v_a.title,
    'Your ' || v_a.title || ' is signed by both sides.');
end $$;

create function public.decline_agreement(p_agreement_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.agreements;
begin
  select * into v_a from public.agreements where id = p_agreement_id and user_id = (select auth.uid()) for update;
  if not found or v_a.company_id not in (select public.my_company_ids()) then
    raise exception 'Agreement not found' using errcode = 'AG404';
  end if;
  if v_a.status <> 'waiting_rep' then
    raise exception 'This agreement is not waiting for you' using errcode = 'AG409';
  end if;
  update public.agreements set status = 'declined', declined_at = now(), decline_reason = nullif(left(trim(p_reason), 500), '')
  where id = v_a.id;
  delete from public.notifications where agreement_id = v_a.id and kind = 'sign_agreement';
  perform public.agreement_notify(v_a.id, 'agreement_declined',
    array(select m.user_id from public.memberships m where m.company_id = v_a.company_id and (
      m.role = 'owner' or exists (select 1 from public.role_permissions p where p.company_id = m.company_id
        and p.role = m.role and p.permission = 'manage_sales' and p.allowed))),
    coalesce(v_a.rep_name, v_a.rep_email, 'Sales rep'), 'A sales rep declined their ' || v_a.title || '.');
end $$;

create function public.cancel_agreement(p_agreement_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.agreements;
begin
  select * into v_a from public.agreements where id = p_agreement_id for update;
  if not found or not public.has_permission(v_a.company_id, 'manage_sales') then
    raise exception 'Agreement not found' using errcode = 'AG404';
  end if;
  if v_a.status not in ('waiting_rep', 'waiting_owner') then
    raise exception 'This agreement is not open' using errcode = 'AG409';
  end if;
  perform public.agreements_close(v_a.company_id, v_a.user_id);
end $$;

-- A copy signed on paper or elsewhere, attached and marked signed. Records their current tier and
-- rate if they have one; doesn't change their tier.
create function public.attach_signed_agreement(p_company_id uuid, p_user_id uuid, p_title text, p_effective_date date,
  p_file_path text, p_file_sha256 text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_member public.memberships;
  v_tier public.sales_tiers;
  v_id uuid := gen_random_uuid();
begin
  if not public.has_permission(p_company_id, 'manage_sales') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_member from public.memberships where company_id = p_company_id and user_id = p_user_id;
  if v_member.role is distinct from 'sales' then
    raise exception 'Only sales reps have this agreement' using errcode = 'ST422';
  end if;
  if p_effective_date is null or coalesce(trim(p_title), '') = ''
     or p_file_path not like p_company_id::text || '/agreements/%'
     or not exists (select 1 from storage.objects where bucket_id = 'agreements' and name = p_file_path) then
    raise exception 'Bad date or file' using errcode = 'AG422';
  end if;
  select t.* into v_tier from public.sales_rep_tiers r join public.sales_tiers t on t.id = r.tier_id
  where r.company_id = p_company_id and r.user_id = p_user_id;
  insert into public.agreements (id, company_id, title, user_id, rep_name, rep_email, tier_id, tier_name, rate_bp,
    effective_date, source, status, file_path, file_sha256, created_by)
  values (v_id, p_company_id, left(trim(p_title), 80), p_user_id, v_member.full_name, v_member.email, v_tier.id, v_tier.name,
    v_tier.rate_bp, p_effective_date, 'upload', 'signed', p_file_path, p_file_sha256, (select auth.uid()));
  return v_id;
end $$;

revoke execute on function public.assign_rep_tier(uuid, uuid, uuid, date, boolean), public.send_tier_agreements(uuid, date),
  public.sign_agreement_as_rep(uuid, text, text, text, text),
  public.sign_agreement_as_owner(uuid, text, text, text, timestamptz, text, text, text, text),
  public.decline_agreement(uuid, text), public.cancel_agreement(uuid),
  public.attach_signed_agreement(uuid, uuid, text, date, text, text) from public, anon;
grant execute on function public.assign_rep_tier(uuid, uuid, uuid, date, boolean), public.send_tier_agreements(uuid, date),
  public.sign_agreement_as_rep(uuid, text, text, text, text),
  public.sign_agreement_as_owner(uuid, text, text, text, timestamptz, text, text, text, text),
  public.decline_agreement(uuid, text), public.cancel_agreement(uuid),
  public.attach_signed_agreement(uuid, uuid, text, date, text, text) to authenticated, service_role;

-- ============================================================
-- Storage: private "agreements" bucket, PDFs only.
--   {company}/templates/{uuid}.pdf               a template
--   {company}/agreements/{uuid}/{uuid}.pdf       a signed copy (folder = the agreement, or a new id for an attached one)
-- People who manage sales read and add files there. A rep reads the template and the signed copy of
-- their own agreements. Files in use can't be deleted; no updates (a new file is a new path).
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agreements', 'agreements', false, 15728640, array['application/pdf'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create function public.agreement_object_access(p_name text, p_action text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_company uuid;
begin
  if p_name is null or p_name !~ '^[0-9a-f-]{36}/(templates/[0-9a-f-]{36}|agreements/[0-9a-f-]{36}/[0-9a-f-]{36})\.pdf$'
     or split_part(p_name, '/', 1) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  v_company := split_part(p_name, '/', 1)::uuid;
  if v_company not in (select public.my_company_ids()) then
    return false;
  end if;
  if p_action = 'read' then
    return public.has_permission(v_company, 'manage_sales') or exists (
      select 1 from public.agreements a left join public.agreement_templates t on t.id = a.template_id
      where a.company_id = v_company and a.user_id = (select auth.uid())
        and (a.file_path = p_name or t.storage_path = p_name));
  elsif p_action = 'insert' then
    return public.has_permission(v_company, 'manage_sales');
  elsif p_action = 'delete' then
    return public.has_permission(v_company, 'manage_sales')
      and not exists (select 1 from public.agreement_templates where storage_path = p_name)
      and not exists (select 1 from public.agreements where file_path = p_name);
  end if;
  return false;
end $$;
revoke all on function public.agreement_object_access(text, text) from public, anon;
grant execute on function public.agreement_object_access(text, text) to authenticated;

create policy agreements_objects_select on storage.objects for select to authenticated
  using (bucket_id = 'agreements' and public.agreement_object_access(name, 'read'));
create policy agreements_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'agreements' and public.agreement_object_access(name, 'insert'));
create policy agreements_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'agreements' and public.agreement_object_access(name, 'delete'));

-- ============================================================
-- Changes to earlier rules
-- ============================================================
-- A tier is "in use" also while an open agreement offers it (0025 otherwise).
create or replace function public.sales_tiers_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.used_at is not null and exists (select 1 from public.companies where id = old.company_id) then
      raise exception 'This tier has been used' using errcode = 'ST410';
    end if;
    return old;
  end if;
  if old.used_at is not null then new.used_at := old.used_at; end if;
  if new.retired_at is not null and old.retired_at is null
     and (exists (select 1 from public.sales_rep_tiers where tier_id = old.id)
       or exists (select 1 from public.invitation_sales_tiers where tier_id = old.id)
       or exists (select 1 from public.agreements where tier_id = old.id and status in ('waiting_rep', 'waiting_owner'))) then
    raise exception 'This tier is in use' using errcode = 'ST409';
  end if;
  return new;
end $$;

-- No "choose a tier" notice while an agreement is on its way (0026 otherwise).
create or replace function public.memberships_need_tier() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (company_id, user_id, kind, title, body, dedupe_key)
  select m.company_id, o.user_id, 'choose_tier', coalesce(m.full_name, m.email, 'New sales rep'),
    'A sales rep needs a tier. Choose one on the Team page.', 'choose_tier:' || m.id
  from public.memberships m
  join public.memberships o on o.company_id = m.company_id and (
    o.role = 'owner'
    or exists (select 1 from public.role_permissions p
               where p.company_id = o.company_id and p.role = o.role and p.permission = 'manage_sales' and p.allowed))
  where m.id = new.id and m.role = 'sales'
    and o.user_id is distinct from (select auth.uid())
    and not exists (select 1 from public.sales_rep_tiers r where r.company_id = m.company_id and r.user_id = m.user_id)
    and not exists (select 1 from public.agreements a where a.company_id = m.company_id and a.user_id = m.user_id
                    and a.status in ('waiting_rep', 'waiting_owner'))
    and exists (select 1 from public.sales_tiers t where t.company_id = m.company_id and t.retired_at is null)
  on conflict (user_id, dedupe_key) do nothing;
  return null;
end $$;

-- Someone who stops being a sales rep, or leaves, has their open agreement cancelled. Signed ones stay.
create function public.memberships_close_agreements() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.agreements_close(old.company_id, old.user_id);
  return null;
end $$;
create trigger memberships_close_agreements after update of role on memberships
  for each row when (old.role = 'sales' and new.role <> 'sales') execute function public.memberships_close_agreements();
create trigger memberships_close_agreements_removed after delete on memberships
  for each row when (old.role = 'sales') execute function public.memberships_close_agreements();

revoke execute on function public.agreement_templates_guard(), public.agreement_templates_started(),
  public.memberships_close_agreements() from public, anon, authenticated;

-- ============================================================
-- accept_invitation: same as 0025, except the invite's tier goes through give_new_rep_tier.
-- ============================================================
create or replace function public.accept_invitation(p_invitation_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.invitations;
  v_user auth.users;
  v_matches uuid[];
  v_worker public.crew_workers;
  v_tier_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select * into v_inv from public.invitations where id = p_invitation_id for update;
  if not found then
    raise exception 'Invitation not found' using errcode = 'IV404';
  end if;

  select * into v_user from auth.users where id = v_uid;
  if lower(v_user.email) is distinct from v_inv.email or v_user.email_confirmed_at is null then
    raise exception 'This invitation is for a different email' using errcode = 'IV403';
  end if;
  if v_inv.expires_at < now() then
    raise exception 'Invitation expired' using errcode = 'IV410';
  end if;
  if exists (select 1 from public.memberships where user_id = v_uid and company_id <> v_inv.company_id) then
    raise exception 'Already in another company' using errcode = 'IV409';
  end if;

  v_matches := case when v_inv.crew_worker_id is not null then array[v_inv.crew_worker_id]
    else array(select public.matching_crew_workers(v_inv.company_id, v_inv.email, v_inv.phone)) end;
  if cardinality(v_matches) = 1 then
    select * into v_worker from public.crew_workers
    where id = v_matches[1] and company_id = v_inv.company_id for update;
  end if;

  insert into public.memberships (company_id, user_id, role, full_name, email, phone)
  values (v_inv.company_id, v_uid, v_inv.role,
          coalesce(v_worker.name, nullif(trim(v_user.raw_user_meta_data ->> 'full_name'), '')), v_user.email,
          coalesce(v_inv.phone, v_worker.phone))
  on conflict (company_id, user_id) do nothing;

  -- The tier picked on the invite: an agreement to sign if the company uses them. If there's no tier,
  -- owners are told to choose one.
  select t.id into v_tier_id
  from public.invitation_sales_tiers i join public.sales_tiers t on t.id = i.tier_id and t.retired_at is null
  where i.invitation_id = v_inv.id;

  -- Before the entry goes: deleting it updates invites linked to it, and the invitations guard
  -- refuses an invite for someone who is now a member.
  delete from public.invitations where id = v_inv.id;

  if v_tier_id is not null
     and exists (select 1 from public.memberships where company_id = v_inv.company_id and user_id = v_uid and role = 'sales') then
    perform public.give_new_rep_tier(v_inv.company_id, v_uid, v_tier_id);
  end if;

  if v_worker.id is not null then
    insert into public.crew_members (crew_id, user_id, company_id)
    select crew_id, v_uid, company_id from public.crew_worker_members where worker_id = v_worker.id
    on conflict do nothing;
    update public.crews set leader_user_id = v_uid, leader_worker_id = null where leader_worker_id = v_worker.id;
    delete from public.crew_workers where id = v_worker.id; -- and their crew_worker_members
  end if;

  return v_inv.company_id;
end $$;
