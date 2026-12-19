-- 0016: each company chooses when crew reminders go out. Nothing sends yet: crew notices
-- (scheduling step 3) will read these.

-- The company's clock. Null until someone picks one in Settings; nothing is sent until then.
alter table companies add column time_zone text check (time_zone in (
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix',
  'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'America/Puerto_Rico'));

-- One row per reminder, sent before each scheduled day. No rows = no reminders.
create table crew_reminders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  days_before smallint not null check (days_before between 0 and 14), -- 0 = the day itself
  send_time time not null check (extract(minute from send_time) in (0, 30) and extract(second from send_time) = 0),
  created_at timestamptz not null default now(),
  unique (company_id, days_before, send_time)
);
alter table crew_reminders enable row level security;
create policy crew_reminders_select on crew_reminders for select to authenticated
  using (company_id in (select public.my_company_ids()));
create policy crew_reminders_insert on crew_reminders for insert to authenticated
  with check (public.is_admin(company_id));
create policy crew_reminders_delete on crew_reminders for delete to authenticated
  using (public.is_admin(company_id));
-- No update policy: a change is a delete and an insert.

-- Explicit grants (see 0007).
revoke all on crew_reminders from anon, authenticated;
grant select, insert, update, delete on crew_reminders to authenticated;
grant all on crew_reminders to service_role;

-- Starting point: two days before and the night before at 6 PM, and 7 AM that day.
create function public.seed_crew_reminders() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.crew_reminders (company_id, days_before, send_time)
  values (new.id, 2, '18:00'), (new.id, 1, '18:00'), (new.id, 0, '07:00')
  on conflict do nothing;
  return new;
end $$;
revoke execute on function public.seed_crew_reminders() from public, anon, authenticated;
create trigger companies_seed_crew_reminders after insert on companies
  for each row execute function public.seed_crew_reminders();

insert into crew_reminders (company_id, days_before, send_time)
select c.id, v.days, v.at
from companies c cross join (values (2, time '18:00'), (1, time '18:00'), (0, time '07:00')) as v(days, at);
