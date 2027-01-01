-- Contract details (0031): company document details, job titles, the scope list, job contract
-- details, job scope answers and upgrades.
-- Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

insert into auth.users (id, email, email_confirmed_at, aud, role)
select ('c9310000-0000-4000-a000-00000000000' || n)::uuid, 'cd-' || n || '@test.local', now(), 'authenticated', 'authenticated'
from generate_series(1, 6) n;
insert into companies (id, name) values
  ('c8310000-0000-4000-a000-00000000000a', 'Contract Co'), ('c8310000-0000-4000-a000-00000000000b', 'Other Co');
insert into memberships (company_id, user_id, role, full_name) values
  ('c8310000-0000-4000-a000-00000000000a', 'c9310000-0000-4000-a000-000000000001', 'owner', 'Olive'),
  ('c8310000-0000-4000-a000-00000000000a', 'c9310000-0000-4000-a000-000000000002', 'crew', 'Cam'),
  ('c8310000-0000-4000-a000-00000000000a', 'c9310000-0000-4000-a000-000000000003', 'sales', 'Sal'),
  ('c8310000-0000-4000-a000-00000000000a', 'c9310000-0000-4000-a000-000000000004', 'admin', 'Ada'),
  ('c8310000-0000-4000-a000-00000000000a', 'c9310000-0000-4000-a000-000000000005', 'crew', 'Cole'),
  ('c8310000-0000-4000-a000-00000000000b', 'c9310000-0000-4000-a000-000000000006', 'owner', 'Otto');
insert into contacts (id, company_id, first_name) values
  ('cc310000-0000-4000-a000-000000000001', 'c8310000-0000-4000-a000-00000000000a', 'Hal');
insert into jobs (id, company_id, contact_id, title, owner_user_id) values
  ('ce310000-0000-4000-a000-000000000001', 'c8310000-0000-4000-a000-00000000000a', 'cc310000-0000-4000-a000-000000000001', 'Roof', 'c9310000-0000-4000-a000-000000000003');
insert into job_assignments (job_id, user_id, company_id) values
  ('ce310000-0000-4000-a000-000000000001', 'c9310000-0000-4000-a000-000000000002', 'c8310000-0000-4000-a000-00000000000a');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'c9310000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;

set local role authenticated;

-- ---------- Company details ----------
select pg_temp.as_user('4');
select lives_ok($$ update companies set legal_name = 'Contract Co LLC', address = '1 Main St, Town UT 84000',
  license_number = '123-5501', warranty_url = 'https://example.com/warranty'
  where id = 'c8310000-0000-4000-a000-00000000000a' $$, 'an admin sets the document details');
select is((select legal_name from companies where id = 'c8310000-0000-4000-a000-00000000000a'), 'Contract Co LLC',
  'the legal name is saved apart from the name');
select throws_ok($$ update companies set warranty_url = 'example.com' where id = 'c8310000-0000-4000-a000-00000000000a' $$,
  '23514', null, 'the warranty address must be a web address');

-- ---------- Job titles ----------
select lives_ok($$ update memberships set job_title = 'Sales Manager' where user_id = 'c9310000-0000-4000-a000-000000000003' $$,
  'an admin sets a job title');
select pg_temp.as_user('3');
select throws_ok($$ update memberships set job_title = 'President' where user_id = 'c9310000-0000-4000-a000-000000000003' $$,
  '42501', null, 'a sales rep can''t change their own job title');
select lives_ok($$ update memberships set phone = '8015550100' where user_id = 'c9310000-0000-4000-a000-000000000003' $$,
  'they can still change their own phone');

-- ---------- Scope list ----------
select pg_temp.as_user('3');
select throws_ok($$ insert into scope_items (company_id, section, name) values
  ('c8310000-0000-4000-a000-00000000000a', 'roofing', 'Tear off') $$, '42501', null,
  'a sales rep without the switch can''t add scope items');
select pg_temp.as_user('1');
select lives_ok($$ insert into scope_items (id, company_id, section, name, choices, number_label, text_label, position) values
  ('c7310000-0000-4000-a000-000000000001', 'c8310000-0000-4000-a000-00000000000a', 'roofing', 'Material',
   array['Shingle', 'Tile', 'Metal'], null, 'Brand', 1),
  ('c7310000-0000-4000-a000-000000000002', 'c8310000-0000-4000-a000-00000000000a', 'roofing', 'Tear off',
   '{}', 'Layers', null, 2),
  ('c7310000-0000-4000-a000-000000000003', 'c8310000-0000-4000-a000-00000000000a', 'trades', 'Protect landscape',
   '{}', null, null, 3) $$, 'an owner adds scope items');
select throws_ok($$ insert into scope_items (company_id, section, name) values
  ('c8310000-0000-4000-a000-00000000000a', 'trades', 'material') $$, '23505', null, 'names are unique, ignoring case');
select throws_ok($$ insert into scope_items (company_id, section, name, choices) values
  ('c8310000-0000-4000-a000-00000000000a', 'trades', 'Gutters', array['Full', 'full']) $$, '23514', null,
  'choices can''t repeat');
