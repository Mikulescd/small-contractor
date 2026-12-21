-- Sales tiers: who sees them, the rules on using them, invites, and the "choose a tier" notice (0025).
-- Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

insert into auth.users (id, email, email_confirmed_at, aud, role)
select ('c1000000-0000-4000-a000-00000000000' || n)::uuid, 'st-' || n || '@test.local', now(), 'authenticated', 'authenticated'
from generate_series(1, 7) n;
insert into companies (id, name) values
  ('c0000000-0000-4000-a000-00000000000a', 'Tier Co'), ('c0000000-0000-4000-a000-00000000000b', 'Other Co');
insert into memberships (company_id, user_id, role, full_name) values
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000001', 'owner', 'Olive'),
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000002', 'admin', 'Ada'),
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000003', 'sales', 'Sal'),
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000004', 'sales', 'Sue'),
  ('c0000000-0000-4000-a000-00000000000b', 'c1000000-0000-4000-a000-000000000005', 'owner', 'Otto');
set constraints all immediate;
set constraints all deferred;

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'c1000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
-- Owner Olive's open "choose a tier" notices.
create function pg_temp.asked() returns text[] language sql security definer as $$
  select coalesce(array_agg(title order by title), '{}') from public.notifications
  where kind = 'choose_tier' and user_id = 'c1000000-0000-4000-a000-000000000001'
$$;

select is(pg_temp.asked(), '{}'::text[], 'a company without tiers isn''t asked to choose any');

-- ============================================================
-- Owners set up tiers
-- ============================================================
set local role authenticated;
select pg_temp.as_user('1');
select lives_ok($$ insert into sales_tiers (id, company_id, name, rate_bp) values
  ('c2000000-0000-4000-a000-000000000001', 'c0000000-0000-4000-a000-00000000000a', 'Tier 1', 1000),
  ('c2000000-0000-4000-a000-000000000002', 'c0000000-0000-4000-a000-00000000000a', 'Tier 2', 1250),
  ('c2000000-0000-4000-a000-000000000003', 'c0000000-0000-4000-a000-00000000000a', 'Spare', 500) $$, 'an owner adds tiers');
select throws_ok($$ insert into sales_tiers (company_id, name, rate_bp) values ('c0000000-0000-4000-a000-00000000000a', 'tier 1', 900) $$,
  '23505', null, 'two tiers can''t share a name');
select throws_ok($$ insert into sales_tiers (company_id, name, rate_bp) values ('c0000000-0000-4000-a000-00000000000a', 'Zero', 0) $$,
  '23514', null, 'a rate must be above 0');
select throws_ok($$ insert into sales_tiers (company_id, name, rate_bp) values ('c0000000-0000-4000-a000-00000000000a', 'Lots', 10001) $$,
  '23514', null, 'and at most 100%');
select throws_ok($$ insert into sales_tiers (company_id, name, rate_bp) values ('c0000000-0000-4000-a000-00000000000b', 'Sneaky', 100) $$,
  '42501', null, 'not in another company');

