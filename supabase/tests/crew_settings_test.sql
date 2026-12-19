-- Crew settings: who can lead (0017). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, aud, role) values
  ('71000000-0000-4000-a000-000000000001', 'cs-admin@test.local',  'authenticated', 'authenticated'),
  ('71000000-0000-4000-a000-000000000002', 'cs-office@test.local', 'authenticated', 'authenticated'),
  ('71000000-0000-4000-a000-000000000003', 'cs-owner@test.local',  'authenticated', 'authenticated');
insert into companies (id, name) values ('70000000-0000-4000-a000-00000000000a', 'Lead A'), ('70000000-0000-4000-a000-00000000000b', 'Lead B');
insert into memberships (company_id, user_id, role) values
  ('70000000-0000-4000-a000-00000000000a', '71000000-0000-4000-a000-000000000003', 'owner'),
  ('70000000-0000-4000-a000-00000000000a', '71000000-0000-4000-a000-000000000001', 'admin'),
  ('70000000-0000-4000-a000-00000000000a', '71000000-0000-4000-a000-000000000002', 'office');
insert into crews (id, company_id, name) values
  ('7f000000-0000-4000-a000-00000000000a', '70000000-0000-4000-a000-00000000000a', 'Crew A'),
  ('7f000000-0000-4000-a000-00000000000b', '70000000-0000-4000-a000-00000000000b', 'Crew B');
insert into crew_workers (id, company_id, name, phone) values
  ('7a000000-0000-4000-a000-00000000000a', '70000000-0000-4000-a000-00000000000a', 'Wes', '5551234567'),
  ('7a000000-0000-4000-a000-00000000000b', '70000000-0000-4000-a000-00000000000b', 'Bob', '5551234567');
insert into crew_worker_members (crew_id, worker_id, company_id) values
  ('7f000000-0000-4000-a000-00000000000a', '7a000000-0000-4000-a000-00000000000a', '70000000-0000-4000-a000-00000000000a'),
  ('7f000000-0000-4000-a000-00000000000b', '7a000000-0000-4000-a000-00000000000b', '70000000-0000-4000-a000-00000000000b');
-- Company B allows it.
update companies set worker_leaders_allowed = true where id = '70000000-0000-4000-a000-00000000000b';
update crews set leader_worker_id = '7a000000-0000-4000-a000-00000000000b' where id = '7f000000-0000-4000-a000-00000000000b';

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
set local role authenticated;

select pg_temp.as_user('71000000-0000-4000-a000-000000000002');
select is((select worker_leaders_allowed from companies), false, 'off by default');
select throws_ok($$ update crews set leader_worker_id = '7a000000-0000-4000-a000-00000000000a' where name = 'Crew A' $$,
  'P0001', null, 'someone without a login cannot be made leader');
with x as (update companies set worker_leaders_allowed = true returning 1) select is(count(*)::int, 0, 'office cannot change the setting') from x;
select lives_ok($$ update crews set name = 'Crew A1' where name = 'Crew A' $$, 'other crew changes still work');

select pg_temp.as_user('71000000-0000-4000-a000-000000000001');
with x as (update companies set worker_leaders_allowed = true returning 1) select is(count(*)::int, 1, 'an admin can switch it on') from x;
select lives_ok($$ update crews set leader_worker_id = '7a000000-0000-4000-a000-00000000000a' where name = 'Crew A1' $$, 'then they can lead');
update companies set worker_leaders_allowed = false;
select is((select leader_worker_id from crews), null, 'switching it off removes them as leader');
select is((select count(*)::int from crew_worker_members), 1, 'but not from the crew');
reset role;
select is((select leader_worker_id from crews where id = '7f000000-0000-4000-a000-00000000000b'), '7a000000-0000-4000-a000-00000000000b'::uuid, 'another company''s leaders are untouched');

select * from finish();
rollback;
