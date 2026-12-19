-- Crew people without a login accepting an invite (0018). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into auth.users (id, email, aud, role, email_confirmed_at, raw_user_meta_data) values
  ('81000000-0000-4000-a000-000000000001', 'wl-owner@test.local', 'authenticated', 'authenticated', now(), '{}'),
  ('81000000-0000-4000-a000-000000000002', 'wl-linked@test.local', 'authenticated', 'authenticated', now(), '{"full_name":"L. Signup"}'),
  ('81000000-0000-4000-a000-000000000003', 'wl-mail@test.local', 'authenticated', 'authenticated', now(), '{}'),
  ('81000000-0000-4000-a000-000000000004', 'wl-phone@test.local', 'authenticated', 'authenticated', now(), '{}'),
  ('81000000-0000-4000-a000-000000000005', 'wl-shared@test.local', 'authenticated', 'authenticated', now(), '{"full_name":"Shared Phone"}'),
  ('81000000-0000-4000-a000-000000000006', 'wl-none@test.local', 'authenticated', 'authenticated', now(), '{"full_name":"Nora None","phone":"5550000001"}'),
  ('82000000-0000-4000-a000-000000000001', 'wl-other@test.local', 'authenticated', 'authenticated', now(), '{}');
insert into companies (id, name) values ('80000000-0000-4000-a000-00000000000a', 'Swap A'), ('80000000-0000-4000-a000-00000000000b', 'Swap B');
update companies set worker_leaders_allowed = true where id = '80000000-0000-4000-a000-00000000000a';
insert into memberships (company_id, user_id, role) values
  ('80000000-0000-4000-a000-00000000000a', '81000000-0000-4000-a000-000000000001', 'owner'),
  ('80000000-0000-4000-a000-00000000000b', '82000000-0000-4000-a000-000000000001', 'owner');
insert into contacts (id, company_id, first_name) values ('8c000000-0000-4000-a000-00000000000a', '80000000-0000-4000-a000-00000000000a', 'Cust');
insert into jobs (id, company_id, contact_id, title) values ('8e000000-0000-4000-a000-00000000000a', '80000000-0000-4000-a000-00000000000a', '8c000000-0000-4000-a000-00000000000a', 'Crew job');
insert into crews (id, company_id, name) values
  ('8f000000-0000-4000-a000-000000000001', '80000000-0000-4000-a000-00000000000a', 'Crew 1'),
  ('8f000000-0000-4000-a000-000000000002', '80000000-0000-4000-a000-00000000000a', 'Crew 2');
insert into job_crews (job_id, crew_id, company_id) values
  ('8e000000-0000-4000-a000-00000000000a', '8f000000-0000-4000-a000-000000000001', '80000000-0000-4000-a000-00000000000a');
insert into crew_workers (id, company_id, name, phone, email) values
  ('8a000000-0000-4000-a000-000000000001', '80000000-0000-4000-a000-00000000000a', 'Linked Lee', '555 000 0001', 'old-address@test.local'),
  ('8a000000-0000-4000-a000-000000000002', '80000000-0000-4000-a000-00000000000a', 'Mail Max', null, 'wl-mail@test.local'),
  ('8a000000-0000-4000-a000-000000000003', '80000000-0000-4000-a000-00000000000a', 'Phone Pia', '+1 (555) 000-0003', null),
  ('8a000000-0000-4000-a000-000000000004', '80000000-0000-4000-a000-00000000000a', 'Share One', '5550000004', null),
  ('8a000000-0000-4000-a000-000000000005', '80000000-0000-4000-a000-00000000000a', 'Share Two', '555-000-0004', null),
  ('8a000000-0000-4000-a000-00000000000b', '80000000-0000-4000-a000-00000000000b', 'Other Co', '5550000003', 'wl-mail@test.local');
insert into crew_worker_members (crew_id, worker_id, company_id)
  select c.id, w.id, c.company_id from crews c join crew_workers w on w.company_id = c.company_id
  where c.company_id = '80000000-0000-4000-a000-00000000000a';
update crews set leader_worker_id = '8a000000-0000-4000-a000-000000000001' where id = '8f000000-0000-4000-a000-000000000001';

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;

select is(public.phone_key('+1 (555) 000-0003'), '5550000003', 'phone numbers compare as digits without the leading 1');
select is(public.phone_key('12'), null, 'too few digits match nothing');

set local role authenticated;
select pg_temp.as_user('81000000-0000-4000-a000-000000000001');
select lives_ok($$ insert into invitations (id, company_id, email, role, token_hash, phone, crew_worker_id) values
  ('8b000000-0000-4000-a000-000000000002', '80000000-0000-4000-a000-00000000000a', 'wl-linked@test.local', 'crew',  encode(sha256('wl2'), 'hex'), null, '8a000000-0000-4000-a000-000000000001'),
  ('8b000000-0000-4000-a000-000000000003', '80000000-0000-4000-a000-00000000000a', 'wl-mail@test.local',   'sales', encode(sha256('wl3'), 'hex'), '5559999999', null),
  ('8b000000-0000-4000-a000-000000000004', '80000000-0000-4000-a000-00000000000a', 'wl-phone@test.local',  'crew',  encode(sha256('wl4'), 'hex'), '555.000.0003', null),
  ('8b000000-0000-4000-a000-000000000005', '80000000-0000-4000-a000-00000000000a', 'wl-shared@test.local', 'crew',  encode(sha256('wl5'), 'hex'), '5550000004', null),
  ('8b000000-0000-4000-a000-000000000006', '80000000-0000-4000-a000-00000000000a', 'wl-none@test.local',   'crew',  encode(sha256('wl6'), 'hex'), null, null) $$,
  'an owner can invite with a phone, or from a crew entry');
