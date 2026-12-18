-- RLS / tenancy / role tests. Run: supabase test db  (or pnpm test:db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

-- ---------- Fixtures (as postgres, bypasses RLS) ----------
insert into auth.users (id, email, aud, role) values
  ('a0000000-0000-0000-0000-00000000000a', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('a0000000-0000-0000-0000-00000000000b', 'sales-a@test.local', 'authenticated', 'authenticated'),
  ('a0000000-0000-0000-0000-00000000000c', 'crew-a@test.local',  'authenticated', 'authenticated'),
  ('b0000000-0000-0000-0000-00000000000a', 'owner-b@test.local', 'authenticated', 'authenticated');

create temp table ids (k text primary key, id uuid not null);
grant select on ids to authenticated, anon;

-- Owner A signs up
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select isnt(public.create_company('Acme Roofing', 'Owner A'), null, 'create_company returns an id');
reset role;
insert into ids select 'A', id from companies where name = 'Acme Roofing';

-- Owner B signs up
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select public.create_company('Bravo Roofing', 'Owner B');
reset role;
insert into ids select 'B', id from companies where name = 'Bravo Roofing';

insert into memberships (company_id, user_id, role) values
  ((select id from ids where k='A'), 'a0000000-0000-0000-0000-00000000000b', 'sales'),
  ((select id from ids where k='A'), 'a0000000-0000-0000-0000-00000000000c', 'crew');

insert into contacts (id, company_id, first_name) values
  ('c0000000-0000-0000-0000-0000000000a1', (select id from ids where k='A'), 'Alice'),
  ('c0000000-0000-0000-0000-0000000000a2', (select id from ids where k='A'), 'Arnold'),
  ('c0000000-0000-0000-0000-0000000000b1', (select id from ids where k='B'), 'Bob');
insert into properties (id, company_id, contact_id, street) values
  ('d0000000-0000-0000-0000-0000000000a1', (select id from ids where k='A'), 'c0000000-0000-0000-0000-0000000000a1', '1 Oak St'),
  ('d0000000-0000-0000-0000-0000000000a2', (select id from ids where k='A'), 'c0000000-0000-0000-0000-0000000000a2', '2 Elm St');
insert into jobs (id, company_id, contact_id, property_id, title) values
  ('e0000000-0000-0000-0000-0000000000a1', (select id from ids where k='A'), 'c0000000-0000-0000-0000-0000000000a1', 'd0000000-0000-0000-0000-0000000000a1', 'Oak St roof'),
  ('e0000000-0000-0000-0000-0000000000a2', (select id from ids where k='A'), 'c0000000-0000-0000-0000-0000000000a2', 'd0000000-0000-0000-0000-0000000000a2', 'Elm St repair'),
  ('e0000000-0000-0000-0000-0000000000b1', (select id from ids where k='B'), 'c0000000-0000-0000-0000-0000000000b1', null, 'Bob roof');
insert into job_assignments (job_id, user_id, company_id) values
  ('e0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000c', (select id from ids where k='A'));

-- ---------- Defaults ----------
select is((select count(*)::int from job_stages where company_id = (select id from ids where k='A')), 7,
  'new company gets 7 default stages');
select is((select s.system_key from jobs j join job_stages s on s.id = j.stage_id
           where j.id = 'e0000000-0000-0000-0000-0000000000a1'), 'lead',
  'new job defaults to the lead stage');
select is((select role::text from memberships where user_id = 'a0000000-0000-0000-0000-00000000000a'), 'owner',
  'signup user becomes owner');

-- ---------- Anonymous ----------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select count(*) from jobs $$, '42501', null, 'anon has no access to jobs at all');
select throws_ok($$ select public.create_company('Nope') $$, '42501', null, 'anon cannot call create_company');
reset role;

-- ---------- Owner B: complete isolation from company A ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from companies), 1, 'B sees only its own company');
select is((select count(*)::int from contacts), 1, 'B sees only its own contacts');
select is((select count(*)::int from jobs), 1, 'B sees only its own jobs');
select is((select count(*)::int from memberships), 1, 'B sees only its own team');
select throws_ok(
  $$ insert into contacts (company_id, first_name) values ((select id from ids where k='A'), 'Sneaky') $$,
  '42501', null, 'B cannot insert into A');