select lives_ok($$ insert into sales_rep_tiers (company_id, user_id, tier_id) values
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000003', 'c2000000-0000-4000-a000-000000000001'),
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000004', 'c2000000-0000-4000-a000-000000000002') $$, 'and gives them to reps');
select throws_ok($$ insert into sales_rep_tiers (company_id, user_id, tier_id) values
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000002', 'c2000000-0000-4000-a000-000000000001') $$,
  'ST422', null, 'only sales reps have a tier');

-- ============================================================
-- Reps see their own, admins nothing
-- ============================================================
select pg_temp.as_user('3');
select is((select array_agg(name) from sales_tiers), array['Tier 1'], 'a rep sees only their own tier');
select is((select count(*)::int from sales_rep_tiers), 1, 'and not who else has one');
with x as (update sales_rep_tiers set tier_id = 'c2000000-0000-4000-a000-000000000002' returning 1) select is(count(*)::int, 0, 'a rep can''t change their tier') from x;
with x as (update sales_tiers set rate_bp = 9000 returning 1) select is(count(*)::int, 0, 'or its rate') from x;
select throws_ok($$ insert into sales_settings (company_id) values ('c0000000-0000-4000-a000-00000000000a') $$, '42501', null, 'or the settings');
select pg_temp.as_user('2');
select is((select count(*)::int from sales_tiers) + (select count(*)::int from sales_rep_tiers), 0, 'admins see no tiers or rates');
select throws_ok($$ insert into sales_tiers (company_id, name, rate_bp) values ('c0000000-0000-4000-a000-00000000000a', 'Mine', 100) $$, '42501', null, 'and can''t add any');
select pg_temp.as_user('1');
insert into sales_settings (company_id, reps_see_tier) values ('c0000000-0000-4000-a000-00000000000a', false);
select pg_temp.as_user('3');
select is((select count(*)::int from sales_tiers) + (select count(*)::int from sales_rep_tiers), 0, 'switched off: a rep doesn''t see their own either');
select ok(not public.sales_reps_see_tier('c0000000-0000-4000-a000-00000000000b'), 'and learns nothing about another company''s switch');

-- ============================================================
-- Retiring and deleting
-- ============================================================
select pg_temp.as_user('1');
select throws_ok($$ update sales_tiers set retired_at = now() where name = 'Tier 1' $$, 'ST409', null, 'a tier someone is on can''t be retired');
select lives_ok($$ update sales_rep_tiers set tier_id = 'c2000000-0000-4000-a000-000000000002' where user_id = 'c1000000-0000-4000-a000-000000000003' $$, 'an owner moves a rep to another tier');
select throws_ok($$ delete from sales_tiers where name = 'Tier 1' $$, 'ST410', null, 'a used tier can''t be deleted');
update sales_tiers set used_at = null where name = 'Tier 1';
select ok((select used_at is not null from sales_tiers where name = 'Tier 1'), 'and "used" can''t be cleared to get around that');
select lives_ok($$ update sales_tiers set retired_at = now() where name = 'Tier 1' $$, 'but it can be retired once nobody is on it');
select throws_ok($$ update sales_rep_tiers set tier_id = 'c2000000-0000-4000-a000-000000000001' where user_id = 'c1000000-0000-4000-a000-000000000003' $$,
  'ST423', null, 'nobody can be put on a retired tier');
select lives_ok($$ delete from sales_tiers where name = 'Spare' $$, 'a tier nobody ever had can be deleted');

-- ============================================================
-- Invites carry the tier
-- ============================================================
insert into invitations (id, company_id, email, role, token_hash) values
  ('c3000000-0000-4000-a000-000000000006', 'c0000000-0000-4000-a000-00000000000a', 'st-6@test.local', 'sales', repeat('6', 64)),
  ('c3000000-0000-4000-a000-000000000007', 'c0000000-0000-4000-a000-00000000000a', 'st-7@test.local', 'sales', repeat('7', 64)),
  ('c3000000-0000-4000-a000-000000000008', 'c0000000-0000-4000-a000-00000000000a', 'st-8@test.local', 'crew', repeat('8', 64));
select lives_ok($$ insert into invitation_sales_tiers (invitation_id, company_id, tier_id) values
  ('c3000000-0000-4000-a000-000000000006', 'c0000000-0000-4000-a000-00000000000a', 'c2000000-0000-4000-a000-000000000002') $$, 'an owner picks the tier on an invite');
select throws_ok($$ insert into invitation_sales_tiers (invitation_id, company_id, tier_id) values
  ('c3000000-0000-4000-a000-000000000008', 'c0000000-0000-4000-a000-00000000000a', 'c2000000-0000-4000-a000-000000000002') $$, 'ST422', null, 'only on sales invites');
select pg_temp.as_user('2');
select is((select count(*)::int from invitations), 3, 'an admin sees the invites');
select is((select count(*)::int from invitation_sales_tiers), 0, 'but not the tier on them');

select pg_temp.as_user('6');
select accept_invitation('c3000000-0000-4000-a000-000000000006');
set constraints all immediate;
set constraints all deferred;
select pg_temp.as_user('1');
select is((select tier_id from sales_rep_tiers where user_id = 'c1000000-0000-4000-a000-000000000006'),
  'c2000000-0000-4000-a000-000000000002'::uuid, 'joining puts them on the invite''s tier');
select is(pg_temp.asked(), '{}'::text[], 'so nobody is asked to choose');

select pg_temp.as_user('7');
select accept_invitation('c3000000-0000-4000-a000-000000000007');
set constraints all immediate;
set constraints all deferred;
select pg_temp.as_user('1');
select is(pg_temp.asked(), array['st-7@test.local'], 'joining without a tier asks the owner to choose');
select is((select count(*)::int from notifications where kind = 'choose_tier' and body like '%st-7%'), 0, 'the phone text doesn''t name them');
insert into sales_rep_tiers (company_id, user_id, tier_id) values
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000007', 'c2000000-0000-4000-a000-000000000002');
select is(pg_temp.asked(), '{}'::text[], 'choosing one clears the notice');

-- ============================================================
-- Role changes (by an admin, who can't see tiers)
-- ============================================================
select pg_temp.as_user('2');
update memberships set role = 'office' where user_id = 'c1000000-0000-4000-a000-000000000004';
set constraints all immediate;
set constraints all deferred;
select pg_temp.as_user('1');
select is((select count(*)::int from sales_rep_tiers where user_id = 'c1000000-0000-4000-a000-000000000004'), 0, 'leaving sales drops the tier');
select pg_temp.as_user('2');
update memberships set role = 'sales' where user_id = 'c1000000-0000-4000-a000-000000000004';
set constraints all immediate;
set constraints all deferred;
select is(pg_temp.asked(), array['Sue'], 'coming back to sales asks the owner to choose again');
delete from memberships where user_id = 'c1000000-0000-4000-a000-000000000004';
select is(pg_temp.asked(), '{}'::text[], 'removing them clears the notice');

select pg_temp.as_user('1');
insert into invitations (id, company_id, email, role, token_hash) values
  ('c3000000-0000-4000-a000-000000000009', 'c0000000-0000-4000-a000-00000000000a', 'st-9@test.local', 'sales', repeat('9', 64));
insert into invitation_sales_tiers (invitation_id, company_id, tier_id) values
  ('c3000000-0000-4000-a000-000000000009', 'c0000000-0000-4000-a000-00000000000a', 'c2000000-0000-4000-a000-000000000002');
select pg_temp.as_user('2');
update invitations set role = 'crew' where id = 'c3000000-0000-4000-a000-000000000009';
select pg_temp.as_user('1');
select is((select count(*)::int from invitation_sales_tiers), 0, 'changing an invite to another role drops its tier');

reset role;
select throws_ok($$ insert into notifications (company_id, user_id, kind, title, body) values
  ('c0000000-0000-4000-a000-00000000000a', 'c1000000-0000-4000-a000-000000000001', 'reminder', 'x', 'x') $$, '23514', null, 'every other notice still needs a job');
select lives_ok($$ delete from companies where id = 'c0000000-0000-4000-a000-00000000000a' $$, 'deleting the company takes its tiers with it');

select * from finish();
rollback;
