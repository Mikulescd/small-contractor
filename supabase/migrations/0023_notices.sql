-- 0023: notices in the app. People with a login are told when their work is scheduled, changed
-- or cancelled, and get reminders at the company's Crew settings times (in its time zone).
-- At each reminder time the crew leader is reminded to text the crew, and the job's chosen
-- person (or the owners) to text the sales rep and crew leader. A database timer sends them.

create extension if not exists pg_cron with schema pg_catalog;

create table notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null,
  job_id uuid not null,
  visit_id uuid,
  kind text not null check (kind in ('scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders')),
  title text not null,
  body text not null,
  dedupe_key text, -- reminders: one per person per reminder time, even if the timer runs twice
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (user_id, dedupe_key),
  -- Leaving the company removes their notices.
  foreign key (company_id, user_id) references memberships (company_id, user_id) on delete cascade,
  foreign key (job_id, company_id) references jobs (id, company_id) on delete cascade,
  foreign key (visit_id, job_id, company_id) references job_visits (id, job_id, company_id) on delete set null (visit_id)
);
create index on notifications (user_id, created_at desc);
create index on notifications (user_id) where read_at is null;
create index on notifications (company_id);
create index on notifications (job_id);
create index on notifications (visit_id);

alter table notifications enable row level security;
-- Your own notices only. Not limited to jobs you can open: being taken off a job is news too.
create policy notifications_select on notifications for select to authenticated
  using (user_id = (select auth.uid()) and company_id in (select public.my_company_ids()));
create policy notifications_update on notifications for update to authenticated
  using (user_id = (select auth.uid()) and company_id in (select public.my_company_ids()))
  with check (user_id = (select auth.uid()) and company_id in (select public.my_company_ids()));
-- No insert or delete policy: the app writes notices, people only mark them read.

-- Marking read is the only change allowed (besides removed work dates clearing visit_id).
create function public.notifications_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'read_at' - 'visit_id') <> (to_jsonb(old) - 'read_at' - 'visit_id')
     or (new.visit_id is not null and new.visit_id is distinct from old.visit_id) then
    raise exception 'Only read_at can be changed on a notice';
  end if;
  return new;
end $$;
revoke execute on function public.notifications_guard() from public, anon, authenticated;
create trigger notifications_guard before update on notifications
  for each row execute function public.notifications_guard();

-- Explicit grants (see 0007).
revoke all on notifications from anon, authenticated;
grant select, insert, update, delete on notifications to authenticated;
grant all on notifications to service_role;

-- ============================================================
-- Who hears about a work visit: crew members with a login (the visit's crew, or every crew on
-- the job when none is picked) and the job's sales rep.
-- ============================================================
create function public.visit_recipients(p_job_id uuid, p_crew_id uuid) returns setof uuid
language sql stable set search_path = '' as $$
  select cm.user_id from public.crew_members cm
  where cm.crew_id = p_crew_id
     or (p_crew_id is null and cm.crew_id in (select jc.crew_id from public.job_crews jc where jc.job_id = p_job_id))
  union
  select j.owner_user_id from public.jobs j
  join public.memberships m on m.company_id = j.company_id and m.user_id = j.owner_user_id
  where j.id = p_job_id
$$;

-- Leaders (with a login) of the visit's crew, or of every crew on the job when none is picked.
create function public.visit_leaders(p_job_id uuid, p_crew_id uuid)
returns table (user_id uuid, crew_id uuid, has_crew boolean)
language sql stable set search_path = '' as $$
  select c.leader_user_id, c.id,
    exists (select 1 from public.crew_members cm where cm.crew_id = c.id and cm.user_id <> c.leader_user_id)
    or exists (select 1 from public.crew_worker_members w where w.crew_id = c.id)
  from public.crews c
  where c.leader_user_id is not null
    and (c.id = p_crew_id
      or (p_crew_id is null and c.id in (select jc.crew_id from public.job_crews jc where jc.job_id = p_job_id)))
$$;

-- Who is reminded to text the sales rep and crew leader: the job's chosen teammate (owner, admin
-- or office), or everyone in the chosen role who can open the job. Nobody = the owners.
create function public.job_text_senders(p_job_id uuid) returns setof uuid
language plpgsql stable set search_path = '' as $$
declare
  v_job record;
