-- 0014: named crews. Putting a crew on a job gives its current members the same access as
-- being assigned to the job one by one (job_assignments still works alongside).

-- ============================================================
-- Tables
-- ============================================================
create table crews (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 60),
  leader_user_id uuid, -- always one of its members (foreign key below)
  archived_at timestamptz, -- retired: stays on the jobs it has, can't be put on more
  created_at timestamptz not null default now(),
  unique (id, company_id)
);
-- A retired crew's name can be used again.
create unique index crews_active_name on crews (company_id, lower(name)) where archived_at is null;

create table crew_members (
  crew_id uuid not null,
  user_id uuid not null,
  company_id uuid not null references companies(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (crew_id, user_id),
  foreign key (crew_id, company_id) references crews (id, company_id) on delete cascade,
  -- Leaving the company takes someone off its crews.
  foreign key (company_id, user_id) references memberships (company_id, user_id) on delete cascade
);
create index on crew_members (user_id);
create index on crew_members (company_id, user_id);

alter table crews add constraint crews_leader_fkey
  foreign key (id, leader_user_id) references crew_members (crew_id, user_id)
  on delete set null (leader_user_id);

create table job_crews (
  job_id uuid not null,
  crew_id uuid not null,
  company_id uuid not null references companies(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (job_id, crew_id),
  foreign key (job_id, company_id) references jobs (id, company_id) on delete cascade,
  foreign key (crew_id, company_id) references crews (id, company_id) on delete cascade
);
create index on job_crews (crew_id);
create index on job_crews (company_id);

-- ============================================================
-- Access: "assigned to a job" now means directly or through a crew.
-- Every policy on jobs, contacts, notes and files goes through these helpers.
-- ============================================================
create or replace function public.is_assigned_to_job(p_job_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.job_assignments
    where job_id = p_job_id and user_id = (select auth.uid())
  ) or exists (
    select 1 from public.job_crews jc
    join public.crew_members cm on cm.crew_id = jc.crew_id
    where jc.job_id = p_job_id and cm.user_id = (select auth.uid())
  )
$$;

create or replace function public.my_assigned_contact_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select j.contact_id from public.jobs j
  join public.job_assignments a on a.job_id = j.id
  where a.user_id = (select auth.uid())
  union
  select j.contact_id from public.jobs j
  join public.job_crews jc on jc.job_id = j.id
  join public.crew_members cm on cm.crew_id = jc.crew_id
  where cm.user_id = (select auth.uid())
  union
  select j.contact_id from public.jobs j
  where j.owner_user_id = (select auth.uid()) and public.is_staff(j.company_id)
$$;

create or replace function public.my_assigned_property_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select j.property_id from public.jobs j
  join public.job_assignments a on a.job_id = j.id
  where a.user_id = (select auth.uid()) and j.property_id is not null
  union
  select j.property_id from public.jobs j
  join public.job_crews jc on jc.job_id = j.id
  join public.crew_members cm on cm.crew_id = jc.crew_id
  where cm.user_id = (select auth.uid()) and j.property_id is not null
$$;

-- Owners, admins and office. Office limited to their own jobs can't: joining a crew opens all of
-- that crew's jobs, so they could let themselves into jobs they're not meant to see.
create function public.can_manage_crews(p_company_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select public.is_admin(p_company_id)
    or (public.has_role(p_company_id, array['office']::public.user_role[]) and public.can_see_all_jobs(p_company_id))
$$;
revoke execute on function public.can_manage_crews(uuid) from public, anon;
grant execute on function public.can_manage_crews(uuid) to authenticated, service_role;

-- ============================================================
-- Policies
-- ============================================================
alter table crews enable row level security;
alter table crew_members enable row level security;
alter table job_crews enable row level security;

-- The whole team sees who is on which crew. Crews are retired, not deleted (no delete policy).
create policy crews_select on crews for select to authenticated
  using (company_id in (select public.my_company_ids()));
create policy crews_insert on crews for insert to authenticated
  with check (public.can_manage_crews(company_id));
create policy crews_update on crews for update to authenticated
  using (public.can_manage_crews(company_id)) with check (public.can_manage_crews(company_id));

create policy crew_members_select on crew_members for select to authenticated
  using (company_id in (select public.my_company_ids()));
create policy crew_members_insert on crew_members for insert to authenticated
  with check (public.can_manage_crews(company_id));
create policy crew_members_delete on crew_members for delete to authenticated
  using (public.can_manage_crews(company_id));

-- Same rule as job_assignments: staff who can see the job.
create policy job_crews_select on job_crews for select to authenticated
  using (public.can_access_job(job_id));
create policy job_crews_insert on job_crews for insert to authenticated
  with check (
    public.is_staff(company_id) and public.can_access_job(job_id)
    and exists (select 1 from public.crews c where c.id = crew_id and c.archived_at is null));
create policy job_crews_delete on job_crews for delete to authenticated
  using (public.is_staff(company_id) and public.can_access_job(job_id));

-- Explicit grants (see 0007).
revoke all on crews, crew_members, job_crews from anon, authenticated;
grant select, insert, update, delete on crews, crew_members, job_crews to authenticated;
grant all on crews, crew_members, job_crews to service_role;