select throws_ok($$ insert into invitations (company_id, email, role, token_hash, crew_worker_id) values
  ('80000000-0000-4000-a000-00000000000a', 'x@test.local', 'crew', encode(sha256('wlx'), 'hex'), '8a000000-0000-4000-a000-00000000000b') $$,
  '23503', null, 'not from another company''s entry');
select is((select array_agg(worker_name || ' ' || matches order by invitation_id) from public.invite_crew_workers('80000000-0000-4000-a000-00000000000a')),
  array['Linked Lee 1', 'Mail Max 1', 'Phone Pia 1', 'Share One 2'], 'the invite list says who each invite replaces');
select is((select count(*)::int from public.invite_crew_workers('80000000-0000-4000-a000-00000000000b')), 0, 'nothing about another company');

-- Linked invite
select pg_temp.as_user('81000000-0000-4000-a000-000000000002');
select lives_ok($$ select public.accept_invitation('8b000000-0000-4000-a000-000000000002') $$, 'the linked person joins');
select is((select full_name || '|' || phone || '|' || role from memberships where user_id = '81000000-0000-4000-a000-000000000002'),
  'Linked Lee|555 000 0001|crew', 'their name and phone carry over');
select is((select count(*)::int from crew_members where user_id = '81000000-0000-4000-a000-000000000002'), 2, 'they are on the same crews');
select is((select leader_user_id from crews where name = 'Crew 1'), '81000000-0000-4000-a000-000000000002'::uuid, 'and still lead');
select is((select count(*)::int from crew_workers where name = 'Linked Lee'), 0, 'the old entry is gone');
select is((select array_agg(title) from jobs), array['Crew job'], 'and they see the crew''s job');

-- Email match
select pg_temp.as_user('81000000-0000-4000-a000-000000000003');
select public.accept_invitation('8b000000-0000-4000-a000-000000000003');
select is((select full_name || '|' || phone || '|' || role from memberships where user_id = '81000000-0000-4000-a000-000000000003'),
  'Mail Max|5559999999|sales', 'email match: swapped, with the invite''s role and phone');
select is((select count(*)::int from crew_members where user_id = '81000000-0000-4000-a000-000000000003'), 2, 'and on the crews');

-- Phone match
select pg_temp.as_user('81000000-0000-4000-a000-000000000004');
select public.accept_invitation('8b000000-0000-4000-a000-000000000004');
select is((select full_name from memberships where user_id = '81000000-0000-4000-a000-000000000004'), 'Phone Pia', 'phone match: swapped');
select is((select count(*)::int from crew_members where user_id = '81000000-0000-4000-a000-000000000004'), 2, 'and on the crews');

-- Two people share the phone: nobody is swapped
select pg_temp.as_user('81000000-0000-4000-a000-000000000005');
select lives_ok($$ select public.accept_invitation('8b000000-0000-4000-a000-000000000005') $$, 'an unclear match still joins');
select is((select full_name from memberships where user_id = '81000000-0000-4000-a000-000000000005'), 'Shared Phone', 'under their own name');
select is((select count(*)::int from crew_members where user_id = '81000000-0000-4000-a000-000000000005'), 0, 'on no crew');
select is((select count(*)::int from crew_workers where name like 'Share %'), 2, 'and both entries stay');

-- A phone typed at sign-up is not matched
select pg_temp.as_user('81000000-0000-4000-a000-000000000006');
select public.accept_invitation('8b000000-0000-4000-a000-000000000006');
select is((select count(*)::int from crew_members where user_id = '81000000-0000-4000-a000-000000000006'), 0, 'sign-up details never match an entry');
select is((select phone from memberships where user_id = '81000000-0000-4000-a000-000000000006'), null, 'and no phone is invented');

reset role;
select is((select count(*)::int from crew_workers where company_id = '80000000-0000-4000-a000-00000000000b'), 1, 'another company''s matching entry is untouched');
select is((select count(*)::int from invitations where company_id = '80000000-0000-4000-a000-00000000000a'), 0, 'the invites are used up');

-- Deleting an entry keeps the invite
insert into invitations (company_id, email, role, token_hash, crew_worker_id) values
  ('80000000-0000-4000-a000-00000000000a', 'later@test.local', 'crew', encode(sha256('wl9'), 'hex'), '8a000000-0000-4000-a000-000000000004');
delete from crew_workers where id = '8a000000-0000-4000-a000-000000000004';
select is((select crew_worker_id from invitations where email = 'later@test.local'), null, 'deleting the entry unlinks the invite');
set local role anon;
select throws_ok($$ select * from public.invite_crew_workers('80000000-0000-4000-a000-00000000000a') $$, '42501', null, 'signed-out visitors cannot look up matches');

select * from finish();
rollback;
