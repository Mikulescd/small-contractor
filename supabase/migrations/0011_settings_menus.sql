-- 0011: more permission switches, "own jobs only" roles, training link, third-party credentials.

-- ============================================================
-- Permission switches
-- ============================================================
--   view_all_jobs  sales/office only. Off = they see only their own jobs (assigned to them, or
--                  they're the sales rep) and the contacts that go with them. Owners/admins always
--                  see everything; crew are always limited to assigned jobs.
--   view_training  everyone but owners (who always can).
alter table role_permissions drop constraint role_permissions_permission_check;
alter table role_permissions add constraint role_permissions_permission_check check (
  permission in ('send_password_reset', 'view_training')
  or (permission = 'view_all_jobs' and role in ('sales', 'office'))
);

create or replace function public.seed_role_permissions() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.role_permissions (company_id, role, permission, allowed) values
    (new.id, 'admin',  'send_password_reset', true),
    (new.id, 'sales',  'send_password_reset', false),
    (new.id, 'office', 'send_password_reset', false),
    (new.id, 'crew',   'send_password_reset', false),
    (new.id, 'sales',  'view_all_jobs', true),
    (new.id, 'office', 'view_all_jobs', true),
    (new.id, 'admin',  'view_training', true),
    (new.id, 'sales',  'view_training', true),
    (new.id, 'office', 'view_training', true),
    (new.id, 'crew',   'view_training', true)
  on conflict do nothing;
  return new;
end $$;

insert into role_permissions (company_id, role, permission, allowed)
select c.id, v.role::user_role, v.permission, true
from companies c cross join (values
  ('sales', 'view_all_jobs'), ('office', 'view_all_jobs'),
  ('admin', 'view_training'), ('sales', 'view_training'), ('office', 'view_training'), ('crew', 'view_training')
) as v(role, permission)
on conflict do nothing;

-- ============================================================
-- Access helpers (SECURITY DEFINER: policies can't read these tables through their own RLS)
-- ============================================================

-- Does my role in this company have this switch on? Owners always do. No row = no.
create function public.has_permission(p_company_id uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.company_id = p_company_id and m.user_id = (select auth.uid())
      and (m.role = 'owner' or exists (
        select 1 from public.role_permissions rp
        where rp.company_id = m.company_id and rp.role = m.role
          and rp.permission = p_permission and rp.allowed))
  )
$$;

create function public.can_see_all_jobs(p_company_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin(p_company_id) or public.has_permission(p_company_id, 'view_all_jobs')
$$;

-- For tables that hang off a job. (The jobs table's own policies use its columns directly:
-- a function can't see a row that the same statement is inserting.)
create function public.can_access_job(p_job_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.jobs j
    where j.id = p_job_id
      and (public.can_see_all_jobs(j.company_id)
        or public.is_assigned_to_job(j.id)
        or (j.owner_user_id = (select auth.uid()) and public.is_staff(j.company_id)))
  )
$$;

-- Contacts on my jobs. Now includes jobs where I'm the sales rep (staff only).
create or replace function public.my_assigned_contact_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select j.contact_id from public.jobs j
  join public.job_assignments a on a.job_id = j.id
  where a.user_id = (select auth.uid())
  union
  select j.contact_id from public.jobs j
  where j.owner_user_id = (select auth.uid()) and public.is_staff(j.company_id)
$$;

-- Staff access to one contact: all of them, or ones they added or that are on their jobs.
create function public.can_access_contact(p_contact_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.contacts c
    where c.id = p_contact_id and public.is_staff(c.company_id)
      and (public.can_see_all_jobs(c.company_id)
        or c.created_by = (select auth.uid())
        or c.id in (select public.my_assigned_contact_ids()))
  )
$$;

revoke execute on function public.has_permission(uuid, text), public.can_see_all_jobs(uuid),
  public.can_access_job(uuid), public.can_access_contact(uuid) from public, anon;
grant execute on function public.has_permission(uuid, text), public.can_see_all_jobs(uuid),
  public.can_access_job(uuid), public.can_access_contact(uuid) to authenticated, service_role;

-- ============================================================
-- Policies: "any staff" becomes "staff who can see this job/contact"
-- ============================================================
drop policy jobs_select on jobs;
drop policy jobs_insert on jobs;
drop policy jobs_update on jobs;
drop policy jobs_delete on jobs;
create policy jobs_select on jobs for select to authenticated using (
  public.can_see_all_jobs(company_id) or public.is_assigned_to_job(id)
  or (owner_user_id = (select auth.uid()) and public.is_staff(company_id)));
-- The contact check stops a limited role reaching a hidden contact by putting it on a job.
create policy jobs_insert on jobs for insert to authenticated
  with check (public.is_staff(company_id) and public.can_access_contact(contact_id));
create policy jobs_update on jobs for update to authenticated
  using (
    public.can_see_all_jobs(company_id) or public.is_assigned_to_job(id)
    or (owner_user_id = (select auth.uid()) and public.is_staff(company_id)))
  with check (
    (public.is_staff(company_id) and public.can_access_contact(contact_id))
    or (not public.is_staff(company_id) and public.is_assigned_to_job(id)));
create policy jobs_delete on jobs for delete to authenticated using (
  public.is_staff(company_id) and (
    public.can_see_all_jobs(company_id) or public.is_assigned_to_job(id) or owner_user_id = (select auth.uid())));

drop policy contacts_select on contacts;
drop policy contacts_update on contacts;
drop policy contacts_delete on contacts;
create policy contacts_select on contacts for select to authenticated using (
  public.can_see_all_jobs(company_id)
  or (created_by = (select auth.uid()) and public.is_staff(company_id))
  or id in (select public.my_assigned_contact_ids()));
create policy contacts_update on contacts for update to authenticated
  using (public.can_access_contact(id)) with check (public.is_staff(company_id));
create policy contacts_delete on contacts for delete to authenticated
  using (public.can_access_contact(id));

drop policy properties_select on properties;
drop policy properties_insert on properties;
drop policy properties_update on properties;
drop policy properties_delete on properties;
create policy properties_select on properties for select to authenticated using (
  public.can_access_contact(contact_id) or id in (select public.my_assigned_property_ids()));
create policy properties_insert on properties for insert to authenticated
  with check (public.is_staff(company_id) and public.can_access_contact(contact_id));
create policy properties_update on properties for update to authenticated
  using (public.can_access_contact(contact_id))
  with check (public.is_staff(company_id) and public.can_access_contact(contact_id));
create policy properties_delete on properties for delete to authenticated
  using (public.can_access_contact(contact_id));

drop policy job_assignments_select on job_assignments;
drop policy job_assignments_insert on job_assignments;
drop policy job_assignments_delete on job_assignments;
create policy job_assignments_select on job_assignments for select to authenticated
  using ((public.is_staff(company_id) and public.can_access_job(job_id)) or user_id = (select auth.uid()));
-- Without the job check, a limited role could assign itself to any job.
create policy job_assignments_insert on job_assignments for insert to authenticated
  with check (public.is_staff(company_id) and public.can_access_job(job_id));
create policy job_assignments_delete on job_assignments for delete to authenticated
  using (public.is_staff(company_id) and public.can_access_job(job_id));

drop policy job_activity_select on job_activity;
drop policy job_activity_insert on job_activity;
create policy job_activity_select on job_activity for select to authenticated
  using (public.can_access_job(job_id));
create policy job_activity_insert on job_activity for insert to authenticated
  with check (
    user_id = (select auth.uid()) and kind in ('note', 'upload') and public.can_access_job(job_id));

drop policy job_files_select on job_files;
drop policy job_files_insert on job_files;
drop policy job_files_update on job_files;
drop policy job_files_delete on job_files;
create policy job_files_select on job_files for select to authenticated
  using (public.can_access_job(job_id));
create policy job_files_insert on job_files for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and public.can_access_job(job_id));
create policy job_files_update on job_files for update to authenticated
  using (public.can_access_job(job_id) and (public.is_staff(company_id) or uploaded_by = (select auth.uid())))
  with check (public.can_access_job(job_id) and (public.is_staff(company_id) or uploaded_by = (select auth.uid())));
create policy job_files_delete on job_files for delete to authenticated
  using (public.can_access_job(job_id) and (public.is_staff(company_id) or uploaded_by = (select auth.uid())));

-- Stored photos/documents follow the same rule (same as 0006 otherwise).
create or replace function public.job_file_object_access(p_name text, p_owner_id text default null, p_for_delete boolean default false)
returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  parts text[] := string_to_array(p_name, '/');
  v_company uuid;
  v_job uuid;
begin
  if p_name is null or coalesce(array_length(parts, 1), 0) < 3
     or parts[1] !~ uuid_re or parts[2] !~ uuid_re
     or '' = any (parts) or '.' = any (parts) or '..' = any (parts) then
    return false;
  end if;
  v_company := parts[1]::uuid;
  v_job := parts[2]::uuid;
  if not exists (select 1 from public.jobs where id = v_job and company_id = v_company) then
    return false;
  end if;
  if not public.can_access_job(v_job) then
    return false;
  end if;
  return not p_for_delete
    or public.is_staff(v_company)
    or p_owner_id = (select auth.uid())::text;
end $$;

-- A limited role that creates a job is assigned to it, so it doesn't vanish from their list.
create function public.jobs_assign_creator() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is not null and public.is_staff(new.company_id) and not public.can_see_all_jobs(new.company_id) then
    insert into public.job_assignments (job_id, user_id, company_id)
    values (new.id, v_uid, new.company_id) on conflict do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.jobs_assign_creator() from public, anon, authenticated;
create trigger jobs_assign_creator after insert on jobs
  for each row execute function public.jobs_assign_creator();

-- ============================================================
-- Company settings: training link
-- ============================================================
create table company_settings (
  company_id uuid primary key references companies(id) on delete cascade,
  training_url text check (training_url ~* '^https?://[^\s]+$' and length(training_url) <= 2000),
  updated_at timestamptz not null default now()
);
create trigger company_settings_updated_at before update on company_settings
  for each row execute function public.set_updated_at();
alter table company_settings enable row level security;
-- Only a training link lives here so far. A setting with a different audience needs its own table.
create policy company_settings_select on company_settings for select to authenticated
  using (public.is_admin(company_id) or public.has_permission(company_id, 'view_training'));
create policy company_settings_insert on company_settings for insert to authenticated
  with check (public.is_admin(company_id));
create policy company_settings_update on company_settings for update to authenticated
  using (public.is_admin(company_id)) with check (public.is_admin(company_id));

-- ============================================================
-- Third-party credentials (owners only; secrets encrypted in Supabase Vault)
-- ============================================================
-- `config` holds the non-secret settings. The secret is write-only: no app role can read it back.
create table integration_credentials (
  company_id uuid not null references companies(id) on delete cascade,
  provider text not null check (provider in ('docusign')),
  config jsonb not null default '{}',
  secret_id uuid not null, -- vault.secrets.id
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (company_id, provider)
);
alter table integration_credentials enable row level security;
create policy integration_credentials_select on integration_credentials for select to authenticated
  using (public.has_role(company_id, array['owner']::public.user_role[]));
create policy integration_credentials_delete on integration_credentials for delete to authenticated
  using (public.has_role(company_id, array['owner']::public.user_role[]));
-- No insert/update policies: saving goes through the function below.

-- p_secret null = keep the saved one.
create function public.save_integration_credentials(
  p_company_id uuid, p_provider text, p_config jsonb, p_secret text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_secret_id uuid;
begin
  if not public.has_role(p_company_id, array['owner']::public.user_role[]) then
    raise exception 'Only owners can manage credentials' using errcode = '42501';
  end if;
  select secret_id into v_secret_id from public.integration_credentials
  where company_id = p_company_id and provider = p_provider for update;

  if v_secret_id is null then
    if coalesce(p_secret, '') = '' then
      raise exception 'A secret is required' using errcode = '22023';
    end if;
    v_secret_id := vault.create_secret(p_secret, p_company_id::text || '/' || p_provider);
  elsif coalesce(p_secret, '') <> '' then
    perform vault.update_secret(v_secret_id, p_secret);
  end if;

  insert into public.integration_credentials (company_id, provider, config, secret_id, updated_by)
  values (p_company_id, p_provider, p_config, v_secret_id, (select auth.uid()))
  on conflict (company_id, provider) do update
    set config = excluded.config, updated_by = excluded.updated_by, updated_at = now();
end $$;
revoke execute on function public.save_integration_credentials(uuid, text, jsonb, text) from public, anon;
grant execute on function public.save_integration_credentials(uuid, text, jsonb, text) to authenticated, service_role;

-- Removing credentials (or the whole company) removes the encrypted secret too.
create function public.integration_credentials_delete_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from vault.secrets where id = old.secret_id;
  return old;
end $$;
revoke execute on function public.integration_credentials_delete_secret() from public, anon, authenticated;
create trigger integration_credentials_delete_secret after delete on integration_credentials
  for each row execute function public.integration_credentials_delete_secret();

-- Explicit grants (see 0007).
revoke all on company_settings, integration_credentials from anon, authenticated;
grant select, insert, update, delete on company_settings, integration_credentials to authenticated;
grant all on company_settings, integration_credentials to service_role;