begin
  select id, company_id, owner_user_id, text_sender_user_id, text_sender_role into v_job
  from public.jobs where id = p_job_id;
  if not found then return; end if;

  return query
    select m.user_id from public.memberships m
    where m.company_id = v_job.company_id
      and ((m.user_id = v_job.text_sender_user_id and m.role in ('owner', 'admin', 'office'))
        or (m.role = v_job.text_sender_role and (
          m.role = 'admin'
          or exists (select 1 from public.role_permissions p
                     where p.company_id = m.company_id and p.role = 'office' and p.permission = 'view_all_jobs' and p.allowed)
          or exists (select 1 from public.job_assignments a where a.job_id = v_job.id and a.user_id = m.user_id)
          or m.user_id = v_job.owner_user_id)));
  if not found then
    return query select m.user_id from public.memberships m where m.company_id = v_job.company_id and m.role = 'owner';
  end if;
end $$;

revoke execute on function public.visit_recipients(uuid, uuid), public.visit_leaders(uuid, uuid),
  public.job_text_senders(uuid) from public, anon, authenticated;

-- ============================================================
-- Scheduled, changed, cancelled. SECURITY DEFINER: people can't write notices themselves.
-- Past work and notes-only edits tell nobody; the person making the change isn't told.
-- ============================================================
create function public.job_visits_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_job_id uuid;
  v_company_id uuid;
  v_title text;
  v_today date;
  v_old text;
  v_new text;
  v_old_live boolean := false;
  v_new_live boolean := false;
begin
  if tg_op = 'DELETE' then
    v_job_id := old.job_id; v_company_id := old.company_id;
  else
    v_job_id := new.job_id; v_company_id := new.company_id;
  end if;
  if tg_op = 'UPDATE' and (old.start_date, old.end_date, old.arrival_time, old.crew_id)
                          is not distinct from (new.start_date, new.end_date, new.arrival_time, new.crew_id) then
    return null;
  end if;

  select j.title, (now() at time zone coalesce(c.time_zone, 'UTC'))::date into v_title, v_today
  from public.jobs j join public.companies c on c.id = j.company_id
  where j.id = v_job_id;
  if not found then return null; end if; -- the whole job is being deleted

  if tg_op <> 'INSERT' then
    v_old := public.describe_work(old.start_date, old.end_date, old.arrival_time, old.crew_id);
    v_old_live := old.end_date >= v_today;
  end if;
  if tg_op <> 'DELETE' then
    v_new := public.describe_work(new.start_date, new.end_date, new.arrival_time, new.crew_id);
    v_new_live := new.end_date >= v_today;
  end if;

  with people as (
    select r.user_id, bool_or(r.side = 'old') as was_on, bool_or(r.side = 'new') as is_on
    from (
      select 'old' as side, u as user_id from public.visit_recipients(v_job_id, case when tg_op <> 'INSERT' then old.crew_id end) u
      where v_old_live
      union all
      select 'new', u from public.visit_recipients(v_job_id, case when tg_op <> 'DELETE' then new.crew_id end) u
      where v_new_live
    ) r
    group by r.user_id
  )
  insert into public.notifications (company_id, user_id, job_id, visit_id, kind, title, body)
  select v_company_id, p.user_id, v_job_id, case when tg_op <> 'DELETE' then new.id end,
    case when p.was_on and p.is_on then 'changed' when p.is_on then 'scheduled' else 'cancelled' end,
    v_title,
    case
      when p.was_on and p.is_on then 'Changed: ' || v_old || ' → ' || v_new
      when p.is_on then 'Scheduled: ' || v_new
      when tg_op = 'DELETE' then 'Cancelled: ' || v_old
      else 'No longer scheduled for you: ' || v_old
    end
  from people p
  where p.user_id is distinct from (select auth.uid());
  return null;
end $$;
revoke execute on function public.job_visits_notify() from public, anon, authenticated;
create trigger job_visits_notify after insert or update or delete on job_visits
  for each row execute function public.job_visits_notify();

