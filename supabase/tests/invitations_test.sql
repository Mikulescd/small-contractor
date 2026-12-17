-- Team invitations (0008). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- ---------- Fixtures (as postgres) ----------
-- Company A: owner, admin, sales. Company B: owner. Plus people who aren't in a company yet.
insert into auth.users (id, email, aud, role, email_confirmed_at, raw_user_meta_data) values
  ('11000000-0000-4000-a000-000000000001', 'inv-owner-a@test.local', 'authenticated', 'authenticated', now(), '{}'),
  ('11000000-0000-4000-a000-000000000002', 'inv-admin-a@test.local', 'authenticated', 'authenticated', now(), '{}'),
  ('11000000-0000-4000-a000-000000000003', 'inv-sales-a@test.local', 'authenticated', 'authenticated', now(), '{}'),
  ('12000000-0000-4000-a000-000000000001', 'inv-owner-b@test.local', 'authenticated', 'authenticated', now(), '{}'),
  ('13000000-0000-4000-a000-000000000001', 'New.Crew@Test.local',    'authenticated', 'authenticated', now(), '{"full_name":"Casey Crew"}'),
  ('13000000-0000-4000-a000-000000000002', 'unconfirmed@test.local', 'authenticated', 'authenticated', null,  '{}'),
  ('13000000-0000-4000-a000-000000000003', 'new-owner@test.local',   'authenticated', 'authenticated', now(), '{}'),
  ('13000000-0000-4000-a000-000000000004', 'late@test.local',        'authenticated', 'authenticated', now(), '{}'),
  ('13000000-0000-4000-a000-000000000005', 'direct@test.local',      'authenticated', 'authenticated', now(), '{}'),
  ('13000000-0000-4000-a000-000000000006', 'solo@test.local',        'authenticated', 'authenticated', now(), '{}');

insert into companies (id, name) values
  ('10000000-0000-4000-a000-00000000000a', 'Invite A Co'),
  ('10000000-0000-4000-a000-00000000000b', 'Invite B Co');
insert into memberships (company_id, user_id, role, email) values
  ('10000000-0000-4000-a000-00000000000a', '11000000-0000-4000-a000-000000000001', 'owner', 'inv-owner-a@test.local'),
  ('10000000-0000-4000-a000-00000000000a', '11000000-0000-4000-a000-000000000002', 'admin', 'inv-admin-a@test.local'),
  ('10000000-0000-4000-a000-00000000000a', '11000000-0000-4000-a000-000000000003', 'sales', 'inv-sales-a@test.local'),
  ('10000000-0000-4000-a000-00000000000b', '12000000-0000-4000-a000-000000000001', 'owner', 'inv-owner-b@test.local');

