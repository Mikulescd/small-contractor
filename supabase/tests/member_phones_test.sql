-- Teammates can't share a phone number (0019). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, aud, role, email_confirmed_at, raw_user_meta_data) values
  ('91000000-0000-4000-a000-000000000001', 'mp-owner@test.local', 'authenticated', 'authenticated', now(), '{}'),
  ('91000000-0000-4000-a000-000000000002', 'mp-crew@test.local', 'authenticated', 'authenticated', now(), '{}'),
  ('91000000-0000-4000-a000-000000000003', 'mp-join@test.local', 'authenticated', 'authenticated', now(), '{"full_name":"Jo Join"}'),
  ('91000000-0000-4000-a000-000000000004', 'mp-old@test.local', 'authenticated', 'authenticated', now(), '{}'),
  ('92000000-0000-4000-a000-000000000001', 'mp-other@test.local', 'authenticated', 'authenticated', now(), '{}');
insert into companies (id, name) values ('90000000-0000-4000-a000-00000000000a', 'Phones A'), ('90000000-0000-4000-a000-00000000000b', 'Phones B');
insert into memberships (company_id, user_id, role, phone) values
  ('90000000-0000-4000-a000-00000000000a', '91000000-0000-4000-a000-000000000001', 'owner', '(555) 000-0001'),
  ('90000000-0000-4000-a000-00000000000a', '91000000-0000-4000-a000-000000000002', 'crew', null),
  ('90000000-0000-4000-a000-00000000000b', '92000000-0000-4000-a000-000000000001', 'owner', null);
update memberships set email = 'mp-crew@test.local' where user_id = '91000000-0000-4000-a000-000000000002';
-- A duplicate from before this rule.
alter table memberships disable trigger memberships_phone_guard;
insert into memberships (company_id, user_id, role, phone) values
  ('90000000-0000-4000-a000-00000000000a', '91000000-0000-4000-a000-000000000004', 'sales', '5550000001');
set constraints all immediate; -- the sales tier check (0025) waits until commit otherwise
alter table memberships enable trigger memberships_phone_guard;
insert into invitations (id, company_id, email, role, token_hash, phone) values
  ('9b000000-0000-4000-a000-000000000001', '90000000-0000-4000-a000-00000000000a', 'mp-join@test.local', 'crew', encode(sha256('mp1'), 'hex'), '555 000 0001');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
set local role authenticated;

select pg_temp.as_user('91000000-0000-4000-a000-000000000002');
select throws_ok($$ update memberships set phone = '+1 555.000.0001' where user_id = '91000000-0000-4000-a000-000000000002' $$,
  'TM409', null, 'crew can''t take a teammate''s number, however it''s typed');

select pg_temp.as_user('91000000-0000-4000-a000-000000000001');
select throws_ok($$ update memberships set phone = '5550000001' where user_id = '91000000-0000-4000-a000-000000000002' $$,
  'TM409', null, 'nor can the owner give it to them');
select lives_ok($$ update memberships set phone = '5550000002' where user_id = '91000000-0000-4000-a000-000000000002' $$, 'a free number is fine');
select lives_ok($$ update memberships set phone = '555-000-0002' where user_id = '91000000-0000-4000-a000-000000000002' $$, 'so is retyping your own');
select lives_ok($$ update memberships set phone = null where user_id = '91000000-0000-4000-a000-000000000002' $$, 'and removing it');
select lives_ok($$ update memberships set role = 'office', phone = phone where user_id = '91000000-0000-4000-a000-000000000004' $$,
  'an older duplicate doesn''t block other changes');
select is((select phone from memberships where user_id = '91000000-0000-4000-a000-000000000004'), '5550000001', 'and stays as it was');

select pg_temp.as_user('92000000-0000-4000-a000-000000000001');
select lives_ok($$ update memberships set phone = '5550000001' where user_id = '92000000-0000-4000-a000-000000000001' $$,
  'another company can have the same number');

select pg_temp.as_user('91000000-0000-4000-a000-000000000003');
select lives_ok($$ select public.accept_invitation('9b000000-0000-4000-a000-000000000001') $$, 'an invite whose number is taken still works');
select is((select coalesce(phone, 'none') from memberships where user_id = '91000000-0000-4000-a000-000000000003'), 'none', 'but they join without it');

select pg_temp.as_user('91000000-0000-4000-a000-000000000001');
select throws_ok($$ insert into invitations (company_id, email, role, token_hash) values
  ('90000000-0000-4000-a000-00000000000a', 'mp-crew@test.local', 'crew', encode(sha256('mp2'), 'hex')) $$,
  'IV409', null, 'a teammate''s email can''t be invited again');

select * from finish();
rollback;