select throws_ok($$ insert into scope_items (company_id, section, name, choices) values
  ('c8310000-0000-4000-a000-00000000000a', 'trades', 'Siding', array['']) $$, '23514', null, 'choices can''t be blank');
select throws_ok($$ insert into scope_items (company_id, section, name) values
  ('c8310000-0000-4000-a000-00000000000a', 'other', 'Solar') $$, '23514', null, 'only the two sections');

select pg_temp.as_user('2');
select is((select count(*) from scope_items)::int, 3, 'crew read the list');
update scope_items set name = 'Crew edit';
select is((select count(*) from scope_items where name = 'Crew edit')::int, 0, 'crew can''t change it');
select pg_temp.as_user('6');
select is((select count(*) from scope_items)::int, 0, 'another company sees none of it');

-- ---------- Job contract details ----------
select pg_temp.as_user('3');
select lives_ok($$ insert into job_contracts (job_id, company_id, owner2_name, owner2_email, deductible_timing,
  notes, exclusions, estimated_start, estimated_completion) values
  ('ce310000-0000-4000-a000-000000000001', 'c8310000-0000-4000-a000-00000000000a', 'Hana', 'hana@example.com',
   'signing', 'Upgrade to class 4', 'Interior paint', '2027-02-01', '2027-02-03') $$,
  'the job''s sales rep fills in contract details');
select throws_ok($$ update job_contracts set estimated_completion = '2027-01-01' $$, '23514', null,
  'completion can''t come before the start');
select throws_ok($$ update job_contracts set owner2_name = null $$, '23514', null,
  'a second owner''s email needs their name');
select throws_ok($$ update job_contracts set deductible_timing = 'later' $$, '23514', null, 'only the two timings');

select pg_temp.as_user('2');
select is((select owner2_name from job_contracts), 'Hana', 'crew on the job read the details');
update job_contracts set notes = 'crew';
select is((select notes from job_contracts), 'Upgrade to class 4', 'crew can''t change them');
select pg_temp.as_user('5');
select is((select count(*) from job_contracts)::int, 0, 'crew not on the job see nothing');
select pg_temp.as_user('6');
select is((select count(*) from job_contracts)::int, 0, 'another company sees nothing');

-- ---------- Job scope ----------
select pg_temp.as_user('3');
select lives_ok($$ insert into job_scope (job_id, item_id, company_id, choice, detail) values
  ('ce310000-0000-4000-a000-000000000001', 'c7310000-0000-4000-a000-000000000001', 'c8310000-0000-4000-a000-00000000000a',
   'Shingle', 'Owens Corning') $$, 'the rep picks a scope item with its answers');
select throws_ok($$ insert into job_scope (job_id, item_id, company_id, choice) values
  ('ce310000-0000-4000-a000-000000000001', 'c7310000-0000-4000-a000-000000000002', 'c8310000-0000-4000-a000-00000000000a',
   'Shingle') $$, 'SC422', null, 'a choice the item doesn''t offer is refused');
select throws_ok($$ insert into job_scope (job_id, item_id, company_id, detail) values
  ('ce310000-0000-4000-a000-000000000001', 'c7310000-0000-4000-a000-000000000002', 'c8310000-0000-4000-a000-00000000000a',
   'text') $$, 'SC422', null, 'text is refused where the item asks for none');
select lives_ok($$ insert into job_scope (job_id, item_id, company_id, amount) values
  ('ce310000-0000-4000-a000-000000000001', 'c7310000-0000-4000-a000-000000000002', 'c8310000-0000-4000-a000-00000000000a',
   2) $$, 'a number where the item asks for one');

select pg_temp.as_user('1');
select throws_ok($$ delete from scope_items where id = 'c7310000-0000-4000-a000-000000000001' $$, '23503', null,
  'a used item can''t be deleted');
update scope_items set retired_at = now() where id = 'c7310000-0000-4000-a000-000000000003';
select pg_temp.as_user('3');
select throws_ok($$ insert into job_scope (job_id, item_id, company_id) values
  ('ce310000-0000-4000-a000-000000000001', 'c7310000-0000-4000-a000-000000000003', 'c8310000-0000-4000-a000-00000000000a') $$,
  'SC422', null, 'a retired item can''t be added to a job');

select pg_temp.as_user('2');
select is((select count(*) from job_scope)::int, 2, 'crew on the job see its scope');

-- ---------- Upgrades ----------
select pg_temp.as_user('3');
select lives_ok($$ insert into job_values (job_id, company_id, upgrades_cents) values
  ('ce310000-0000-4000-a000-000000000001', 'c8310000-0000-4000-a000-00000000000a', 50000) $$,
  'upgrades can be saved without an estimated value');
select throws_ok($$ update job_values set upgrades_cents = null $$, '23514', null, 'an empty money row isn''t kept');
select pg_temp.as_user('2');
select is((select count(*) from job_values)::int, 0, 'crew don''t see upgrades with the switch off');

select * from finish();
rollback;