create function pg_temp.h(t text) returns text language sql as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;
create function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true)
$$;
-- Looks up an invitation id regardless of RLS (the invitee can't see the table).
create function pg_temp.inv(p_email text) returns uuid language sql security definer as $$ select id from public.invitations where email = p_email $$;
grant execute on function pg_temp.h(text), pg_temp.as_user(uuid), pg_temp.inv(text) to authenticated, anon;

-- An invitation that has already expired (inserted as postgres).
insert into invitations (company_id, email, role, token_hash, expires_at)
  values ('10000000-0000-4000-a000-00000000000a', 'late@test.local', 'crew', pg_temp.h('tok-late'), now() - interval '1 minute');

-- ---------- Creating invitations ----------
set local role authenticated;
select pg_temp.as_user('11000000-0000-4000-a000-000000000002'); -- admin A
select lives_ok($$ insert into invitations (company_id, email, role, token_hash)
  values ('10000000-0000-4000-a000-00000000000a', 'new.crew@test.local', 'crew', pg_temp.h('tok-crew')) $$,
  'admin can invite with a role');
select is((select invited_by from invitations where email = 'new.crew@test.local'), '11000000-0000-4000-a000-000000000002'::uuid,
  'invited_by defaults to the inviter');
select throws_ok($$ insert into invitations (company_id, email, role, token_hash)
  values ('10000000-0000-4000-a000-00000000000a', 'new-owner@test.local', 'owner', pg_temp.h('tok-x')) $$,
  '42501', null, 'admin cannot invite an owner');
select throws_ok($$ insert into invitations (company_id, email, role, token_hash)
  values ('10000000-0000-4000-a000-00000000000a', 'inv-sales-a@test.local', 'crew', pg_temp.h('tok-y')) $$,
  'IV409', null, 'cannot invite someone already on the team');
select throws_ok($$ insert into invitations (company_id, email, role, token_hash)
  values ('10000000-0000-4000-a000-00000000000a', 'Mixed@Case.local', 'crew', pg_temp.h('tok-z')) $$,
  '23514', null, 'emails must be stored lowercase');
select throws_ok($$ insert into invitations (company_id, email, role, token_hash)
  values ('10000000-0000-4000-a000-00000000000a', 'new.crew@test.local', 'sales', pg_temp.h('tok-dup')) $$,
  '23505', null, 'one open invitation per email per company');
select throws_ok($$ insert into invitations (company_id, email, role, token_hash)
  values ('10000000-0000-4000-a000-00000000000b', 'x@test.local', 'crew', pg_temp.h('tok-b')) $$,
  '42501', null, 'admin A cannot invite into company B');
select throws_ok($$ update invitations set role = 'owner' where email = 'new.crew@test.local' $$,
  '42501', null, 'admin cannot turn an invite into an owner invite');
select lives_ok($$ update invitations set token_hash = pg_temp.h('tok-crew-2'), expires_at = now() + interval '7 days'
  where email = 'new.crew@test.local' $$, 'admin can issue a new link');
select is((select count(*)::int from public.get_invitation('tok-crew')), 0, 'the old link stops working');

select pg_temp.as_user('11000000-0000-4000-a000-000000000001'); -- owner A
select lives_ok($$ insert into invitations (company_id, email, role, token_hash)
  values ('10000000-0000-4000-a000-00000000000a', 'new-owner@test.local', 'owner', pg_temp.h('tok-owner')) $$,
  'owner can invite an owner');
insert into invitations (company_id, email, role, token_hash) values
  ('10000000-0000-4000-a000-00000000000a', 'unconfirmed@test.local', 'crew', pg_temp.h('tok-unconf')),
  ('10000000-0000-4000-a000-00000000000a', 'inv-owner-b@test.local', 'sales', pg_temp.h('tok-b-owner')),
  ('10000000-0000-4000-a000-00000000000a', 'cancel-me@test.local', 'crew', pg_temp.h('tok-cancel'));

-- ---------- Who can see and manage them ----------
select pg_temp.as_user('11000000-0000-4000-a000-000000000003'); -- sales A
select is((select count(*)::int from invitations), 0, 'sales sees no invitations');
select throws_ok($$ insert into invitations (company_id, email, role, token_hash)
  values ('10000000-0000-4000-a000-00000000000a', 'y@test.local', 'crew', pg_temp.h('tok-s')) $$,
  '42501', null, 'sales cannot invite');
with x as (delete from invitations returning 1) select is(count(*)::int, 0, 'sales cannot cancel invitations') from x;

select pg_temp.as_user('12000000-0000-4000-a000-000000000001'); -- owner B
select is((select count(*)::int from invitations), 0, 'owner B sees none of company A''s invitations');

select pg_temp.as_user('11000000-0000-4000-a000-000000000002'); -- admin A
with x as (delete from invitations where email = 'cancel-me@test.local' returning 1)
select is(count(*)::int, 1, 'admin can cancel an invitation') from x;
reset role;

-- ---------- The invite link ----------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select results_eq($$ select company_name, email, role::text, expired from public.get_invitation('tok-crew-2') $$,
  $$ values ('Invite A Co', 'new.crew@test.local', 'crew', false) $$, 'anyone with the link sees company, email and role');
select is((select expired from public.get_invitation('tok-late')), true, 'an expired link says so');
select is((select count(*)::int from public.get_invitation('not-a-token')), 0, 'an unknown token returns nothing');
select throws_ok($$ select count(*) from invitations $$, '42501', null, 'anon cannot read invitations');
select throws_ok($$ select public.accept_invitation(pg_temp.inv('new.crew@test.local')) $$, '42501', null, 'anon cannot accept');
reset role;

-- ---------- Accepting ----------
set local role authenticated;
select pg_temp.as_user('13000000-0000-4000-a000-000000000001'); -- New.Crew@Test.local (mixed case in auth)
select results_eq($$ select company_name, role::text from public.my_invitations() $$,
  $$ values ('Invite A Co', 'crew') $$, 'my_invitations lists invitations for my email, ignoring case');
select throws_ok($$ select public.accept_invitation(pg_temp.inv('new-owner@test.local')) $$, 'IV403', null,
  'cannot accept an invitation for a different email');
select throws_ok($$ select public.accept_invitation(gen_random_uuid()) $$, 'IV404', null, 'unknown invitation');
select throws_ok($$ select public.create_company('My Own Co', 'Casey') $$, 'IV428', null,
  'someone with an open invitation cannot start their own company');
select is(public.accept_invitation(pg_temp.inv('new.crew@test.local')), '10000000-0000-4000-a000-00000000000a'::uuid,
  'accepting returns the company');
select results_eq($$ select role::text, email, full_name from memberships where user_id = '13000000-0000-4000-a000-000000000001' $$,
  $$ values ('crew', 'New.Crew@Test.local', 'Casey Crew') $$, 'joined with the invited role, email and name');
select is(array(select public.my_company_ids()), array['10000000-0000-4000-a000-00000000000a'::uuid], 'and now belongs to the company');
select is(pg_temp.inv('new.crew@test.local'), null, 'the invitation is used up');

select pg_temp.as_user('13000000-0000-4000-a000-000000000002'); -- unconfirmed
select is((select count(*)::int from public.my_invitations()), 0, 'unconfirmed emails see no invitations');
select throws_ok($$ select public.accept_invitation(pg_temp.inv('unconfirmed@test.local')) $$, 'IV403', null,
  'an unconfirmed email cannot accept');

select pg_temp.as_user('13000000-0000-4000-a000-000000000004'); -- late
select throws_ok($$ select public.accept_invitation(pg_temp.inv('late@test.local')) $$, 'IV410', null, 'expired invitations cannot be accepted');
select lives_ok($$ select public.create_company('Late Co', 'Late') $$, 'an expired invitation no longer stops them starting a company');

select pg_temp.as_user('12000000-0000-4000-a000-000000000001'); -- owner B, already in a company
select throws_ok($$ select public.accept_invitation(pg_temp.inv('inv-owner-b@test.local')) $$, 'IV409', null,
  'someone in another company cannot accept (no company switcher yet)');

select pg_temp.as_user('13000000-0000-4000-a000-000000000003'); -- new owner
select public.accept_invitation(pg_temp.inv('new-owner@test.local'));
select is((select role::text from memberships where user_id = '13000000-0000-4000-a000-000000000003'), 'owner',
  'an owner invitation makes the invitee an owner');

-- ---------- memberships.email is set by trusted code only ----------
select pg_temp.as_user('11000000-0000-4000-a000-000000000003'); -- sales A
select throws_ok($$ update memberships set email = 'spoof@test.local' where user_id = '11000000-0000-4000-a000-000000000003' $$,
  '42501', null, 'members cannot change their stored email');

select pg_temp.as_user('11000000-0000-4000-a000-000000000002'); -- admin A adds someone directly
insert into memberships (company_id, user_id, role, email)
  values ('10000000-0000-4000-a000-00000000000a', '13000000-0000-4000-a000-000000000005', 'sales', 'spoof@test.local');
reset role;
select is((select email from memberships where user_id = '13000000-0000-4000-a000-000000000005'), null,
  'an email typed in by an app user is not stored');

set local role authenticated;
select pg_temp.as_user('13000000-0000-4000-a000-000000000006'); -- solo signs up
select public.create_company('Solo Co', 'Solo');
reset role;
select is((select email from memberships where user_id = '13000000-0000-4000-a000-000000000006'), 'solo@test.local',
  'create_company stores the owner''s email');

select * from finish();
rollback;
