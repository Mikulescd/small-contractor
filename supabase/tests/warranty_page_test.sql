-- Warranty page (0032): the address, versions, storage rules and the public lookup.
-- Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email, email_confirmed_at, aud, role)
select ('c9320000-0000-4000-a000-00000000000' || n)::uuid, 'wp-' || n || '@test.local', now(), 'authenticated', 'authenticated'
from generate_series(1, 3) n;
insert into companies (id, name, phone) values
  ('c8320000-0000-4000-a000-00000000000a', 'Warranty Co', '8015550100'),
  ('c8320000-0000-4000-a000-00000000000b', 'Other Co', null);
insert into memberships (company_id, user_id, role) values
  ('c8320000-0000-4000-a000-00000000000a', 'c9320000-0000-4000-a000-000000000001', 'owner'),
  ('c8320000-0000-4000-a000-00000000000a', 'c9320000-0000-4000-a000-000000000002', 'sales'),
  ('c8320000-0000-4000-a000-00000000000b', 'c9320000-0000-4000-a000-000000000003', 'owner');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'c9320000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;

set local role authenticated;
select pg_temp.as_user('1');

-- ---------- The address ----------
select throws_ok($$ update companies set warranty_slug = 'Bad Name' where id = 'c8320000-0000-4000-a000-00000000000a' $$,
  '23514', null, 'the address is lowercase letters, numbers and dashes');
select throws_ok($$ update companies set warranty_slug = '-abc' where id = 'c8320000-0000-4000-a000-00000000000a' $$,
  '23514', null, 'it can''t start with a dash');
select throws_ok($$ update companies set warranty_slug = 'ab--c' where id = 'c8320000-0000-4000-a000-00000000000a' $$,
  '23514', null, 'no double dashes');
select lives_ok($$ update companies set warranty_slug = 'warranty-co' where id = 'c8320000-0000-4000-a000-00000000000a' $$,
  'an owner chooses the address');
select pg_temp.as_user('3');
select throws_ok($$ update companies set warranty_slug = 'warranty-co' where id = 'c8320000-0000-4000-a000-00000000000b' $$,
  '23505', null, 'another company can''t take the same address');

-- ---------- Versions ----------
select pg_temp.as_user('2');
select throws_ok($$ insert into company_warranties (company_id, storage_path, file_url, created_by, pages) values
  ('c8320000-0000-4000-a000-00000000000a', 'c8320000-0000-4000-a000-00000000000a/c7320000-0000-4000-a000-000000000001.pdf',
   'https://x/1', 'c9320000-0000-4000-a000-000000000002', '[{"w":1,"h":1}]') $$, '42501', null, 'a sales rep can''t upload the warranty');
select pg_temp.as_user('1');
select throws_ok($$ insert into company_warranties (company_id, storage_path, file_url, created_by, pages) values
  ('c8320000-0000-4000-a000-00000000000a', 'c8320000-0000-4000-a000-00000000000b/c7320000-0000-4000-a000-000000000001.pdf',
   'https://x/1', 'c9320000-0000-4000-a000-000000000001', '[{"w":1,"h":1}]') $$, '23514', null, 'the file must be in the company''s folder');

select pg_temp.as_user('1');
select is((select count(*) from warranty_page('warranty-co'))::int, 0, 'no page until a PDF is uploaded');
insert into company_warranties (company_id, storage_path, file_url, created_by, created_at, pages) values
  ('c8320000-0000-4000-a000-00000000000a', 'c8320000-0000-4000-a000-00000000000a/c7320000-0000-4000-a000-000000000001.pdf',
   'https://x/old', 'c9320000-0000-4000-a000-000000000001', now() - interval '1 day', '[{"w":612,"h":792}]'),
  ('c8320000-0000-4000-a000-00000000000a', 'c8320000-0000-4000-a000-00000000000a/c7320000-0000-4000-a000-000000000002.pdf',
   'https://x/new', 'c9320000-0000-4000-a000-000000000001', now(), '[{"w":612,"h":792}]');
update company_warranties set file_url = 'https://x/changed';
select is((select count(*) from company_warranties where file_url = 'https://x/changed')::int, 0, 'versions can''t be changed');
delete from company_warranties;
select is((select count(*) from company_warranties)::int, 2, 'or deleted');

select pg_temp.as_user('2');
select is((select count(*) from company_warranties)::int, 2, 'the team reads the versions');
select pg_temp.as_user('3');
select is((select count(*) from company_warranties)::int, 0, 'another company sees none');

-- ---------- The public page ----------
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true);
select is((select file_url from warranty_page('warranty-co')), 'https://x/new', 'anyone gets the newest PDF');
select is((select company_name || ' ' || phone from warranty_page('WARRANTY-CO')), 'Warranty Co 8015550100',
  'with the company name and phone, ignoring case');
select is((select count(*) from warranty_page('nope'))::int, 0, 'an unknown address finds nothing');
select throws_ok($$ select * from company_warranties $$, '42501', null, 'anonymous visitors can''t read the table');

-- ---------- Storage ----------
reset role;
select is((select public from storage.buckets where id = 'warranties'), false, 'the bucket is private');
select is((select allowed_mime_types from storage.buckets where id = 'warranties'), array['application/pdf'], 'PDFs only');

select * from finish();
rollback;
