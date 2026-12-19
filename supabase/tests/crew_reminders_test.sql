-- Crew reminder times (0016). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email, aud, role) values
  ('61000000-0000-4000-a000-000000000001', 'rm-owner@test.local',  'authenticated', 'authenticated'),
  ('61000000-0000-4000-a000-000000000002', 'rm-admin@test.local',  'authenticated', 'authenticated'),
  ('61000000-0000-4000-a000-000000000003', 'rm-office@test.local', 'authenticated', 'authenticated'),
  ('62000000-0000-4000-a000-000000000001', 'rm-other@test.local',  'authenticated', 'authenticated');
insert into companies (id, name) values
  ('60000000-0000-4000-a000-00000000000a', 'Remind A'), ('60000000-0000-4000-a000-00000000000b', 'Remind B');
insert into memberships (company_id, user_id, role) values
  ('60000000-0000-4000-a000-00000000000a', '61000000-0000-4000-a000-000000000001', 'owner'),
  ('60000000-0000-4000-a000-00000000000a', '61000000-0000-4000-a000-000000000002', 'admin'),
  ('60000000-0000-4000-a000-00000000000a', '61000000-0000-4000-a000-000000000003', 'office'),
  ('60000000-0000-4000-a000-00000000000b', '62000000-0000-4000-a000-000000000001', 'owner');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
set local role authenticated;

select pg_temp.as_user('61000000-0000-4000-a000-000000000002');
select is((select array_agg(days_before || ' ' || send_time order by days_before desc) from crew_reminders),
  array['2 18:00:00', '1 18:00:00', '0 07:00:00'], 'a new company starts with three reminders');
select lives_ok($$ insert into crew_reminders (company_id, days_before, send_time) values ('60000000-0000-4000-a000-00000000000a', 7, '09:30') $$, 'an admin can add one');
select throws_ok($$ insert into crew_reminders (company_id, days_before, send_time) values ('60000000-0000-4000-a000-00000000000a', 7, '09:30') $$, '23505', null, 'not the same one twice');
select throws_ok($$ insert into crew_reminders (company_id, days_before, send_time) values ('60000000-0000-4000-a000-00000000000a', 15, '09:30') $$, '23514', null, 'at most 14 days before');
select throws_ok($$ insert into crew_reminders (company_id, days_before, send_time) values ('60000000-0000-4000-a000-00000000000a', 1, '09:10') $$, '23514', null, 'on the hour or half hour');
with x as (delete from crew_reminders returning 1) select is(count(*)::int, 4, 'an admin can remove them all, and only their own') from x;
with x as (update companies set time_zone = 'America/Denver' returning 1) select is(count(*)::int, 1, 'an admin can set the time zone') from x;
select throws_ok($$ update companies set time_zone = 'Mars/Base' $$, '23514', null, 'only a known time zone');

select pg_temp.as_user('61000000-0000-4000-a000-000000000001');
insert into crew_reminders (company_id, days_before, send_time) values ('60000000-0000-4000-a000-00000000000a', 1, '18:00');
select pg_temp.as_user('61000000-0000-4000-a000-000000000003');
select is((select count(*)::int from crew_reminders), 1, 'office can read them');
select throws_ok($$ insert into crew_reminders (company_id, days_before, send_time) values ('60000000-0000-4000-a000-00000000000a', 3, '18:00') $$, '42501', null, 'office cannot add one');
with x as (delete from crew_reminders returning 1) select is(count(*)::int, 0, 'or remove one') from x;

select pg_temp.as_user('62000000-0000-4000-a000-000000000001');
select is((select count(*)::int from crew_reminders), 3, 'another company has its own');
select is((select time_zone from companies), null, 'and its own time zone');

select * from finish();
rollback;
