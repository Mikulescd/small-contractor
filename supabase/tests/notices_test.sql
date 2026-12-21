-- Notices in the app and crew reminders (0023). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);
delete from notifications; -- (start clean: local browser tests leave notices behind; rolled back)

insert into auth.users (id, email, aud, role)
select ('c1000000-0000-4000-a000-00000000000' || n)::uuid, 'nt-' || n || '@test.local', 'authenticated', 'authenticated'
from generate_series(1, 7) n;
insert into companies (id, name) values
  ('c0000000-0000-4000-a000-00000000000a', 'Notice Co'), ('c0000000-0000-4000-a000-00000000000b', 'Other Co');
insert into memberships (company_id, user_id, role, full_name) values
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000001', 'owner', 'Olive'),
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000002', 'office', 'Otis'),
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000003', 'sales', 'Sal'),
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000004', 'crew', 'Lee'),
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000005', 'crew', 'Cruz'),
  ('c0000000-0000-4000-a000-00000000000b', 'c1000000-0000-4000-a000-000000000006', 'owner', 'Otto'),
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000007', 'crew', 'Max');
insert into contacts (id, company_id, first_name) values ('cc000000-0000-4000-a000-00000000000a', 'c0000000-0000-4000-a000-00000000000a', 'Cust');
insert into jobs (id, company_id, contact_id, title, owner_user_id) values
  ('ce000000-0000-4000-a000-000000000001', 'c0000000-0000-4000-a000-00000000000a', 'cc000000-0000-4000-a000-00000000000a', 'Job 1',
   'c1000000-0000-4000-a000-000000000003'),
  ('ce000000-0000-4000-a000-000000000002', 'c0000000-0000-4000-a000-00000000000a', 'cc000000-0000-4000-a000-00000000000a', 'Job 2',
   'c1000000-0000-4000-a000-000000000001');
insert into crews (id, company_id, name) values
  ('cf000000-0000-4000-a000-000000000001', 'c0000000-0000-4000-a000-00000000000a', 'Crew 1'),
  ('cf000000-0000-4000-a000-000000000002', 'c0000000-0000-4000-a000-00000000000a', 'Crew 2');
insert into crew_members (crew_id, user_id, company_id) values
  ('cf000000-0000-4000-a000-000000000001', 'c1000000-0000-4000-a000-000000000004', 'c0000000-0000-4000-a000-00000000000a'),
  ('cf000000-0000-4000-a000-000000000001', 'c1000000-0000-4000-a000-000000000005', 'c0000000-0000-4000-a000-00000000000a'),
  ('cf000000-0000-4000-a000-000000000002', 'c1000000-0000-4000-a000-000000000007', 'c0000000-0000-4000-a000-00000000000a');
update crews set leader_user_id = 'c1000000-0000-4000-a000-000000000004' where id = 'cf000000-0000-4000-a000-000000000001';

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'c1000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
create function pg_temp.notices(p_kind text default null) returns text[] language sql as $$
  select coalesce(array_agg(m.full_name || ':' || n.kind order by m.full_name, n.kind), '{}')
  from notifications n join memberships m on m.company_id = n.company_id and m.user_id = n.user_id
  where p_kind is null or n.kind = p_kind
$$;

-- ============================================================
-- Scheduled, changed, cancelled
-- ============================================================
set local role authenticated;
select pg_temp.as_user('2');
insert into job_visits (id, company_id, job_id, crew_id, start_date, end_date, arrival_time) values
  ('cb000000-0000-4000-a000-000000000001', 'c0000000-0000-4000-a000-00000000000a', 'ce000000-0000-4000-a000-000000000001',
   'cf000000-0000-4000-a000-000000000001', '2030-03-12', '2030-03-13', '07:30');
reset role;
select is(pg_temp.notices(), array['Cruz:scheduled', 'Lee:scheduled', 'Sal:scheduled'],
  'scheduling tells the crew and the sales rep, not the office person who did it');
select is((select body from notifications where user_id = 'c1000000-0000-4000-a000-000000000005'),
  'Scheduled: Tue, Mar 12 – Wed, Mar 13, arriving 7:30 AM, Crew 1', 'the notice says when, the time and the crew');
