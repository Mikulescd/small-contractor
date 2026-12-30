-- Job values (0029) and the crew switch "See jobs' estimated value" in User permissions (0030).
-- Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email, email_confirmed_at, aud, role)
select ('c9200000-0000-4000-a000-00000000000' || n)::uuid, 'hv-' || n || '@test.local', now(), 'authenticated', 'authenticated'
from generate_series(1, 4) n;
insert into companies (id, name) values
  ('c8200000-0000-4000-a000-00000000000a', 'Value Co'), ('c8200000-0000-4000-a000-00000000000b', 'Other Co');
insert into memberships (company_id, user_id, role, full_name) values
  ('c8200000-0000-4000-a000-00000000000a', 'c9200000-0000-4000-a000-000000000001', 'owner', 'Olive'),
  ('c8200000-0000-4000-a000-00000000000a', 'c9200000-0000-4000-a000-000000000002', 'crew', 'Cam'),
  ('c8200000-0000-4000-a000-00000000000a', 'c9200000-0000-4000-a000-000000000003', 'sales', 'Sal'),
  ('c8200000-0000-4000-a000-00000000000b', 'c9200000-0000-4000-a000-000000000004', 'owner', 'Otto');
insert into contacts (id, company_id, first_name) values
  ('cc200000-0000-4000-a000-000000000001', 'c8200000-0000-4000-a000-00000000000a', 'Hal');
insert into jobs (id, company_id, contact_id, title, owner_user_id) values
  ('ce200000-0000-4000-a000-000000000001', 'c8200000-0000-4000-a000-00000000000a', 'cc200000-0000-4000-a000-000000000001', 'Roof', 'c9200000-0000-4000-a000-000000000003');
insert into job_assignments (job_id, user_id, company_id) values
  ('ce200000-0000-4000-a000-000000000001', 'c9200000-0000-4000-a000-000000000002', 'c8200000-0000-4000-a000-00000000000a');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'c9200000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;

select is((select allowed from role_permissions where company_id = 'c8200000-0000-4000-a000-00000000000a'
  and role = 'crew' and permission = 'see_job_value'), false, 'a new company starts with the crew switch off');
select throws_ok($$ insert into role_permissions (company_id, role, permission, allowed) values
  ('c8200000-0000-4000-a000-00000000000a', 'sales', 'see_job_value', false) $$, '23514', null, 'only crew have the switch');
select hasnt_column('jobs', 'estimated_value_cents', 'the value isn''t on jobs any more');

set local role authenticated;
select pg_temp.as_user('1');
select lives_ok($$ insert into job_values (job_id, company_id, estimated_value_cents) values
  ('ce200000-0000-4000-a000-000000000001', 'c8200000-0000-4000-a000-00000000000a', 1500000) $$, 'the owner sets a job''s value');

select pg_temp.as_user('2');
select is((select count(*) from job_values)::int, 0, 'with the switch off, crew see no value');
select is(can_see_job_value('c8200000-0000-4000-a000-00000000000a'), false, 'and the app knows to hide it');
select is((select count(*) from jobs)::int, 1, 'but still see the job');
select pg_temp.as_user('3');
select is((select estimated_value_cents from job_values), 1500000, 'other roles see it');

select pg_temp.as_user('1');
update role_permissions set allowed = true where company_id = 'c8200000-0000-4000-a000-00000000000a'
  and role = 'crew' and permission = 'see_job_value';
select pg_temp.as_user('2');
select is((select estimated_value_cents from job_values), 1500000, 'with the switch on, crew on the job see the value');
select is(can_see_job_value('c8200000-0000-4000-a000-00000000000a'), true, 'and the app knows to show it');
update job_values set estimated_value_cents = 1;
select pg_temp.as_user('1');
select is((select estimated_value_cents from job_values), 1500000, 'crew can''t change it');
select pg_temp.as_user('4');
select is((select count(*) from job_values)::int, 0, 'another company sees nothing');

select pg_temp.as_user('2');
update role_permissions set allowed = false where company_id = 'c8200000-0000-4000-a000-00000000000a'
  and role = 'crew' and permission = 'see_job_value';
select pg_temp.as_user('1');
select is((select allowed from role_permissions where company_id = 'c8200000-0000-4000-a000-00000000000a'
  and role = 'crew' and permission = 'see_job_value'), true, 'crew can''t turn their own switch off or on');
select pg_temp.as_user('3');
update role_permissions set allowed = false where company_id = 'c8200000-0000-4000-a000-00000000000a'
  and role = 'crew' and permission = 'see_job_value';
select pg_temp.as_user('1');
select is((select allowed from role_permissions where company_id = 'c8200000-0000-4000-a000-00000000000a'
  and role = 'crew' and permission = 'see_job_value'), true, 'only owners change it');
select hasnt_column('companies', 'crew_hide_job_value', 'the old Crew settings switch is gone');

select * from finish();
rollback;
