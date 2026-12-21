-- Role permission switches (0010). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('21000000-0000-4000-a000-000000000001', 'rp-owner@test.local',  'authenticated', 'authenticated', now()),
  ('21000000-0000-4000-a000-000000000002', 'rp-admin@test.local',  'authenticated', 'authenticated', now()),
  ('21000000-0000-4000-a000-000000000003', 'rp-office@test.local', 'authenticated', 'authenticated', now()),
  ('22000000-0000-4000-a000-000000000001', 'rp-other@test.local',  'authenticated', 'authenticated', now());
create function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(uuid) to authenticated;

-- Through create_company, the way real companies start.
set local role authenticated;
select pg_temp.as_user('21000000-0000-4000-a000-000000000001');
select lives_ok($$ select public.create_company('Perm Co', 'Owner') $$, 'owner creates a company');
select results_eq($$ select role::text, allowed from role_permissions where permission = 'send_password_reset' order by role $$,
  $$ values ('admin', true), ('crew', false), ('office', false), ('sales', false) $$,
  'new companies start with admins allowed, others not');
select results_eq($$ select role::text, permission, allowed from role_permissions where permission like 'manage%' order by permission, role $$,
  $$ values ('admin', 'manage_credentials', false), ('admin', 'manage_sales', false), ('office', 'manage_sales', false) $$,
  'managing sales settings and credentials starts off');
reset role;
insert into memberships (company_id, user_id, role)
  select id, '21000000-0000-4000-a000-000000000002', 'admin' from companies where name = 'Perm Co';
insert into memberships (company_id, user_id, role)
  select id, '21000000-0000-4000-a000-000000000003', 'office' from companies where name = 'Perm Co';

set local role authenticated;
select pg_temp.as_user('21000000-0000-4000-a000-000000000001'); -- owner
with x as (update role_permissions set allowed = true where role = 'office' and permission = 'send_password_reset' returning 1)
select is(count(*)::int, 1, 'owner can switch a permission on') from x;
select throws_ok($$ update role_permissions set permission = 'made_up' where role = 'office' $$, '23514', null, 'unknown permissions are refused');
select throws_ok($$ update role_permissions set role = 'owner' where role = 'office' $$, '23514', null, 'owners have no switches');
select throws_ok($$ insert into role_permissions (company_id, role, permission) select company_id, 'crew', 'send_password_reset' from role_permissions limit 1 $$,
  '42501', null, 'app users cannot add rows');
with x as (delete from role_permissions returning 1) select is(count(*)::int, 0, 'app users cannot delete rows') from x;

select pg_temp.as_user('21000000-0000-4000-a000-000000000002'); -- admin
select is((select count(*)::int from role_permissions), 16, 'admin sees every switch');
with x as (update role_permissions set allowed = true returning 1) select is(count(*)::int, 0, 'admin cannot change switches') from x;

select pg_temp.as_user('21000000-0000-4000-a000-000000000003'); -- office
select results_eq($$ select distinct role::text from role_permissions $$, $$ values ('office') $$, 'others see only their own role');
with x as (update role_permissions set allowed = true returning 1) select is(count(*)::int, 0, 'office cannot change switches') from x;

select pg_temp.as_user('22000000-0000-4000-a000-000000000001'); -- not in the company
select is((select count(*)::int from role_permissions), 0, 'outsiders see nothing');
reset role;
select is((select count(*)::int from companies c where (select count(*) from role_permissions r where r.company_id = c.id) <> 16), 0,
  'every company has its switches');

select * from finish();
rollback;
