-- Customer contract templates (0033): who reads and changes them, freezing once used, storage rules.
-- Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, email_confirmed_at, aud, role)
select ('c9330000-0000-4000-a000-00000000000' || n)::uuid, 'ct-' || n || '@test.local', now(), 'authenticated', 'authenticated'
from generate_series(1, 4) n;
insert into companies (id, name) values
  ('c8330000-0000-4000-a000-00000000000a', 'Template Co'), ('c8330000-0000-4000-a000-00000000000b', 'Other Co');
insert into memberships (company_id, user_id, role) values
  ('c8330000-0000-4000-a000-00000000000a', 'c9330000-0000-4000-a000-000000000001', 'owner'),
  ('c8330000-0000-4000-a000-00000000000a', 'c9330000-0000-4000-a000-000000000002', 'sales'),
  ('c8330000-0000-4000-a000-00000000000a', 'c9330000-0000-4000-a000-000000000003', 'crew'),
  ('c8330000-0000-4000-a000-00000000000b', 'c9330000-0000-4000-a000-000000000004', 'owner');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'c9330000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;

set local role authenticated;
select pg_temp.as_user('2');
select throws_ok($$ insert into contract_templates (company_id, name, storage_path, file_sha256, pages) values
  ('c8330000-0000-4000-a000-00000000000a', 'Contract', 'c8330000-0000-4000-a000-00000000000a/templates/c7330000-0000-4000-a000-000000000001.pdf',
   repeat('a', 64), '[{"w":612,"h":1008}]') $$, '42501', null, 'a sales rep without the switch can''t add templates');

select pg_temp.as_user('1');
select lives_ok($$ insert into contract_templates (id, company_id, name, applies_to, storage_path, file_sha256, pages) values
  ('c7330000-0000-4000-a000-000000000001', 'c8330000-0000-4000-a000-00000000000a', 'Insurance contract', 'insurance',
   'c8330000-0000-4000-a000-00000000000a/templates/c7330000-0000-4000-a000-000000000001.pdf', repeat('a', 64), '[{"w":612,"h":1008}]') $$,
  'an owner adds a template');
select throws_ok($$ insert into contract_templates (company_id, name, storage_path, file_sha256, pages) values
  ('c8330000-0000-4000-a000-00000000000a', 'X', 'c8330000-0000-4000-a000-00000000000b/templates/c7330000-0000-4000-a000-000000000002.pdf',
   repeat('a', 64), '[{"w":1,"h":1}]') $$, '23514', null, 'the file must be in the company''s folder');
select throws_ok($$ update contract_templates set applies_to = 'commercial' $$, '23514', null, 'insurance, retail or all jobs only');
select lives_ok($$ update contract_templates set fields = '[{"id":"a","key":"owner1_signature","page":0,"x":0.1,"y":0.1,"w":0.3,"h":0.05}]' $$,
  'boxes can change before it''s used');

select pg_temp.as_user('2');
select is((select count(*) from contract_templates)::int, 1, 'sales reps read templates');
select pg_temp.as_user('3');
select is((select count(*) from contract_templates)::int, 0, 'crew don''t');
select pg_temp.as_user('4');
select is((select count(*) from contract_templates)::int, 0, 'another company doesn''t');

-- Once used: its PDF can't change (0037: its boxes can), it can be renamed or retired, not deleted.
reset role;
update contract_templates set used_at = now();
set local role authenticated;
select pg_temp.as_user('1');
select lives_ok($$ update contract_templates set fields = '[]' $$, 'a used template''s boxes can still change');
select throws_ok($$ update contract_templates set pages = '[{"w":612,"h":792},{"w":612,"h":792}]' $$, 'CT410', null,
  'but not its PDF');
select lives_ok($$ update contract_templates set name = 'Insurance contract 2027', position = 3 $$, 'it can still be renamed and moved');
update contract_templates set used_at = null;
select isnt((select used_at from contract_templates), null, 'and it stays used');
select throws_ok($$ delete from contract_templates $$, 'CT410', null, 'it can''t be deleted');
select lives_ok($$ update contract_templates set retired_at = now() $$, 'it can be retired');

-- Storage
select is(contract_object_company('c8330000-0000-4000-a000-00000000000a/templates/c7330000-0000-4000-a000-000000000001.pdf'),
  'c8330000-0000-4000-a000-00000000000a'::uuid, 'a template path names its company');
select is(contract_object_company('../etc/passwd'), null, 'anything else names none');
reset role;
select is((select public from storage.buckets where id = 'contracts'), false, 'the bucket is private');

select * from finish();
rollback;