update jobs set title = 'hacked' where id = 'e0000000-0000-0000-0000-0000000000a1';
delete from contacts where id = 'c0000000-0000-0000-0000-0000000000a2';
reset role;
select is((select title from jobs where id = 'e0000000-0000-0000-0000-0000000000a1'), 'Oak St roof',
  'B update on A job had no effect');
select is((select count(*)::int from contacts where id = 'c0000000-0000-0000-0000-0000000000a2'), 1,
  'B delete on A contact had no effect');

-- ---------- Crew A: only assigned jobs ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from jobs), 1, 'crew sees only assigned job');
select is((select count(*)::int from contacts), 1, 'crew sees only the contact of assigned job');
select is((select count(*)::int from properties), 1, 'crew sees only the property of assigned job');
select is((select count(*)::int from job_stages), 7, 'crew can read stage list');
select lives_ok(
  $$ update jobs set stage_id = (select id from job_stages where system_key = 'complete')
     where id = 'e0000000-0000-0000-0000-0000000000a1' $$,
  'crew can change stage of assigned job');
select is((select count(*)::int from job_activity where kind = 'stage_change'
           and job_id = 'e0000000-0000-0000-0000-0000000000a1'), 1,
  'stage change is logged to job_activity');
select throws_ok(
  $$ update jobs set title = 'Crew rename' where id = 'e0000000-0000-0000-0000-0000000000a1' $$,
  'P0001', 'Crew can only change the job stage', 'crew cannot edit other job fields');
select throws_ok(
  $$ insert into contacts (company_id, first_name) values ((select id from ids where k='A'), 'X') $$,
  '42501', null, 'crew cannot create contacts');
select lives_ok(
  $$ insert into job_activity (company_id, job_id, body) values
     ((select id from ids where k='A'), 'e0000000-0000-0000-0000-0000000000a1', 'Tear-off done') $$,
  'crew can add a note to assigned job');
select throws_ok(
  $$ insert into job_activity (company_id, job_id, body) values
     ((select id from ids where k='A'), 'e0000000-0000-0000-0000-0000000000a2', 'Not mine') $$,
  '42501', null, 'crew cannot add a note to an unassigned job');
reset role;

-- ---------- Sales A: staff access, no admin powers ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from jobs), 2, 'sales sees all company jobs');
select throws_ok(
  $$ update memberships set role = 'owner' where user_id = 'a0000000-0000-0000-0000-00000000000b' $$,
  'P0001', 'Only owners and admins can change roles', 'sales cannot promote themselves');
reset role;

-- ---------- Owner A: integrity guards ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok(
  $$ delete from memberships where user_id = 'a0000000-0000-0000-0000-00000000000a' $$,
  'P0001', 'A company must keep at least one owner', 'last owner cannot be removed');
select throws_ok(
  $$ insert into jobs (company_id, contact_id, title) values
     ((select id from ids where k='A'), 'c0000000-0000-0000-0000-0000000000b1', 'Cross-tenant') $$,
  '42501', null, 'job cannot reference another company''s contact');
select throws_ok(
  $$ insert into job_assignments (job_id, user_id, company_id) values
     ('e0000000-0000-0000-0000-0000000000a2', 'b0000000-0000-0000-0000-00000000000a', (select id from ids where k='A')) $$,
  '23503', null, 'cannot assign a user from another company');
select throws_ok(
  $$ delete from job_stages where system_key = 'paid' $$,
  'P0001', null, 'system stage cannot be deleted');
reset role;

-- ---------- Company deletion cascades cleanly ----------
select lives_ok($$ delete from companies where id = (select id from ids where k='B') $$,
  'deleting a company cascades through stages and memberships');

select * from finish();
rollback;
