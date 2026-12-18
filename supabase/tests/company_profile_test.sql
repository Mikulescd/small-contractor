-- Company profile and logo storage (0012). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);
select set_config('storage.allow_delete_query', 'true', true); -- as the Storage API does

insert into auth.users (id, email, aud, role) values
  ('41000000-0000-4000-a000-000000000001', 'cp-owner@test.local', 'authenticated', 'authenticated'),
  ('41000000-0000-4000-a000-000000000002', 'cp-admin@test.local', 'authenticated', 'authenticated'),
  ('41000000-0000-4000-a000-000000000003', 'cp-sales@test.local', 'authenticated', 'authenticated'),
  ('42000000-0000-4000-a000-000000000001', 'cp-other@test.local', 'authenticated', 'authenticated');
insert into companies (id, name) values
  ('40000000-0000-4000-a000-00000000000a', 'Profile A'), ('40000000-0000-4000-a000-00000000000b', 'Profile B');
insert into memberships (company_id, user_id, role) values
  ('40000000-0000-4000-a000-00000000000a', '41000000-0000-4000-a000-000000000001', 'owner'),
  ('40000000-0000-4000-a000-00000000000a', '41000000-0000-4000-a000-000000000002', 'admin'),
  ('40000000-0000-4000-a000-00000000000a', '41000000-0000-4000-a000-000000000003', 'sales'),
  ('40000000-0000-4000-a000-00000000000b', '42000000-0000-4000-a000-000000000001', 'owner');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;

select is((select public from storage.buckets where id = 'company-logos'), false, 'the logo bucket is private');

set local role authenticated;
select pg_temp.as_user('41000000-0000-4000-a000-000000000002'); -- admin
select lives_ok($$ insert into storage.objects (bucket_id, name) values
  ('company-logos', '40000000-0000-4000-a000-00000000000a/4f000000-0000-4000-a000-000000000001.png') $$, 'admin can upload a logo');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('company-logos', '40000000-0000-4000-a000-00000000000b/4f000000-0000-4000-a000-000000000001.png') $$,
  '42501', null, 'but not into another company');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('company-logos', '40000000-0000-4000-a000-00000000000a/../4f000000-0000-4000-a000-000000000001.png') $$,
  '42501', null, 'or at an odd path');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('company-logos', '40000000-0000-4000-a000-00000000000a/4f000000-0000-4000-a000-000000000001.svg') $$,
  '42501', null, 'or as an SVG');
-- No WHERE: only the policies decide which rows are touched.
with x as (update companies set name = 'Renamed A', phone = '5551234567', email = 'office@a.example',
  logo_path = '40000000-0000-4000-a000-00000000000a/4f000000-0000-4000-a000-000000000001.png' returning 1)
select is(count(*)::int, 1, 'admin can update only their own company') from x;
select throws_ok($$ update companies set logo_path = '40000000-0000-4000-a000-00000000000b/4f000000-0000-4000-a000-000000000001.png' $$,
  '23514', null, 'a company cannot use another company''s logo');
select throws_ok($$ update companies set name = '  ' $$, '23514', null, 'the name cannot be blank');

select pg_temp.as_user('41000000-0000-4000-a000-000000000003'); -- sales
select is((select count(*)::int from storage.objects where bucket_id = 'company-logos'), 1, 'teammates can see the logo');
with x as (update companies set name = 'nope' returning 1) select is(count(*)::int, 0, 'sales cannot edit the profile') from x;
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('company-logos', '40000000-0000-4000-a000-00000000000a/4f000000-0000-4000-a000-000000000002.png') $$,
  '42501', null, 'sales cannot upload a logo');
with x as (delete from storage.objects where bucket_id = 'company-logos' returning 1)
select is(count(*)::int, 0, 'sales cannot delete the logo') from x;

select pg_temp.as_user('42000000-0000-4000-a000-000000000001'); -- other company
select is((select count(*)::int from storage.objects where bucket_id = 'company-logos'), 0, 'other companies cannot see the logo');
with x as (delete from storage.objects where bucket_id = 'company-logos' returning 1)
select is(count(*)::int, 0, 'or delete it') from x;

select pg_temp.as_user('41000000-0000-4000-a000-000000000001'); -- owner
select is((select name from companies), 'Renamed A', 'owner sees the new name');
with x as (delete from storage.objects where bucket_id = 'company-logos' returning 1)
select is(count(*)::int, 1, 'owner can delete the logo') from x;

select * from finish();
rollback;