select is((select array_agg(distinct title) from notifications), array['Job 1'], 'titled with the job');

set local role authenticated;
select pg_temp.as_user('2');
update job_visits set notes = 'Bring the tarp' where id = 'cb000000-0000-4000-a000-000000000001';
reset role;
select is((select count(*)::int from notifications), 3, 'a notes-only change tells nobody');

set local role authenticated;
select pg_temp.as_user('2');
update job_visits set start_date = '2030-03-14', end_date = '2030-03-14' where id = 'cb000000-0000-4000-a000-000000000001';
reset role;
select is(pg_temp.notices('changed'), array['Cruz:changed', 'Lee:changed', 'Sal:changed'], 'moving the dates tells the same people');
select is((select body from notifications where user_id = 'c1000000-0000-4000-a000-000000000005' and kind = 'changed'),
  'Changed: Tue, Mar 12 – Wed, Mar 13, arriving 7:30 AM, Crew 1 → Thu, Mar 14, arriving 7:30 AM, Crew 1', 'with the old and new dates');

delete from notifications;
set local role authenticated;
select pg_temp.as_user('2');
update job_visits set crew_id = 'cf000000-0000-4000-a000-000000000002' where id = 'cb000000-0000-4000-a000-000000000001';
reset role;
select is(pg_temp.notices(), array['Cruz:cancelled', 'Lee:cancelled', 'Max:scheduled', 'Sal:changed'],
  'a new crew: the old crew hears they are off it, the new crew that they are on');
select is((select body from notifications where user_id = 'c1000000-0000-4000-a000-000000000004'),
  'No longer scheduled for you: Thu, Mar 14, arriving 7:30 AM, Crew 1', 'the old crew''s notice');

create temp table earlier as select id from notifications; -- they point at this visit
set local role authenticated;
select pg_temp.as_user('2');
delete from job_visits where id = 'cb000000-0000-4000-a000-000000000001';
reset role;
select is((select count(*)::int from notifications where id in (select id from earlier) and visit_id is null), 4,
  'removing work dates keeps the earlier notices');
delete from notifications where id in (select id from earlier);
select is(pg_temp.notices(), array['Max:cancelled', 'Sal:cancelled'], 'removing the work tells everyone on it');
select is((select array_agg(distinct body) from notifications), array['Cancelled: Thu, Mar 14, arriving 7:30 AM, Crew 2'], 'as cancelled');

delete from notifications;
set local role authenticated;
select pg_temp.as_user('2');
insert into job_visits (company_id, job_id, crew_id, start_date, end_date) values
  ('c0000000-0000-4000-a000-00000000000a', 'ce000000-0000-4000-a000-000000000001', 'cf000000-0000-4000-a000-000000000001', '2020-03-12', '2020-03-12');
select pg_temp.as_user('1');
insert into job_visits (id, company_id, job_id, start_date, end_date) values
  ('cb000000-0000-4000-a000-000000000002', 'c0000000-0000-4000-a000-00000000000a', 'ce000000-0000-4000-a000-000000000002', '2030-03-12', '2030-03-12');
reset role;
select is((select count(*)::int from notifications), 0, 'past work and your own changes tell nobody');
insert into job_crews (job_id, crew_id, company_id) values
  ('ce000000-0000-4000-a000-000000000002', 'cf000000-0000-4000-a000-000000000001', 'c0000000-0000-4000-a000-00000000000a');
set local role authenticated;
select pg_temp.as_user('2');
update job_visits set arrival_time = '08:00' where id = 'cb000000-0000-4000-a000-000000000002';
reset role;
select is(pg_temp.notices(), array['Cruz:changed', 'Lee:changed', 'Olive:changed'],
  'work with no crew picked tells the crews on the job');

-- ============================================================
-- Reading notices
-- ============================================================
set local role authenticated;
select pg_temp.as_user('5');
select is((select count(*)::int from notifications), 1, 'people see only their own notices');
with x as (update notifications set read_at = now() returning 1) select is(count(*)::int, 1, 'and can mark them read') from x;
select throws_ok($$ update notifications set body = 'changed' $$, 'P0001', null, 'but not change what they say');
select throws_ok($$ update notifications set visit_id = 'cb000000-0000-4000-a000-000000000003' $$, 'P0001', null, 'or what they point at');
with x as (delete from notifications returning 1) select is(count(*)::int, 0, 'or delete them') from x;
select throws_ok($$ insert into notifications (company_id, user_id, job_id, kind, title, body) values
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000004', 'ce000000-0000-4000-a000-000000000001', 'reminder', 'x', 'x') $$,
  '42501', null, 'or write their own');
