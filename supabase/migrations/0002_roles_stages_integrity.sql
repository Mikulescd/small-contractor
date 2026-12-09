-- 0002: role-aware RLS, per-company job stages, cross-tenant integrity, crew restrictions.
--
-- Roles: owner, admin, sales, office = "staff" (full access within their company).
--        crew = only jobs assigned to them; can read that job's contact/property,
--        change the job's stage, add notes and upload files. Nothing else.

-- ============================================================
-- Helper functions (security definer so policies can read memberships
-- without recursing into memberships' own RLS)
-- ============================================================

create or replace function public.my_company_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select company_id from public.memberships where user_id = (select auth.uid())
$$;

create or replace function public.has_role(p_company_id uuid, p_roles public.user_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships
    where company_id = p_company_id
      and user_id = (select auth.uid())
      and role = any (p_roles)
  )
$$;

create or replace function public.is_staff(p_company_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role(p_company_id, array['owner','admin','sales','office']::public.user_role[])
$$;

create or replace function public.is_admin(p_company_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role(p_company_id, array['owner','admin']::public.user_role[])
$$;

create or replace function public.is_assigned_to_job(p_job_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.job_assignments
    where job_id = p_job_id and user_id = (select auth.uid())
  )
$$;

-- Contacts/properties a crew member may see: those on jobs assigned to them.
create or replace function public.my_assigned_contact_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select j.contact_id from public.jobs j
  join public.job_assignments a on a.job_id = j.id
  where a.user_id = (select auth.uid())
$$;

create or replace function public.my_assigned_property_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select j.property_id from public.jobs j
  join public.job_assignments a on a.job_id = j.id
  where a.user_id = (select auth.uid()) and j.property_id is not null
$$;

revoke execute on function
  public.my_company_ids(), public.has_role(uuid, public.user_role[]), public.is_staff(uuid),
  public.is_admin(uuid), public.is_assigned_to_job(uuid),
  public.my_assigned_contact_ids(), public.my_assigned_property_ids()
from public, anon;

-- ============================================================
-- updated_at everywhere it matters
-- ============================================================

create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

alter table companies   add column updated_at timestamptz not null default now();
alter table memberships add column updated_at timestamptz not null default now();
alter table contacts    add column updated_at timestamptz not null default now();
alter table properties  add column updated_at timestamptz not null default now();

create trigger companies_updated_at   before update on companies   for each row execute function public.set_updated_at();
create trigger memberships_updated_at before update on memberships for each row execute function public.set_updated_at();
create trigger contacts_updated_at    before update on contacts    for each row execute function public.set_updated_at();
create trigger properties_updated_at  before update on properties  for each row execute function public.set_updated_at();

-- ============================================================
-- Per-company job stages (replaces the fixed job_stage enum)
-- system_key marks stages the app's automations rely on
-- (e.g. e-signing moves a job to the 'signed' stage). Companies can rename,
-- reorder and archive them, and add their own stages (system_key null).
-- ============================================================

create table job_stages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  position integer not null,
  system_key text check (system_key in (
    'lead','inspection_scheduled','estimate_sent','signed','scheduled',
    'in_progress','complete','invoiced','paid','lost'
  )),
  color text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  unique (company_id, system_key),
  unique (company_id, name)
);
create index on job_stages (company_id, position);
create trigger job_stages_updated_at before update on job_stages
  for each row execute function public.set_updated_at();

-- System stages can be renamed/archived but never deleted or re-keyed.
create or replace function public.job_stages_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- Allow the cascade when the whole company is being deleted.
    if old.system_key is not null
       and exists (select 1 from public.companies where id = old.company_id) then
      raise exception 'System stage "%" cannot be deleted; archive it instead', old.name;
    end if;
    return old;
  end if;
  if new.system_key is distinct from old.system_key or new.company_id <> old.company_id then
    raise exception 'system_key and company_id cannot be changed';
  end if;
  return new;
end $$;
create trigger job_stages_guard before update or delete on job_stages
  for each row execute function public.job_stages_guard();

create or replace function public.seed_default_job_stages(p_company_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.job_stages (company_id, name, position, system_key) values
    (p_company_id, 'Lead',                  10,  'lead'),
    (p_company_id, 'Inspection scheduled',  20,  'inspection_scheduled'),
    (p_company_id, 'Estimate sent',         30,  'estimate_sent'),
    (p_company_id, 'Signed',                40,  'signed'),
    (p_company_id, 'Scheduled',             50,  'scheduled'),
    (p_company_id, 'In progress',           60,  'in_progress'),
    (p_company_id, 'Complete',              70,  'complete'),
    (p_company_id, 'Invoiced',              80,  'invoiced'),
    (p_company_id, 'Paid',                  90,  'paid'),
    (p_company_id, 'Lost',                  100, 'lost')
$$;
revoke execute on function public.seed_default_job_stages(uuid) from public, anon, authenticated;

create or replace function public.companies_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seed_default_job_stages(new.id);
  return new;
end $$;
create trigger companies_seed_stages after insert on companies
  for each row execute function public.companies_after_insert();

-- Stages for any companies that already exist.
select public.seed_default_job_stages(id) from companies;

-- ============================================================
-- Cross-tenant integrity: child rows must reference parents in the SAME company.
-- Done with composite foreign keys on (id, company_id).
-- ============================================================

alter table contacts   add constraint contacts_id_company_key   unique (id, company_id);
alter table properties add constraint properties_id_company_key unique (id, company_id);
alter table jobs       add constraint jobs_id_company_key       unique (id, company_id);

alter table properties drop constraint properties_contact_id_fkey;
alter table properties add constraint properties_contact_fkey
  foreign key (contact_id, company_id) references contacts (id, company_id) on delete cascade;

-- Jobs: replace stage enum with stage_id; tenant-safe references.
drop index if exists jobs_company_id_stage_idx;
alter table jobs drop column stage;
drop type job_stage;

alter table jobs add column stage_id uuid not null;
alter table jobs add constraint jobs_stage_fkey
  foreign key (stage_id, company_id) references job_stages (id, company_id);

alter table jobs drop constraint jobs_contact_id_fkey;
alter table jobs add constraint jobs_contact_fkey
  foreign key (contact_id, company_id) references contacts (id, company_id);

alter table jobs drop constraint jobs_property_id_fkey;
alter table jobs add constraint jobs_property_fkey
  foreign key (property_id, company_id) references properties (id, company_id);

-- Sales rep must be a member of the job's company. If they leave, keep the job.
alter table jobs drop constraint jobs_owner_user_id_fkey;
alter table jobs add constraint jobs_owner_member_fkey
  foreign key (company_id, owner_user_id) references memberships (company_id, user_id)
  on delete set null (owner_user_id);

alter table jobs alter column created_by set default auth.uid();
alter table jobs add constraint jobs_job_type_check
  check (job_type in ('replacement','repair','inspection','gutters','other'));
alter table jobs add constraint jobs_money_nonnegative check (
  (deductible_cents is null or deductible_cents >= 0) and
  (estimated_value_cents is null or estimated_value_cents >= 0)
);

alter table contacts alter column created_by set default auth.uid();

-- Assignments: job and user must both belong to the row's company.
alter table job_assignments drop constraint job_assignments_job_id_fkey;
alter table job_assignments add constraint job_assignments_job_fkey
  foreign key (job_id, company_id) references jobs (id, company_id) on delete cascade;
alter table job_assignments drop constraint job_assignments_user_id_fkey;
alter table job_assignments add constraint job_assignments_member_fkey
  foreign key (company_id, user_id) references memberships (company_id, user_id) on delete cascade;

alter table job_activity drop constraint job_activity_job_id_fkey;
alter table job_activity add constraint job_activity_job_fkey
  foreign key (job_id, company_id) references jobs (id, company_id) on delete cascade;
alter table job_activity alter column user_id set default auth.uid();
alter table job_activity add constraint job_activity_kind_check
  check (kind in ('note','stage_change','upload','email','sms','system'));

alter table job_files drop constraint job_files_job_id_fkey;
alter table job_files add constraint job_files_job_fkey
  foreign key (job_id, company_id) references jobs (id, company_id) on delete cascade;
alter table job_files alter column uploaded_by set default auth.uid();
alter table job_files add constraint job_files_kind_check check (kind in ('photo','document'));
-- Storage path must live under {company_id}/{job_id}/
alter table job_files add constraint job_files_path_check
  check (storage_path like company_id::text || '/' || job_id::text || '/%');

-- New jobs default to the company's 'lead' stage.
create or replace function public.jobs_default_stage() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.stage_id is null then
    select id into new.stage_id from public.job_stages
    where company_id = new.company_id and system_key = 'lead';
  end if;
  return new;
end $$;
create trigger jobs_default_stage before insert on jobs
  for each row execute function public.jobs_default_stage();

-- ============================================================
-- Indexes for FKs and common filters
-- ============================================================
create index on jobs (company_id, stage_id);
create index on jobs (contact_id);
create index on jobs (property_id);
create index on jobs (owner_user_id);
create index on properties (contact_id);
create index on job_assignments (user_id);
create index on job_assignments (company_id, user_id);

-- ============================================================
-- Guards (triggers) for rules RLS can't express per-column
-- ============================================================

-- Crew may only change a job's stage. Staff may change anything except company_id.
create or replace function public.jobs_update_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.company_id <> old.company_id then
    raise exception 'company_id cannot be changed';
  end if;
  if (select auth.uid()) is not null and not public.is_staff(old.company_id) then
    if (to_jsonb(new) - 'stage_id' - 'updated_at') <> (to_jsonb(old) - 'stage_id' - 'updated_at') then
      raise exception 'Crew can only change the job stage';
    end if;
  end if;
  return new;
end $$;
create trigger jobs_update_guard before update on jobs
  for each row execute function public.jobs_update_guard();

-- Log stage changes to the activity timeline.
create or replace function public.jobs_log_stage_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.job_activity (company_id, job_id, user_id, kind, body, data)
  values (
    new.company_id, new.id, (select auth.uid()), 'stage_change',
    (select name from public.job_stages where id = new.stage_id),
    jsonb_build_object('from_stage_id', old.stage_id, 'to_stage_id', new.stage_id)
  );
  return new;
end $$;
create trigger jobs_log_stage_change after update of stage_id on jobs
  for each row when (old.stage_id is distinct from new.stage_id)
  execute function public.jobs_log_stage_change();

-- Memberships: only owners can grant/revoke 'owner'; a company always keeps an owner;
-- non-admins may edit only their own name/phone.
create or replace function public.memberships_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_company uuid := coalesce(new.company_id, old.company_id);
begin
  -- Cascade from deleting the whole company: nothing to protect.
  if tg_op = 'DELETE' and not exists (select 1 from public.companies where id = old.company_id) then
    return old;
  end if;

  if tg_op = 'UPDATE' and (new.company_id <> old.company_id or new.user_id <> old.user_id) then
    raise exception 'company_id and user_id cannot be changed';
  end if;

  -- v_uid is null for trusted server-side (service role) calls.
  -- The first membership of a brand-new company (created by create_company) is always allowed.
  if v_uid is not null
     and not (tg_op = 'INSERT' and not exists (
       select 1 from public.memberships where company_id = new.company_id)) then
    if tg_op = 'UPDATE' and new.role is distinct from old.role and not public.is_admin(v_company) then
      raise exception 'Only owners and admins can change roles';
    end if;
    if (   (tg_op = 'INSERT' and new.role = 'owner')
        or (tg_op = 'DELETE' and old.role = 'owner')
        or (tg_op = 'UPDATE' and new.role is distinct from old.role and 'owner' in (old.role, new.role)))
       and not public.has_role(v_company, array['owner']::public.user_role[]) then
      raise exception 'Only owners can grant or remove the owner role';
    end if;
  end if;

  if tg_op in ('UPDATE','DELETE') and old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner')
     and not exists (
       select 1 from public.memberships
       where company_id = old.company_id and role = 'owner' and id <> old.id
     ) then
    raise exception 'A company must keep at least one owner';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger memberships_guard before insert or update or delete on memberships
  for each row execute function public.memberships_guard();

-- ============================================================
-- Row Level Security policies (replace the generic ones from 0001)
-- ============================================================

alter table job_stages enable row level security;

drop policy "members read own company" on companies;
drop policy "members read memberships" on memberships;
drop policy "tenant isolation" on contacts;
drop policy "tenant isolation" on properties;
drop policy "tenant isolation" on jobs;
drop policy "tenant isolation" on job_assignments;
drop policy "tenant isolation" on job_activity;
drop policy "tenant isolation" on job_files;

-- companies: members read; owner/admin update. Create via create_company(); no client deletes.
create policy companies_select on companies for select to authenticated
  using (id in (select public.my_company_ids()));
create policy companies_update on companies for update to authenticated
  using (public.is_admin(id)) with check (public.is_admin(id));

-- memberships: members see their company's team; owner/admin manage; anyone edits own profile.
create policy memberships_select on memberships for select to authenticated
  using (company_id in (select public.my_company_ids()));
create policy memberships_insert on memberships for insert to authenticated
  with check (public.is_admin(company_id));
create policy memberships_update on memberships for update to authenticated
  using (public.is_admin(company_id) or user_id = (select auth.uid()))
  with check (public.is_admin(company_id) or user_id = (select auth.uid()));
create policy memberships_delete on memberships for delete to authenticated
  using (public.is_admin(company_id));

-- job_stages: all members read (crew picks a stage); owner/admin manage.
create policy job_stages_select on job_stages for select to authenticated
  using (company_id in (select public.my_company_ids()));
create policy job_stages_insert on job_stages for insert to authenticated
  with check (public.is_admin(company_id));
create policy job_stages_update on job_stages for update to authenticated
  using (public.is_admin(company_id)) with check (public.is_admin(company_id));
create policy job_stages_delete on job_stages for delete to authenticated
  using (public.is_admin(company_id));

-- contacts / properties: staff full access; crew read-only for their assigned jobs.
create policy contacts_select on contacts for select to authenticated
  using (public.is_staff(company_id) or id in (select public.my_assigned_contact_ids()));
create policy contacts_insert on contacts for insert to authenticated
  with check (public.is_staff(company_id));
create policy contacts_update on contacts for update to authenticated
  using (public.is_staff(company_id)) with check (public.is_staff(company_id));
create policy contacts_delete on contacts for delete to authenticated
  using (public.is_staff(company_id));

create policy properties_select on properties for select to authenticated
  using (public.is_staff(company_id) or id in (select public.my_assigned_property_ids()));
create policy properties_insert on properties for insert to authenticated
  with check (public.is_staff(company_id));
create policy properties_update on properties for update to authenticated
  using (public.is_staff(company_id)) with check (public.is_staff(company_id));
create policy properties_delete on properties for delete to authenticated
  using (public.is_staff(company_id));

-- jobs: staff full access; crew read + update (stage only, enforced by jobs_update_guard) on assigned jobs.
create policy jobs_select on jobs for select to authenticated
  using (public.is_staff(company_id) or public.is_assigned_to_job(id));
create policy jobs_insert on jobs for insert to authenticated
  with check (public.is_staff(company_id));
create policy jobs_update on jobs for update to authenticated
  using (public.is_staff(company_id) or public.is_assigned_to_job(id))
  with check (public.is_staff(company_id) or public.is_assigned_to_job(id));
create policy jobs_delete on jobs for delete to authenticated
  using (public.is_staff(company_id));

-- job_assignments: staff manage; crew see their own assignments.
create policy job_assignments_select on job_assignments for select to authenticated
  using (public.is_staff(company_id) or user_id = (select auth.uid()));
create policy job_assignments_insert on job_assignments for insert to authenticated
  with check (public.is_staff(company_id));
create policy job_assignments_delete on job_assignments for delete to authenticated
  using (public.is_staff(company_id));

-- job_activity: append-only timeline. Staff or assigned crew read/add; authors are always the caller.
create policy job_activity_select on job_activity for select to authenticated
  using (public.is_staff(company_id) or public.is_assigned_to_job(job_id));
create policy job_activity_insert on job_activity for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and kind = 'note'
    and (public.is_staff(company_id) or public.is_assigned_to_job(job_id))
  );
create policy job_activity_delete on job_activity for delete to authenticated
  using (public.is_admin(company_id));

-- job_files: staff or assigned crew read/upload; staff or the uploader delete.
create policy job_files_select on job_files for select to authenticated
  using (public.is_staff(company_id) or public.is_assigned_to_job(job_id));
create policy job_files_insert on job_files for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (public.is_staff(company_id) or public.is_assigned_to_job(job_id))
  );
create policy job_files_update on job_files for update to authenticated
  using (public.is_staff(company_id) or uploaded_by = (select auth.uid()))
  with check (
    public.is_staff(company_id)
    or (uploaded_by = (select auth.uid()) and public.is_assigned_to_job(job_id))
  );
create policy job_files_delete on job_files for delete to authenticated
  using (public.is_staff(company_id) or uploaded_by = (select auth.uid()));