-- ============================================================
-- Reminders. The timer runs every 5 minutes as the database owner (no SECURITY DEFINER needed).
-- A reminder is due at its Crew settings time before the visit's first day, in the company's time
-- zone. It's skipped when: no time zone is set, the job is lost or finished, the time passed more
-- than 6 hours ago, or the visit was scheduled or moved after that time (they got that notice).
-- Moving the dates gives new reminder times. dedupe_key stops a second copy.
-- ============================================================
create function public.send_crew_reminders(p_now timestamptz default now()) returns integer
language plpgsql set search_path = '' as $$
declare
  v_sent integer;
begin
  with due as (
    select v.id as visit_id, v.job_id, v.company_id, v.crew_id, j.title,
      public.describe_work(v.start_date, v.end_date, v.arrival_time, v.crew_id) as work,
      v.id::text || ':' || v.start_date || ':' || r.days_before || ':' || r.send_time as reminder_key,
      ((v.start_date - r.days_before) + r.send_time) at time zone c.time_zone as due_at,
      v.updated_at
    from public.job_visits v
    join public.companies c on c.id = v.company_id and c.time_zone is not null
    join public.crew_reminders r on r.company_id = v.company_id
    join public.jobs j on j.id = v.job_id
    join public.job_stages s on s.id = j.stage_id
    where coalesce(s.system_key, '') not in ('lost', 'complete', 'invoiced', 'paid')
      and v.start_date between (p_now at time zone 'UTC')::date - 1 and (p_now at time zone 'UTC')::date + 16
  ),
  ready as (
    select * from due
    where due_at <= p_now and due_at > p_now - interval '6 hours' and due_at > updated_at
  ),
  leaders as (
    select distinct on (d.reminder_key, l.user_id) d.*, l.user_id
    from ready d cross join lateral public.visit_leaders(d.job_id, d.crew_id) l
    where l.has_crew
  ),
  senders as (
    select d.*, s.user_id
    from ready d cross join lateral public.job_text_senders(d.job_id) s(user_id)
    -- only when there is a sales rep or crew leader to text
    where exists (select 1 from public.jobs j where j.id = d.job_id and j.owner_user_id is not null)
       or exists (select 1 from public.crews c
                  where (c.leader_user_id is not null or c.leader_worker_id is not null)
                    and (c.id = d.crew_id
                      or (d.crew_id is null and c.id in (select jc.crew_id from public.job_crews jc where jc.job_id = d.job_id))))
  ),
  everyone as (
    select d.*, p.user_id
    from ready d cross join lateral public.visit_recipients(d.job_id, d.crew_id) p(user_id)
    where p.user_id not in (select user_id from leaders l where l.reminder_key = d.reminder_key)
      and p.user_id not in (select user_id from senders s where s.reminder_key = d.reminder_key)
  ),
  rows as (
    select company_id, user_id, job_id, visit_id, 'reminder' as kind, title,
      'Reminder: ' || work as body, reminder_key || ':reminder' as dedupe_key
    from everyone
    union all
    select company_id, user_id, job_id, visit_id, 'text_crew', title,
      'Text your crew: ' || work || '. Open the job and tap Text crew.', reminder_key || ':text_crew'
    from leaders
    union all
    select company_id, user_id, job_id, visit_id, 'text_leaders', title,
      'Text the sales rep and crew leader: ' || work || '. Open the job and tap Text sales rep and crew leader.',
      reminder_key || ':text_leaders'
    from senders
  ),
  sent as (
    insert into public.notifications (company_id, user_id, job_id, visit_id, kind, title, body, dedupe_key)
    select company_id, user_id, job_id, visit_id, kind, title, body, dedupe_key from rows
    on conflict (user_id, dedupe_key) do nothing
    returning 1
  )
  select count(*) into v_sent from sent;

  -- Old notices clear themselves.
  delete from public.notifications where created_at < now() - interval '90 days';
  return v_sent;
end $$;
revoke execute on function public.send_crew_reminders(timestamptz) from public, anon, authenticated;

select cron.schedule('send-crew-reminders', '*/5 * * * *', 'select public.send_crew_reminders()');