select pg_temp.as_user('6');
select is((select count(*)::int from notifications), 0, 'another company sees nothing');
reset role;

-- ============================================================
-- Reminders
-- ============================================================
select set_config('request.jwt.claims', '', true);
delete from notifications;
delete from crew_reminders where company_id = 'c0000000-0000-4000-a000-00000000000a';
insert into crew_reminders (company_id, days_before, send_time) values ('c0000000-0000-4000-a000-00000000000a', 1, '18:00');
delete from crew_reminders where company_id = 'c0000000-0000-4000-a000-00000000000b';
insert into job_visits (id, company_id, job_id, crew_id, start_date, end_date, arrival_time) values
  ('cb000000-0000-4000-a000-000000000003', 'c0000000-0000-4000-a000-00000000000a', 'ce000000-0000-4000-a000-000000000001',
   'cf000000-0000-4000-a000-000000000001', '2030-03-12', '2030-03-12', '07:30');
delete from notifications;

select is(public.send_crew_reminders('2030-03-11 18:01 America/Chicago'), 0, 'nothing sends until the company has a time zone');
update companies set time_zone = 'America/Chicago' where id = 'c0000000-0000-4000-a000-00000000000a';
select is(public.send_crew_reminders('2030-03-11 17:59 America/Chicago'), 0, 'nothing before the reminder time');
select is(public.send_crew_reminders('2030-03-11 18:01 America/Chicago'), 7, 'at the reminder time, both visits that day');
select is(pg_temp.notices(), array['Cruz:reminder', 'Cruz:reminder', 'Lee:text_crew', 'Lee:text_crew', 'Olive:text_leaders', 'Olive:text_leaders', 'Sal:reminder'],
  'crew members get reminders; the leader is reminded to text the crew; the owner (nobody chosen) to text the sales rep and leader');
select is((select body from notifications where kind = 'text_crew' and visit_id = 'cb000000-0000-4000-a000-000000000003'),
  'Text your crew: Tue, Mar 12, arriving 7:30 AM, Crew 1. Open the job and tap Text crew.', 'the leader''s reminder');
select is(public.send_crew_reminders('2030-03-11 18:06 America/Chicago'), 0, 'the timer running again sends no second copy');
select is(public.send_crew_reminders('2030-03-12 01:00 America/Chicago'), 0, 'a missed reminder is dropped after 6 hours');

delete from notifications;
update jobs set text_sender_role = 'office' where id = 'ce000000-0000-4000-a000-000000000001';
update crews set leader_user_id = null where id = 'cf000000-0000-4000-a000-000000000001';
update job_visits set start_date = '2030-03-19', end_date = '2030-03-19' where id = 'cb000000-0000-4000-a000-000000000003';
update jobs set stage_id = (select id from job_stages where company_id = 'c0000000-0000-4000-a000-00000000000a' and system_key = 'lost')
where id = 'ce000000-0000-4000-a000-000000000002';
delete from notifications;
select is(public.send_crew_reminders('2030-03-18 18:01 America/Chicago'), 4, 'moving the dates moves the reminders');
select is(pg_temp.notices(), array['Cruz:reminder', 'Lee:reminder', 'Otis:text_leaders', 'Sal:reminder'],
  'the role chosen on the job is reminded to text; without a leader nobody is told to text the crew; lost jobs get none');

select is((select count(*)::int from cron.job where jobname = 'send-crew-reminders' and schedule = '*/5 * * * *'), 1,
  'the timer runs every 5 minutes');
select is((select count(*)::int from information_schema.routine_privileges
           where routine_name = 'send_crew_reminders' and grantee in ('authenticated', 'anon', 'PUBLIC')), 0,
  'people cannot run the reminder timer themselves');

select * from finish();
rollback;
