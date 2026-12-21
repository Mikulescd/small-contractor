-- Phone notices: saved devices, which kinds go to phones, and the hand-off to the push route (0024).
-- Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email, aud, role)
select ('d1000000-0000-4000-a000-00000000000' || n)::uuid, 'pn-' || n || '@test.local', 'authenticated', 'authenticated'
from generate_series(1, 4) n;
insert into companies (id, name) values
  ('d0000000-0000-4000-a000-00000000000a', 'Push Co'), ('d0000000-0000-4000-a000-00000000000b', 'Other Co');
insert into memberships (company_id, user_id, role, full_name) values
  ('d0000000-0000-4000-a000-00000000000a', 'd1000000-0000-4000-a000-000000000001', 'owner', 'Olive'),
  ('d0000000-0000-4000-a000-00000000000a', 'd1000000-0000-4000-a000-000000000002', 'crew', 'Cruz'),
  ('d0000000-0000-4000-a000-00000000000a', 'd1000000-0000-4000-a000-000000000003', 'office', 'Otis'),
  ('d0000000-0000-4000-a000-00000000000b', 'd1000000-0000-4000-a000-000000000004', 'owner', 'Otto');
insert into contacts (id, company_id, first_name) values ('dc000000-0000-4000-a000-00000000000a', 'd0000000-0000-4000-a000-00000000000a', 'Cust');
insert into jobs (id, company_id, contact_id, title) values
  ('de000000-0000-4000-a000-000000000001', 'd0000000-0000-4000-a000-00000000000a', 'dc000000-0000-4000-a000-00000000000a', 'Job 1 – 9 Elm St');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'd1000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
create function pg_temp.notify(n text, p_kind text) returns void language sql as $$
  insert into notifications (company_id, user_id, job_id, kind, title, body) values
    ('d0000000-0000-4000-a000-00000000000a', ('d1000000-0000-4000-a000-00000000000' || n)::uuid,
     'de000000-0000-4000-a000-000000000001', p_kind, 'Job 1 – 9 Elm St', 'Scheduled: Wed, Jan 13, arriving 7:30 AM, Crew A')
$$;
create function pg_temp.queued() returns int language sql as $$
  select count(*)::int from net.http_request_queue where url = 'https://push.test/api/push/send'
$$;

-- ============================================================
-- Devices
-- ============================================================
set local role authenticated;
select pg_temp.as_user('2');
select lives_ok($$ insert into push_subscriptions (company_id, endpoint, p256dh, auth, device) values
  ('d0000000-0000-4000-a000-00000000000a', 'https://push.example/cruz-phone', 'key', 'secret', 'iPhone') $$,
  'people can turn on phone notices for their device');
select is((select user_id from push_subscriptions), 'd1000000-0000-4000-a000-000000000002'::uuid, 'saved as theirs');
select throws_ok($$ insert into push_subscriptions (company_id, user_id, endpoint, p256dh, auth) values
  ('d0000000-0000-4000-a000-00000000000a', 'd1000000-0000-4000-a000-000000000001', 'https://push.example/x', 'key', 'secret') $$,
  '42501', null, 'not for someone else');
select throws_ok($$ insert into push_subscriptions (company_id, endpoint, p256dh, auth) values
  ('d0000000-0000-4000-a000-00000000000b', 'https://push.example/y', 'key', 'secret') $$,
  '42501', null, 'not in another company');
select throws_ok($$ insert into push_subscriptions (company_id, endpoint, p256dh, auth) values
  ('d0000000-0000-4000-a000-00000000000a', 'http://push.example/z', 'key', 'secret') $$,
  '23514', null, 'only secure push addresses');
select pg_temp.as_user('1');
select is((select count(*)::int from push_subscriptions), 0, 'nobody else sees their devices, not even an owner');
with x as (delete from push_subscriptions returning 1) select is(count(*)::int, 0, 'or removes them') from x;
select pg_temp.as_user('2');
with x as (delete from push_subscriptions returning 1) select is(count(*)::int, 1, 'they can turn it off') from x;
insert into push_subscriptions (company_id, endpoint, p256dh, auth) values
  ('d0000000-0000-4000-a000-00000000000a', 'https://push.example/cruz-phone', 'key', 'secret');

-- ============================================================
-- Which kinds go to phones
-- ============================================================
with x as (update companies set push_kinds = array['scheduled'] returning 1) select is(count(*)::int, 0, 'crew cannot change which kinds go to phones') from x;
select pg_temp.as_user('1');
select throws_ok($$ update companies set push_kinds = array['scheduled', 'party'] $$, '23514', null, 'only real kinds');
reset role;
select set_config('request.jwt.claims', '', true);

-- ============================================================
-- The hand-off to the push route
-- ============================================================
delete from vault.secrets where name in ('push_url', 'push_secret'); -- (a local setup, if any)
select pg_temp.notify('2', 'scheduled');
select is(pg_temp.queued(), 0, 'nothing is sent until the push route is set up');

select vault.create_secret('https://push.test/api/push/send', 'push_url');
select vault.create_secret('test-secret', 'push_secret');
select pg_temp.notify('2', 'scheduled');
select is(pg_temp.queued(), 1, 'a notice for someone with a device is handed to the push route');
select is(
  (select convert_from(body, 'UTF8')::jsonb #- '{notice,id}' from net.http_request_queue where url = 'https://push.test/api/push/send'),
  jsonb_build_object(
    'notice', jsonb_build_object('kind', 'scheduled', 'body', 'Scheduled: Wed, Jan 13, arriving 7:30 AM, Crew A'),
    'subscriptions', jsonb_build_array(jsonb_build_object('endpoint', 'https://push.example/cruz-phone',
      'keys', jsonb_build_object('p256dh', 'key', 'auth', 'secret')))),
  'with the notice text (no job name or address) and their devices');
select is((select headers ->> 'Authorization' from net.http_request_queue where url = 'https://push.test/api/push/send'),
  'Bearer test-secret', 'signed with the shared secret');

select pg_temp.notify('3', 'scheduled');
update companies set push_kinds = array['scheduled', 'changed'] where id = 'd0000000-0000-4000-a000-00000000000a';
select pg_temp.notify('2', 'reminder');
select is(pg_temp.queued(), 1, 'people without a device, and kinds the company turned off, are not sent');

select * from finish();
rollback;
