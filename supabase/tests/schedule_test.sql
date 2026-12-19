-- Work visits, inspections and the "schedule jobs" switch (0020). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

insert into auth.users (id, email, aud, role) values
  ('a1000000-0000-4000-a000-000000000001', 'sc-owner@test.local', 'authenticated', 'authenticated'),
  ('a1000000-0000-4000-a000-000000000002', 'sc-office@test.local', 'authenticated', 'authenticated'),
  ('a1000000-0000-4000-a000-000000000003', 'sc-sales@test.local', 'authenticated', 'authenticated'),
  ('a1000000-0000-4000-a000-000000000004', 'sc-crew@test.local', 'authenticated', 'authenticated'),
  ('a1000000-0000-4000-a000-000000000005', 'sc-inspector@test.local', 'authenticated', 'authenticated');
insert into companies (id, name) values ('a0000000-0000-4000-a000-00000000000a', 'Schedule Co');
insert into memberships (company_id, user_id, role, full_name) values
  ('a0000000-0000-4000-a000-00000000000a', 'a1000000-0000-4000-a000-000000000001', 'owner', 'Olive'),
  ('a0000000-0000-4000-a000-00000000000a', 'a1000000-0000-4000-a000-000000000002', 'office', 'Otis'),
  ('a0000000-0000-4000-a000-00000000000a', 'a1000000-0000-4000-a000-000000000003', 'sales', 'Sal'),
  ('a0000000-0000-4000-a000-00000000000a', 'a1000000-0000-4000-a000-000000000004', 'crew', 'Cruz'),
  ('a0000000-0000-4000-a000-00000000000a', 'a1000000-0000-4000-a000-000000000005', 'crew', 'Ines');
insert into contacts (id, company_id, first_name) values ('ac000000-0000-4000-a000-00000000000a', 'a0000000-0000-4000-a000-00000000000a', 'Cust');
insert into jobs (id, company_id, contact_id, title, stage_id)
select v.id::uuid, 'a0000000-0000-4000-a000-00000000000a', 'ac000000-0000-4000-a000-00000000000a', v.title, s.id
from (values ('ae000000-0000-4000-a000-000000000001', 'Signed job', 'signed'),
             ('ae000000-0000-4000-a000-000000000002', 'Lead job', 'lead'),
             ('ae000000-0000-4000-a000-000000000003', 'Lost job', 'lost')) v(id, title, stage)
join job_stages s on s.company_id = 'a0000000-0000-4000-a000-00000000000a' and s.system_key = v.stage;
insert into crews (id, company_id, name, archived_at) values
  ('af000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-00000000000a', 'Crew 1', null),
  ('af000000-0000-4000-a000-000000000002', 'a0000000-0000-4000-a000-00000000000a', 'Old crew', now());
insert into crew_members (crew_id, user_id, company_id) values
  ('af000000-0000-4000-a000-000000000001', 'a1000000-0000-4000-a000-000000000004', 'a0000000-0000-4000-a000-00000000000a');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'a1000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
create function pg_temp.timeline(p_job text) returns text[] language sql as $$
  select array_agg(body order by created_at) from job_activity where job_id = p_job::uuid and kind = 'system'
$$;

select is((select array_agg(role::text || '=' || allowed order by role::text) from role_permissions
           where company_id = 'a0000000-0000-4000-a000-00000000000a' and permission = 'schedule_jobs'),
  array['admin=true', 'office=true', 'sales=false'], 'admin and office start with scheduling on, sales off');
select throws_ok($$ insert into role_permissions (company_id, role, permission, allowed) values
  ('a0000000-0000-4000-a000-00000000000a', 'crew', 'schedule_jobs', true) $$, '23514', null, 'crew never have the switch');

set local role authenticated;

-- Office schedules
select pg_temp.as_user('2');
select lives_ok($$ insert into job_visits (id, company_id, job_id, crew_id, start_date, end_date, arrival_time) values
  ('ab000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-00000000000a', 'ae000000-0000-4000-a000-000000000001',
   'af000000-0000-4000-a000-000000000001', '2027-01-05', '2027-01-07', '08:00') $$, 'office can add work dates');
select is((select s.system_key from jobs j join job_stages s on s.id = j.stage_id where j.id = 'ae000000-0000-4000-a000-000000000001'),
  'scheduled', 'a signed job moves to Scheduled');
select is((select count(*)::int from job_activity where job_id = 'ae000000-0000-4000-a000-000000000001' and kind = 'stage_change'), 1,
  'and the timeline shows the stage change');
