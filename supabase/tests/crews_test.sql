-- Named crews (0014). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

insert into auth.users (id, email, aud, role) values
  ('41000000-0000-4000-a000-000000000001', 'cr-owner@test.local',  'authenticated', 'authenticated'),
  ('41000000-0000-4000-a000-000000000002', 'cr-office@test.local', 'authenticated', 'authenticated'),
  ('41000000-0000-4000-a000-000000000003', 'cr-sales@test.local',  'authenticated', 'authenticated'),
  ('41000000-0000-4000-a000-000000000004', 'cr-crew1@test.local',  'authenticated', 'authenticated'),
  ('41000000-0000-4000-a000-000000000005', 'cr-crew2@test.local',  'authenticated', 'authenticated'),
  ('42000000-0000-4000-a000-000000000001', 'cr-other@test.local',  'authenticated', 'authenticated');
insert into companies (id, name) values
  ('40000000-0000-4000-a000-00000000000a', 'Crews A'), ('40000000-0000-4000-a000-00000000000b', 'Crews B');
insert into memberships (company_id, user_id, role) values
  ('40000000-0000-4000-a000-00000000000a', '41000000-0000-4000-a000-000000000001', 'owner'),
  ('40000000-0000-4000-a000-00000000000a', '41000000-0000-4000-a000-000000000002', 'office'),
  ('40000000-0000-4000-a000-00000000000a', '41000000-0000-4000-a000-000000000003', 'sales'),
  ('40000000-0000-4000-a000-00000000000a', '41000000-0000-4000-a000-000000000004', 'crew'),
  ('40000000-0000-4000-a000-00000000000a', '41000000-0000-4000-a000-000000000005', 'crew'),
  ('40000000-0000-4000-a000-00000000000b', '42000000-0000-4000-a000-000000000001', 'owner');
insert into contacts (id, company_id, first_name) values
  ('4c000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-00000000000a', 'One'),
  ('4c000000-0000-4000-a000-000000000002', '40000000-0000-4000-a000-00000000000a', 'Two');
insert into properties (id, company_id, contact_id, street) values
  ('4d000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-00000000000a', '4c000000-0000-4000-a000-000000000001', '1 St'),
  ('4d000000-0000-4000-a000-000000000002', '40000000-0000-4000-a000-00000000000a', '4c000000-0000-4000-a000-000000000002', '2 St');
insert into jobs (id, company_id, contact_id, property_id, title) values
  ('4e000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-00000000000a', '4c000000-0000-4000-a000-000000000001', '4d000000-0000-4000-a000-000000000001', 'Job 1'),
  ('4e000000-0000-4000-a000-000000000002', '40000000-0000-4000-a000-00000000000a', '4c000000-0000-4000-a000-000000000002', '4d000000-0000-4000-a000-000000000002', 'Job 2');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
set local role authenticated;

-- ---------- Office sets up crews ----------
select pg_temp.as_user('41000000-0000-4000-a000-000000000002');
select lives_ok($$ insert into crews (id, company_id, name) values
  ('4f000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-00000000000a', 'Crew A'),
  ('4f000000-0000-4000-a000-000000000002', '40000000-0000-4000-a000-00000000000a', 'Crew B') $$, 'office can add crews');
select throws_ok($$ insert into crews (company_id, name) values ('40000000-0000-4000-a000-00000000000a', 'crew a') $$,
  '23505', null, 'active crew names are unique, whatever the capitals');
select lives_ok($$ insert into crew_members (crew_id, user_id, company_id) values
  ('4f000000-0000-4000-a000-000000000001', '41000000-0000-4000-a000-000000000004', '40000000-0000-4000-a000-00000000000a'),
  ('4f000000-0000-4000-a000-000000000002', '41000000-0000-4000-a000-000000000004', '40000000-0000-4000-a000-00000000000a') $$,
  'one person can be on two crews');
select throws_ok($$ insert into crew_members (crew_id, user_id, company_id) values
  ('4f000000-0000-4000-a000-000000000001', '42000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-00000000000a') $$,
  '23503', null, 'someone from another company cannot be put on a crew');
select throws_ok($$ update crews set leader_user_id = '41000000-0000-4000-a000-000000000005' where name = 'Crew A' $$,
  '23503', null, 'the leader must be on the crew');
select lives_ok($$ update crews set leader_user_id = '41000000-0000-4000-a000-000000000004' where name = 'Crew A' $$, 'a member can lead');
with x as (delete from crews returning 1) select is(count(*)::int, 0, 'crews are retired, never deleted') from x;

-- ---------- Crew member before and after the crew is put on a job ----------
select pg_temp.as_user('41000000-0000-4000-a000-000000000004');
select is((select count(*)::int from jobs), 0, 'a crew member sees no jobs yet');
select is((select count(*)::int from crews), 2, 'but sees the crew list');
select pg_temp.as_user('41000000-0000-4000-a000-000000000003');
select lives_ok($$ insert into job_crews (job_id, crew_id, company_id) values
  ('4e000000-0000-4000-a000-000000000001', '4f000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-00000000000a') $$,
  'staff can put a crew on a job they can see');
