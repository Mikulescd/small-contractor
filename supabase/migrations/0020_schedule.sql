-- 0020: scheduling. Work visits (a job can have several) and the two inspection dates, with a
-- permission switch for who can change them. Everyone who can see a job sees its schedule.
-- Dates are plain dates: a work day is the same day wherever you look at it from.

-- ============================================================
-- Permission switch: schedule_jobs (not for crew)
-- ============================================================
alter table role_permissions drop constraint role_permissions_permission_check;
alter table role_permissions add constraint role_permissions_permission_check check (
  permission in ('send_password_reset', 'view_training')
  or (permission = 'view_all_jobs' and role in ('sales', 'office'))
  or (permission = 'schedule_jobs' and role in ('admin', 'sales', 'office'))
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
    (new.id, 'crew',   'view_training', true),
    (new.id, 'admin',  'schedule_jobs', true),
    (new.id, 'sales',  'schedule_jobs', false),
    (new.id, 'office', 'schedule_jobs', true)
  on conflict do nothing;
  return new;
end $$;

insert into role_permissions (company_id, role, permission, allowed)
select c.id, v.role::user_role, 'schedule_jobs', v.allowed
from companies c cross join (values ('admin', true), ('sales', false), ('office', true)) as v(role, allowed)
on conflict do nothing;

create function public.can_schedule_jobs(p_company_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select public.is_staff(p_company_id) and public.has_permission(p_company_id, 'schedule_jobs')
$$;

-- ============================================================
-- Tables
-- ============================================================
create table job_visits (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  job_id uuid not null,
  crew_id uuid,
  start_date date not null,
  end_date date not null, -- expected
  arrival_time time,
  notes text check (length(notes) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint job_visits_dates check (end_date >= start_date and end_date - start_date < 60),
  foreign key (job_id, company_id) references jobs (id, company_id) on delete cascade,
  -- A visit's crew is always one of the job's crews (added by the trigger below), so its members
  -- can see the job. Taking the crew off the job leaves the visit without a crew.
  foreign key (job_id, crew_id) references job_crews (job_id, crew_id) on delete set null (crew_id)
);
create index on job_visits (company_id, start_date);
create index on job_visits (job_id, crew_id);
create index on job_visits (crew_id, start_date);
create trigger job_visits_updated_at before update on job_visits
  for each row execute function public.set_updated_at();

create table job_inspections (
  job_id uuid primary key,
  company_id uuid not null references companies(id) on delete cascade,
  customer_date date, -- optional check by the customer on their own
  final_date date,    -- with the customer
  final_time time,
  inspector_user_id uuid, -- null = the job's sales rep
  updated_at timestamptz not null default now(),
  constraint job_inspections_time check (final_time is null or final_date is not null),
  foreign key (job_id, company_id) references jobs (id, company_id) on delete cascade,
  foreign key (company_id, inspector_user_id) references memberships (company_id, user_id)
    on delete set null (inspector_user_id)
);
create index on job_inspections (company_id, final_date);
create index on job_inspections (company_id, customer_date);
create index on job_inspections (company_id, inspector_user_id);
create trigger job_inspections_updated_at before update on job_inspections
  for each row execute function public.set_updated_at();

alter table job_visits enable row level security;
alter table job_inspections enable row level security;

create policy job_visits_select on job_visits for select to authenticated
  using (public.can_access_job(job_id));
create policy job_visits_insert on job_visits for insert to authenticated
  with check (public.can_schedule_jobs(company_id) and public.can_access_job(job_id));
create policy job_visits_update on job_visits for update to authenticated
  using (public.can_schedule_jobs(company_id) and public.can_access_job(job_id))
  with check (public.can_schedule_jobs(company_id) and public.can_access_job(job_id));
create policy job_visits_delete on job_visits for delete to authenticated
  using (public.can_schedule_jobs(company_id) and public.can_access_job(job_id));

create policy job_inspections_select on job_inspections for select to authenticated
  using (public.can_access_job(job_id));
create policy job_inspections_insert on job_inspections for insert to authenticated
  with check (public.can_schedule_jobs(company_id) and public.can_access_job(job_id));
create policy job_inspections_update on job_inspections for update to authenticated
  using (public.can_schedule_jobs(company_id) and public.can_access_job(job_id))
  with check (public.can_schedule_jobs(company_id) and public.can_access_job(job_id));
create policy job_inspections_delete on job_inspections for delete to authenticated
  using (public.can_schedule_jobs(company_id) and public.can_access_job(job_id));

-- Explicit grants (see 0007).
revoke all on job_visits, job_inspections from anon, authenticated;
grant select, insert, update, delete on job_visits, job_inspections to authenticated;
grant all on job_visits, job_inspections to service_role;

-- ============================================================
-- Side effects (run with the caller's own access)
-- ============================================================

-- Scheduling a crew puts it on the job. Retired crews are refused by job_crews_insert.
create function public.job_visits_add_crew() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.crew_id is not null and not exists (
    select 1 from public.job_crews where job_id = new.job_id and crew_id = new.crew_id
  ) then
    insert into public.job_crews (job_id, crew_id, company_id) values (new.job_id, new.crew_id, new.company_id);
  end if;
  return new;
end $$;
create trigger job_visits_add_crew before insert or update of crew_id on job_visits
  for each row execute function public.job_visits_add_crew();

-- Someone picked for the final inspection is assigned to the job, so they can open it.
create function public.job_inspections_assign_inspector() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.inspector_user_id is not null then
    insert into public.job_assignments (job_id, user_id, company_id)
    values (new.job_id, new.inspector_user_id, new.company_id) on conflict do nothing;
  end if;
  return new;
end $$;
create trigger job_inspections_assign_inspector before insert or update of inspector_user_id on job_inspections
  for each row execute function public.job_inspections_assign_inspector();

-- The first work date moves a Signed job to Scheduled. Other stages are left alone.
create function public.job_visits_move_signed_job() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.jobs j set stage_id = scheduled.id
  from public.job_stages signed, public.job_stages scheduled
  where j.id = new.job_id
    and signed.id = j.stage_id and signed.system_key = 'signed'
    and scheduled.company_id = j.company_id and scheduled.system_key = 'scheduled' and not scheduled.is_archived;
  return null;
end $$;
create trigger job_visits_move_signed_job after insert on job_visits
  for each row execute function public.job_visits_move_signed_job();

-- ============================================================
-- Timeline (SECURITY DEFINER: people can only write notes there themselves)
-- ============================================================
create function public.describe_work(p_start date, p_end date, p_arrival time, p_crew_id uuid) returns text
language sql stable set search_path = '' as $$
  select to_char(p_start, 'FMDy, FMMon FMDD')
    || case when p_end > p_start then ' – ' || to_char(p_end, 'FMDy, FMMon FMDD') else '' end
    || coalesce(', arriving ' || to_char(p_arrival, 'FMHH12:MI AM'), '')
    || coalesce(', ' || (select name from public.crews where id = p_crew_id), '')
$$;

create function public.log_schedule_change(p_company_id uuid, p_job_id uuid, p_body text) returns void
language plpgsql set search_path = '' as $$
begin
  -- Nothing to log when the whole job is being deleted.
  if exists (select 1 from public.jobs where id = p_job_id) then
    insert into public.job_activity (company_id, job_id, user_id, kind, body, data, created_at)
    values (p_company_id, p_job_id, (select auth.uid()), 'system', p_body, '{"event":"schedule"}', clock_timestamp());
  end if;
end $$;

create function public.job_visits_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
  v_new text;
begin
  if tg_op <> 'INSERT' then
    v_old := public.describe_work(old.start_date, old.end_date, old.arrival_time, old.crew_id);
  end if;
  if tg_op = 'DELETE' then
    perform public.log_schedule_change(old.company_id, old.job_id, 'Removed work: ' || v_old);
    return null;
  end if;
  v_new := public.describe_work(new.start_date, new.end_date, new.arrival_time, new.crew_id);
  if tg_op = 'INSERT' then
    perform public.log_schedule_change(new.company_id, new.job_id, 'Scheduled work: ' || v_new);
  elsif v_old <> v_new then
    perform public.log_schedule_change(new.company_id, new.job_id, 'Changed work: ' || v_old || ' → ' || v_new);
  end if;
  return null;
end $$;
create trigger job_visits_log after insert or update or delete on job_visits
  for each row execute function public.job_visits_log();

create function public.job_inspections_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old public.job_inspections;
  v_a text;
  v_b text;
begin
  if tg_op = 'UPDATE' then v_old := old; end if;

  v_a := to_char(v_old.customer_date, 'FMDy, FMMon FMDD');
  v_b := to_char(new.customer_date, 'FMDy, FMMon FMDD');
  if v_a is distinct from v_b then
    perform public.log_schedule_change(new.company_id, new.job_id,
      'Customer self-inspection: ' || coalesce(v_a || ' → ', '') || coalesce(v_b, 'removed'));
  end if;

  v_a := to_char(v_old.final_date, 'FMDy, FMMon FMDD') || coalesce(', ' || to_char(v_old.final_time, 'FMHH12:MI AM'), '')
    || coalesce(' with ' || (select full_name from public.memberships where company_id = v_old.company_id and user_id = v_old.inspector_user_id), '');
  v_b := to_char(new.final_date, 'FMDy, FMMon FMDD') || coalesce(', ' || to_char(new.final_time, 'FMHH12:MI AM'), '')
    || coalesce(' with ' || (select full_name from public.memberships where company_id = new.company_id and user_id = new.inspector_user_id), '');
  if v_a is distinct from v_b then
    perform public.log_schedule_change(new.company_id, new.job_id,
      'Final inspection: ' || coalesce(v_a || ' → ', '') || coalesce(v_b, 'removed'));
  end if;
  return null;
end $$;
create trigger job_inspections_log after insert or update on job_inspections
  for each row execute function public.job_inspections_log();

-- ============================================================
-- Double bookings. SECURITY DEFINER so a scheduler limited to their own jobs is still warned
-- when a crew is busy on a job they can't see; its title is left out.
-- ============================================================
create function public.crew_bookings(p_crew_id uuid, p_start date, p_end date, p_except_visit_id uuid default null)
returns table (start_date date, end_date date, job_title text)
language sql stable security definer set search_path = '' as $$
  select v.start_date, v.end_date, case when public.can_access_job(v.job_id) then j.title end
  from public.job_visits v
  join public.jobs j on j.id = v.job_id
  join public.job_stages s on s.id = j.stage_id
  where v.crew_id = p_crew_id and public.can_schedule_jobs(v.company_id)
    and v.start_date <= p_end and v.end_date >= p_start
    and v.id is distinct from p_except_visit_id
    and s.system_key is distinct from 'lost'
  order by v.start_date, v.id
$$;

revoke execute on function public.can_schedule_jobs(uuid), public.crew_bookings(uuid, date, date, uuid) from public, anon;
grant execute on function public.can_schedule_jobs(uuid), public.crew_bookings(uuid, date, date, uuid) to authenticated, service_role;
revoke execute on function public.job_visits_add_crew(), public.job_inspections_assign_inspector(),
  public.job_visits_move_signed_job(), public.job_visits_log(), public.job_inspections_log(),
  public.describe_work(date, date, time, uuid), public.log_schedule_change(uuid, uuid, text)
  from public, anon, authenticated;