select is((select count(*)::int from job_crews where job_id = 'ae000000-0000-4000-a000-000000000001'), 1, 'the crew is put on the job');
select lives_ok($$ insert into job_visits (company_id, job_id, start_date, end_date) values
  ('a0000000-0000-4000-a000-00000000000a', 'ae000000-0000-4000-a000-000000000002', '2027-01-05', '2027-01-05') $$, 'a visit needs no crew or time');
select is((select s.system_key from jobs j join job_stages s on s.id = j.stage_id where j.id = 'ae000000-0000-4000-a000-000000000002'),
  'lead', 'a lead stays a lead');
select throws_ok($$ insert into job_visits (company_id, job_id, start_date, end_date) values
  ('a0000000-0000-4000-a000-00000000000a', 'ae000000-0000-4000-a000-000000000002', '2027-01-05', '2027-01-04') $$, '23514', null, 'the end can''t be before the start');
select throws_ok($$ insert into job_visits (company_id, job_id, crew_id, start_date, end_date) values
  ('a0000000-0000-4000-a000-00000000000a', 'ae000000-0000-4000-a000-000000000002', 'af000000-0000-4000-a000-000000000002', '2027-01-05', '2027-01-05') $$,
  '42501', null, 'a retired crew can''t be scheduled');

-- Timeline
update job_visits set start_date = '2027-01-06', end_date = '2027-01-08' where id = 'ab000000-0000-4000-a000-000000000001';
update job_visits set notes = 'Bring ladders' where id = 'ab000000-0000-4000-a000-000000000001';
select is(pg_temp.timeline('ae000000-0000-4000-a000-000000000001'), array[
  'Scheduled work: Tue, Jan 5 – Thu, Jan 7, arriving 8:00 AM, Crew 1',
  'Changed work: Tue, Jan 5 – Thu, Jan 7, arriving 8:00 AM, Crew 1 → Wed, Jan 6 – Fri, Jan 8, arriving 8:00 AM, Crew 1'],
  'the timeline shows new and changed dates, but not note edits');
select is((select distinct user_id from job_activity where job_id = 'ae000000-0000-4000-a000-000000000001' and kind = 'system'),
  'a1000000-0000-4000-a000-000000000002'::uuid, 'under the name of who did it');

-- Double bookings
select is((select array_agg(job_title) from public.crew_bookings('af000000-0000-4000-a000-000000000001', '2027-01-08', '2027-01-09')),
  array['Signed job'], 'an overlapping booking is found');
select is((select count(*)::int from public.crew_bookings('af000000-0000-4000-a000-000000000001', '2027-01-09', '2027-01-10')), 0, 'the day after is free');
select is((select count(*)::int from public.crew_bookings('af000000-0000-4000-a000-000000000001', '2027-01-08', '2027-01-08', 'ab000000-0000-4000-a000-000000000001')), 0,
  'a visit doesn''t clash with itself');

-- Inspections
select lives_ok($$ insert into job_inspections (job_id, company_id, customer_date, final_date, final_time, inspector_user_id) values
  ('ae000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-00000000000a', '2027-01-11', '2027-01-12', '10:30', 'a1000000-0000-4000-a000-000000000005') $$,
  'office can set the inspections');
select is((pg_temp.timeline('ae000000-0000-4000-a000-000000000001'))[3:4], array[
  'Customer self-inspection: Mon, Jan 11', 'Final inspection: Tue, Jan 12, 10:30 AM with Ines'], 'the timeline shows them');
update job_inspections set customer_date = null, final_date = '2027-01-13' where job_id = 'ae000000-0000-4000-a000-000000000001';
select is((pg_temp.timeline('ae000000-0000-4000-a000-000000000001'))[5:6], array[
  'Customer self-inspection: Mon, Jan 11 → removed',
  'Final inspection: Tue, Jan 12, 10:30 AM with Ines → Wed, Jan 13, 10:30 AM with Ines'], 'and changes to them');
select throws_ok($$ update job_inspections set final_date = null where job_id = 'ae000000-0000-4000-a000-000000000001' $$, '23514', null, 'a time needs a date');

-- The chosen inspector can open the job; crew see the dates but can't change them
select pg_temp.as_user('5');
select is((select array_agg(title) from jobs), array['Signed job'], 'the inspector can open the job');
select pg_temp.as_user('4');
select is((select count(*)::int from job_visits), 1, 'crew see the dates of their crew''s job only');
select is((select count(*)::int from job_inspections), 1, 'and its inspections');
with x as (update job_visits set start_date = '2027-01-01' returning 1)
select is(count(*)::int, 0, 'crew can''t move work') from x;
select throws_ok($$ insert into job_visits (company_id, job_id, start_date, end_date) values
  ('a0000000-0000-4000-a000-00000000000a', 'ae000000-0000-4000-a000-000000000001', '2027-01-05', '2027-01-05') $$, '42501', null, 'or add it');
