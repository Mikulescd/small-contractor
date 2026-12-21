-- The "manage sales settings" and "manage credentials" switches (0026). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email, aud, role)
select ('a6000000-0000-4000-a000-00000000000' || n)::uuid, 'ms-' || n || '@test.local', 'authenticated', 'authenticated'
from generate_series(1, 6) n;
insert into companies (id, name) values ('a7000000-0000-4000-a000-00000000000a', 'Switch Co'), ('a7000000-0000-4000-a000-00000000000b', 'Other Co');
insert into memberships (company_id, user_id, role, full_name) values
  ('a7000000-0000-4000-a000-00000000000a', 'a6000000-0000-4000-a000-000000000001', 'owner', 'Olive'),
  ('a7000000-0000-4000-a000-00000000000a', 'a6000000-0000-4000-a000-000000000002', 'admin', 'Ada'),
  ('a7000000-0000-4000-a000-00000000000a', 'a6000000-0000-4000-a000-000000000003', 'office', 'Otis'),
  ('a7000000-0000-4000-a000-00000000000a', 'a6000000-0000-4000-a000-000000000004', 'sales', 'Sal'),
  ('a7000000-0000-4000-a000-00000000000b', 'a6000000-0000-4000-a000-000000000005', 'owner', 'Otto');
insert into sales_tiers (id, company_id, name, rate_bp) values
  ('a8000000-0000-4000-a000-00000000000a', 'a7000000-0000-4000-a000-00000000000a', 'Tier 1', 1000),
  ('a8000000-0000-4000-a000-00000000000b', 'a7000000-0000-4000-a000-00000000000b', 'Theirs', 2000);
insert into sales_rep_tiers (company_id, user_id, tier_id) values
  ('a7000000-0000-4000-a000-00000000000a', 'a6000000-0000-4000-a000-000000000004', 'a8000000-0000-4000-a000-00000000000a');
set constraints all immediate;
set constraints all deferred;

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'a6000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
create function pg_temp.save_key() returns text language sql as $$
  select $q$ select public.save_integration_credentials('a7000000-0000-4000-a000-00000000000a', 'docusign', '{}', 'k') $q$
$$;
grant execute on function pg_temp.save_key() to authenticated;

set local role authenticated;
-- Off (the start)
select pg_temp.as_user('2');
select is((select count(*)::int from sales_tiers), 0, 'off: an admin sees no tiers');
select throws_ok(pg_temp.save_key(), '42501', null, 'off: an admin can''t save credentials');
with x as (update role_permissions set allowed = true where permission like 'manage%' returning 1)
select is(count(*)::int, 0, 'an admin can''t switch either one on') from x;
select pg_temp.as_user('3');
select is((select count(*)::int from sales_tiers), 0, 'off: office sees no tiers');
select pg_temp.as_user('1');
select throws_ok($$ update role_permissions set role = 'office' where permission = 'manage_credentials' $$, '23514', null, 'credentials have no switch for office');
select throws_ok($$ update role_permissions set role = 'crew' where permission = 'manage_sales' and role = 'office' $$, '23514', null, 'sales settings have none for crew');

-- Sales on for admins only
with x as (update role_permissions set allowed = true where permission = 'manage_sales' and role = 'admin' returning 1)
select is(count(*)::int, 1, 'an owner switches it on for admins') from x;
select pg_temp.as_user('3');
select is((select count(*)::int from sales_tiers), 0, 'each role has its own switch: office is still off');
select pg_temp.as_user('2');
select is((select array_agg(name) from sales_tiers), array['Tier 1'], 'on: an admin sees this company''s tiers only');
select lives_ok($$ insert into sales_tiers (id, company_id, name, rate_bp) values
  ('a8000000-0000-4000-a000-00000000000c', 'a7000000-0000-4000-a000-00000000000a', 'Tier 2', 1500) $$, 'adds one');
select throws_ok($$ insert into sales_tiers (company_id, name, rate_bp) values ('a7000000-0000-4000-a000-00000000000b', 'X', 1) $$, '42501', null, 'not in another company');
select throws_ok(pg_temp.save_key(), '42501', null, 'and still can''t touch credentials');

-- Sales on for office
select pg_temp.as_user('1');
update role_permissions set allowed = true where permission = 'manage_sales' and role = 'office';
select pg_temp.as_user('3');
with x as (update sales_rep_tiers set tier_id = 'a8000000-0000-4000-a000-00000000000c' returning 1) select is(count(*)::int, 1, 'on: office moves a rep to another tier') from x;
select lives_ok($$ insert into sales_settings (company_id, reps_see_tier) values ('a7000000-0000-4000-a000-00000000000a', false) $$, 'and changes what reps see');
select lives_ok($$ update sales_tiers set retired_at = now() where name = 'Tier 1' $$, 'and retires a tier');
select throws_ok($$ update sales_tiers set retired_at = now() where name = 'Tier 2' $$, 'ST409', null, 'under the same rules as owners');

-- Everyone who can choose a tier is asked to
reset role;
select set_config('request.jwt.claims', '', true); -- the person making a change isn't told about it
insert into memberships (company_id, user_id, role, full_name) values ('a7000000-0000-4000-a000-00000000000a', 'a6000000-0000-4000-a000-000000000006', 'sales', 'Sue');
set constraints all immediate;
set constraints all deferred;
select is((select array_agg(m.full_name order by m.full_name) from notifications n join memberships m on m.user_id = n.user_id where n.kind = 'choose_tier'
             and n.company_id = 'a7000000-0000-4000-a000-00000000000a'),
  array['Ada', 'Olive', 'Otis'], 'owners and the allowed roles are asked to choose a tier');

-- Credentials
set local role authenticated;
select pg_temp.as_user('1');
update role_permissions set allowed = true where permission = 'manage_credentials';
update role_permissions set allowed = false where permission = 'manage_sales';
select pg_temp.as_user('2');
select is((select count(*)::int from sales_tiers), 0, 'switching sales off again takes it away');
select lives_ok(pg_temp.save_key(), 'on: an admin saves credentials');
select is((select count(*)::int from integration_credentials), 1, 'and sees they''re saved');
select throws_ok($$ select decrypted_secret from vault.decrypted_secrets $$, '42501', null, 'but can''t read the secret');
select throws_ok($$ select public.save_integration_credentials('a7000000-0000-4000-a000-00000000000b', 'docusign', '{}', 'k') $$, '42501', null, 'or save for another company');
select pg_temp.as_user('3');
select throws_ok(pg_temp.save_key(), '42501', null, 'office can''t save credentials');
with x as (delete from integration_credentials returning 1) select is(count(*)::int, 0, 'or remove them') from x;
select pg_temp.as_user('2');
with x as (delete from integration_credentials returning 1) select is(count(*)::int, 1, 'an allowed admin can remove them') from x;

select * from finish();
rollback;
