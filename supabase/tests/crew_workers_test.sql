-- Crew people without a login (0015). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, aud, role) values
  ('51000000-0000-4000-a000-000000000001', 'cw-office@test.local', 'authenticated', 'authenticated'),
  ('51000000-0000-4000-a000-000000000002', 'cw-sales@test.local',  'authenticated', 'authenticated'),
  ('51000000-0000-4000-a000-000000000003', 'cw-crew@test.local',   'authenticated', 'authenticated'),
  ('51000000-0000-4000-a000-000000000004', 'cw-owner@test.local',  'authenticated', 'authenticated'),
  ('52000000-0000-4000-a000-000000000001', 'cw-other@test.local',  'authenticated', 'authenticated');
insert into companies (id, name) values
  ('50000000-0000-4000-a000-00000000000a', 'Workers A'), ('50000000-0000-4000-a000-00000000000b', 'Workers B');
update companies set worker_leaders_allowed = true where id = '50000000-0000-4000-a000-00000000000a'; -- off by default (0017)
insert into memberships (company_id, user_id, role) values
  ('50000000-0000-4000-a000-00000000000a', '51000000-0000-4000-a000-000000000004', 'owner'),
  ('50000000-0000-4000-a000-00000000000a', '51000000-0000-4000-a000-000000000001', 'office'),
  ('50000000-0000-4000-a000-00000000000a', '51000000-0000-4000-a000-000000000002', 'sales'),
  ('50000000-0000-4000-a000-00000000000a', '51000000-0000-4000-a000-000000000003', 'crew'),
  ('50000000-0000-4000-a000-00000000000b', '52000000-0000-4000-a000-000000000001', 'owner');
insert into crews (id, company_id, name) values
  ('5f000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-00000000000a', 'Crew A'),
  ('5f000000-0000-4000-a000-000000000002', '50000000-0000-4000-a000-00000000000a', 'Crew B');
insert into crew_members (crew_id, user_id, company_id) values
  ('5f000000-0000-4000-a000-000000000001', '51000000-0000-4000-a000-000000000003', '50000000-0000-4000-a000-00000000000a');
insert into crew_workers (id, company_id, name, phone) values
  ('5a000000-0000-4000-a000-00000000000b', '50000000-0000-4000-a000-00000000000b', 'Other Co', '5550000');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
set local role authenticated;

select pg_temp.as_user('51000000-0000-4000-a000-000000000001');
select lives_ok($$ insert into crew_workers (id, company_id, name, phone, email) values
  ('5a000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-00000000000a', 'Wes Worker', '5551234567', 'wes@test.local') $$, 'office can add a worker');
select throws_ok($$ insert into crew_workers (company_id, name) values ('50000000-0000-4000-a000-00000000000a', 'No Way') $$,
  '23514', null, 'a worker needs a phone or an email');
select lives_ok($$ insert into crew_worker_members (crew_id, worker_id, company_id) values
  ('5f000000-0000-4000-a000-000000000001', '5a000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-00000000000a'),
  ('5f000000-0000-4000-a000-000000000002', '5a000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-00000000000a') $$,
  'a worker can be on two crews');
select throws_ok($$ insert into crew_worker_members (crew_id, worker_id, company_id) values
  ('5f000000-0000-4000-a000-000000000001', '5a000000-0000-4000-a000-00000000000b', '50000000-0000-4000-a000-00000000000a') $$,
  '23503', null, 'another company''s worker cannot be put on a crew');
select lives_ok($$ update crews set leader_worker_id = '5a000000-0000-4000-a000-000000000001' where name = 'Crew A' $$, 'a worker can lead');
select throws_ok($$ update crews set leader_user_id = '51000000-0000-4000-a000-000000000003' where name = 'Crew A' $$,
  '23514', null, 'a crew has one leader');
select lives_ok($$ update crews set leader_user_id = '51000000-0000-4000-a000-000000000003', leader_worker_id = null where name = 'Crew A' $$,
  'the lead can pass to a teammate');
update crews set leader_worker_id = '5a000000-0000-4000-a000-000000000001', leader_user_id = null where name = 'Crew A';

select pg_temp.as_user('51000000-0000-4000-a000-000000000003');
select is((select array_agg(name) from crew_workers), array['Wes Worker'], 'crew see the people they work with');
with x as (update crew_workers set phone = '0' returning 1) select is(count(*)::int, 0, 'but cannot change them') from x;
with x as (delete from crew_worker_members returning 1) select is(count(*)::int, 0, 'or take them off a crew') from x;
select pg_temp.as_user('51000000-0000-4000-a000-000000000002');
select throws_ok($$ insert into crew_workers (company_id, name, phone) values ('50000000-0000-4000-a000-00000000000a', 'X', '5551234') $$,
  '42501', null, 'sales cannot add a worker');
select pg_temp.as_user('52000000-0000-4000-a000-000000000001');
select is((select array_agg(name) from crew_workers), array['Other Co'], 'another company sees only its own');

select pg_temp.as_user('51000000-0000-4000-a000-000000000001');
with x as (delete from crew_workers returning 1) select is(count(*)::int, 1, 'office can delete a worker') from x;
select is((select count(*)::int from crew_worker_members), 0, 'which takes them off their crews');
select is((select leader_worker_id from crews where name = 'Crew A'), null, 'and clears them as leader');
reset role;
select lives_ok($$ delete from companies where id = '50000000-0000-4000-a000-00000000000b' $$, 'a company with workers can be deleted');

select * from finish();
rollback;