select pg_temp.as_user('41000000-0000-4000-a000-000000000004');
select is((select array_agg(title) from jobs), array['Job 1'], 'the member now sees that job only');
select is((select array_agg(first_name) from contacts), array['One'], 'and its contact');
select is((select array_agg(street) from properties), array['1 St'], 'and its address');
select is((select count(*)::int from job_crews), 1, 'and the crew on it');
select lives_ok($$ insert into job_activity (company_id, job_id, user_id, kind, body) values
  ('40000000-0000-4000-a000-00000000000a', '4e000000-0000-4000-a000-000000000001', '41000000-0000-4000-a000-000000000004', 'note', 'hi') $$,
  'and can add a note');
with x as (update jobs set stage_id = (select id from job_stages where system_key = 'scheduled') returning 1)
select is(count(*)::int, 1, 'and can change its stage') from x;
select ok(public.job_file_object_access('40000000-0000-4000-a000-00000000000a/4e000000-0000-4000-a000-000000000001/x.jpg')
      and not public.job_file_object_access('40000000-0000-4000-a000-00000000000a/4e000000-0000-4000-a000-000000000002/x.jpg'),
  'and can open its stored files, not those of other jobs');
select pg_temp.as_user('41000000-0000-4000-a000-000000000005');
select is((select count(*)::int from jobs), 0, 'someone not on the crew sees nothing');

-- ---------- Crew can't change crews ----------
select pg_temp.as_user('41000000-0000-4000-a000-000000000004');
select throws_ok($$ insert into crews (company_id, name) values ('40000000-0000-4000-a000-00000000000a', 'Mine') $$, '42501', null, 'the leader cannot add a crew');
with x as (update crews set name = name || '!' returning 1) select is(count(*)::int, 0, 'or rename one') from x;
with x as (delete from crew_members returning 1) select is(count(*)::int, 0, 'or remove members') from x;
select throws_ok($$ insert into job_crews (job_id, crew_id, company_id) values
  ('4e000000-0000-4000-a000-000000000002', '4f000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-00000000000a') $$,
  '42501', null, 'or put their crew on another job');

-- ---------- Sales, and office limited to their own jobs ----------
select pg_temp.as_user('41000000-0000-4000-a000-000000000003');
select throws_ok($$ insert into crews (company_id, name) values ('40000000-0000-4000-a000-00000000000a', 'Sales crew') $$, '42501', null, 'sales cannot add a crew');
select pg_temp.as_user('41000000-0000-4000-a000-000000000001');
update role_permissions set allowed = false where role = 'office' and permission = 'view_all_jobs';
select pg_temp.as_user('41000000-0000-4000-a000-000000000002');
select is((select count(*)::int from jobs), 0, 'limited office sees no jobs');
select throws_ok($$ insert into crew_members (crew_id, user_id, company_id) values
  ('4f000000-0000-4000-a000-000000000001', '41000000-0000-4000-a000-000000000002', '40000000-0000-4000-a000-00000000000a') $$,
  '42501', null, 'and cannot join a crew to reach its jobs');

-- ---------- Retiring ----------
select pg_temp.as_user('41000000-0000-4000-a000-000000000001');
update crews set archived_at = now() where name = 'Crew A';
select throws_ok($$ insert into job_crews (job_id, crew_id, company_id) values
  ('4e000000-0000-4000-a000-000000000002', '4f000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-00000000000a') $$,
  '42501', null, 'a retired crew cannot be put on a job');
select lives_ok($$ insert into crews (company_id, name) values ('40000000-0000-4000-a000-00000000000a', 'Crew A') $$, 'its name can be reused');
select pg_temp.as_user('41000000-0000-4000-a000-000000000004');
select is((select count(*)::int from jobs), 1, 'its members keep the jobs it was on');

-- ---------- Leaving ----------
select pg_temp.as_user('41000000-0000-4000-a000-000000000001');
delete from crew_members where crew_id = '4f000000-0000-4000-a000-000000000001';
select is((select leader_user_id from crews where id = '4f000000-0000-4000-a000-000000000001'), null, 'taking the leader off a crew clears the leader');
select pg_temp.as_user('41000000-0000-4000-a000-000000000004');
select is((select count(*)::int from jobs), 0, 'someone taken off a crew loses its jobs');
select pg_temp.as_user('41000000-0000-4000-a000-000000000001');
update crews set leader_user_id = '41000000-0000-4000-a000-000000000004' where name = 'Crew B';
delete from memberships where user_id = '41000000-0000-4000-a000-000000000004';
select is((select count(*)::int from crew_members), 0, 'leaving the company takes them off every crew');
select is((select count(*)::int from crews), 3, 'and the crews stay');

-- ---------- Another company ----------
select pg_temp.as_user('42000000-0000-4000-a000-000000000001');
select is((select count(*)::int from crews), 0, 'another company sees no crews');
reset role;
select lives_ok($$ delete from companies where id = '40000000-0000-4000-a000-00000000000a' $$, 'a company with crews can be deleted');

select * from finish();
rollback;