select is((select count(*)::int from public.crew_bookings('af000000-0000-4000-a000-000000000001', '2027-01-01', '2027-01-31')), 0, 'or look up bookings');

-- Sales: view only, until switched on
select pg_temp.as_user('3');
select is((select count(*)::int from job_visits), 2, 'sales see the schedule');
select is((select count(*)::int from public.crew_bookings('af000000-0000-4000-a000-000000000001', '2027-01-08', '2027-01-08')), 1,
  'and can look up bookings, since they can put crews on jobs');
with x as (delete from job_visits returning 1) select is(count(*)::int, 0, 'but can''t remove work') from x;
reset role;
update role_permissions set allowed = true where company_id = 'a0000000-0000-4000-a000-00000000000a' and role = 'sales' and permission = 'schedule_jobs';
update role_permissions set allowed = false where company_id = 'a0000000-0000-4000-a000-00000000000a' and role = 'sales' and permission = 'view_all_jobs';
set local role authenticated;
select is((select count(*)::int from job_visits), 0, 'limited to their own jobs, they see only those dates');
select throws_ok($$ insert into job_visits (company_id, job_id, start_date, end_date) values
  ('a0000000-0000-4000-a000-00000000000a', 'ae000000-0000-4000-a000-000000000001', '2027-01-05', '2027-01-05') $$, '42501', null,
  'and can''t schedule a job they can''t see, even with the switch on');
select is((select array_agg(coalesce(job_title, 'hidden')) from public.crew_bookings('af000000-0000-4000-a000-000000000001', '2027-01-08', '2027-01-08')),
  array['hidden'], 'a clash with a hidden job is reported without its title');

-- Taking the crew off the job, and lost jobs
select pg_temp.as_user('2');
delete from job_crews where job_id = 'ae000000-0000-4000-a000-000000000001';
select is((select crew_id from job_visits where id = 'ab000000-0000-4000-a000-000000000001'), null, 'taking the crew off the job leaves the visit without a crew');
insert into job_visits (company_id, job_id, crew_id, start_date, end_date) values
  ('a0000000-0000-4000-a000-00000000000a', 'ae000000-0000-4000-a000-000000000003', 'af000000-0000-4000-a000-000000000001', '2027-02-01', '2027-02-01');
select is((select count(*)::int from public.crew_bookings('af000000-0000-4000-a000-000000000001', '2027-02-01', '2027-02-01')), 0, 'lost jobs don''t count as bookings');

-- A crew on a job counts as booked for that job's dates that have no crew picked
insert into job_crews (job_id, crew_id, company_id)
select v.id::uuid, 'af000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-00000000000a'
from (values ('ae000000-0000-4000-a000-000000000001'), ('ae000000-0000-4000-a000-000000000002')) v(id);
select is((select array_agg(job_title) from public.crew_bookings('af000000-0000-4000-a000-000000000001', '2027-01-05', '2027-01-06')),
  array['Lead job', 'Signed job'], 'a job''s crew is booked for its dates without a crew');
select is((select array_agg(job_title) from public.crew_bookings('af000000-0000-4000-a000-000000000001', '2027-01-05', '2027-01-06', null, 'ae000000-0000-4000-a000-000000000002')),
  array['Signed job'], 'but not by the job being scheduled');
update job_visits set crew_id = 'af000000-0000-4000-a000-000000000001' where id = 'ab000000-0000-4000-a000-000000000001';
select is((select count(*)::int from public.crew_bookings('af000000-0000-4000-a000-000000000001', '2027-01-08', '2027-01-08')), 1, 'dates with the crew picked count once');

-- Deleting a job deletes its schedule
select lives_ok($$ delete from jobs where id in ('ae000000-0000-4000-a000-000000000001', 'ae000000-0000-4000-a000-000000000003') $$, 'a scheduled job can be deleted');
reset role;
select is((select count(*)::int from job_visits where company_id = 'a0000000-0000-4000-a000-00000000000a')
        + (select count(*)::int from job_inspections where company_id = 'a0000000-0000-4000-a000-00000000000a'), 1, 'and its dates go with it');

select * from finish();
rollback;
