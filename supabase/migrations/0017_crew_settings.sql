-- 0017: crew settings. New default reminder times, and whether people without a login can lead.

-- New companies start with 8 AM for the two earlier reminders. Existing companies keep their list.
create or replace function public.seed_crew_reminders() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.crew_reminders (company_id, days_before, send_time)
  values (new.id, 2, '08:00'), (new.id, 1, '08:00'), (new.id, 0, '07:00')
  on conflict do nothing;
  return new;
end $$;

-- Off: only people who log in can lead a crew. Owners and admins change it (companies_update).
alter table companies add column worker_leaders_allowed boolean not null default false;

-- The setting starts off, so nobody without a login stays leader.
update crews set leader_worker_id = null where leader_worker_id is not null;

create function public.crews_leader_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.leader_worker_id is not null
     and not (select worker_leaders_allowed from public.companies where id = new.company_id) then
    raise exception 'People without a login can''t lead a crew' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.crews_leader_guard() from public, anon, authenticated;
create trigger crews_leader_guard before insert or update of leader_worker_id on crews
  for each row execute function public.crews_leader_guard();

-- Switching it off takes the lead away from anyone without a login. They stay on the crew.
create function public.companies_clear_worker_leaders() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.crews set leader_worker_id = null
  where company_id = new.id and leader_worker_id is not null;
  return null;
end $$;
revoke execute on function public.companies_clear_worker_leaders() from public, anon, authenticated;
create trigger companies_clear_worker_leaders after update of worker_leaders_allowed on companies
  for each row when (old.worker_leaders_allowed and not new.worker_leaders_allowed)
  execute function public.companies_clear_worker_leaders();
