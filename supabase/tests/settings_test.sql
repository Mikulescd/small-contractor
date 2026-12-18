-- Own-jobs-only roles, training link, third-party credentials (0011). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('31000000-0000-4000-a000-000000000001', 'st-owner@test.local', 'authenticated', 'authenticated', now()),
  ('31000000-0000-4000-a000-000000000002', 'st-admin@test.local', 'authenticated', 'authenticated', now()),
  ('31000000-0000-4000-a000-000000000003', 'st-sales@test.local', 'authenticated', 'authenticated', now()),
  ('31000000-0000-4000-a000-000000000004', 'st-crew@test.local',  'authenticated', 'authenticated', now()),
  ('32000000-0000-4000-a000-000000000001', 'st-other@test.local', 'authenticated', 'authenticated', now());
insert into companies (id, name) values
  ('30000000-0000-4000-a000-00000000000a', 'Settings A'), ('30000000-0000-4000-a000-00000000000b', 'Settings B');
insert into memberships (company_id, user_id, role) values
  ('30000000-0000-4000-a000-00000000000a', '31000000-0000-4000-a000-000000000001', 'owner'),
  ('30000000-0000-4000-a000-00000000000a', '31000000-0000-4000-a000-000000000002', 'admin'),
  ('30000000-0000-4000-a000-00000000000a', '31000000-0000-4000-a000-000000000003', 'sales'),
  ('30000000-0000-4000-a000-00000000000a', '31000000-0000-4000-a000-000000000004', 'crew'),
  ('30000000-0000-4000-a000-00000000000b', '32000000-0000-4000-a000-000000000001', 'owner');

-- Contacts/jobs 1 = sales is the rep, 2 = sales is assigned, 3 = someone else's
insert into contacts (id, company_id, first_name) values
  ('3c000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-00000000000a', 'Rep'),
  ('3c000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-00000000000a', 'Assigned'),
  ('3c000000-0000-4000-a000-000000000003', '30000000-0000-4000-a000-00000000000a', 'Hidden');
insert into properties (id, company_id, contact_id, street) values
  ('3d000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-00000000000a', '3c000000-0000-4000-a000-000000000001', '1 St'),
  ('3d000000-0000-4000-a000-000000000003', '30000000-0000-4000-a000-00000000000a', '3c000000-0000-4000-a000-000000000003', '3 St');
insert into jobs (id, company_id, contact_id, title, owner_user_id) values
  ('3e000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-00000000000a', '3c000000-0000-4000-a000-000000000001', 'Rep job', '31000000-0000-4000-a000-000000000003'),
  ('3e000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-00000000000a', '3c000000-0000-4000-a000-000000000002', 'Assigned job', null),
  ('3e000000-0000-4000-a000-000000000003', '30000000-0000-4000-a000-00000000000a', '3c000000-0000-4000-a000-000000000003', 'Hidden job', null);
insert into job_assignments (job_id, user_id, company_id) values
  ('3e000000-0000-4000-a000-000000000002', '31000000-0000-4000-a000-000000000003', '30000000-0000-4000-a000-00000000000a');
insert into job_activity (company_id, job_id, user_id, kind, body) values
  ('30000000-0000-4000-a000-00000000000a', '3e000000-0000-4000-a000-000000000003', '31000000-0000-4000-a000-000000000001', 'note', 'secret note');
insert into job_files (company_id, job_id, storage_path, kind, uploaded_by) values
  ('30000000-0000-4000-a000-00000000000a', '3e000000-0000-4000-a000-000000000003',
   '30000000-0000-4000-a000-00000000000a/3e000000-0000-4000-a000-000000000003/x.jpg', 'photo', '31000000-0000-4000-a000-000000000001');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;

-- ---------- Sales, switch ON (default) ----------
set local role authenticated;
select pg_temp.as_user('31000000-0000-4000-a000-000000000003');
select is((select count(*)::int from jobs), 3, 'by default sales sees every job');
select is((select count(*)::int from contacts), 3, 'by default sales sees every contact');

-- ---------- Owner switches it off ----------
select pg_temp.as_user('31000000-0000-4000-a000-000000000001');
with x as (update role_permissions set allowed = false where role = 'sales' and permission = 'view_all_jobs' returning 1)
select is(count(*)::int, 1, 'owner limits sales to their own jobs') from x;
select throws_ok($$ update role_permissions set role = 'crew' where role = 'sales' and permission = 'view_all_jobs' $$,
  '23514', null, 'crew cannot be given all jobs');
select is((select count(*)::int from jobs), 3, 'owner still sees every job');
select pg_temp.as_user('31000000-0000-4000-a000-000000000002');
select is((select count(*)::int from jobs), 3, 'admin still sees every job');

-- ---------- Sales, limited ----------
select pg_temp.as_user('31000000-0000-4000-a000-000000000003');
select is((select array_agg(title order by title) from jobs), array['Assigned job', 'Rep job'], 'sees jobs they are assigned to or the rep for');
select is((select array_agg(first_name order by first_name) from contacts), array['Assigned', 'Rep'], 'sees only those contacts');
select is((select array_agg(street) from properties), array['1 St'], 'sees only those addresses');
select is((select count(*)::int from job_activity where body = 'secret note'), 0, 'no notes from hidden jobs');
select is((select count(*)::int from job_files), 0, 'no files from hidden jobs');
select ok(not public.job_file_object_access('30000000-0000-4000-a000-00000000000a/3e000000-0000-4000-a000-000000000003/x.jpg'),
  'cannot open stored files of hidden jobs');
select ok(public.job_file_object_access('30000000-0000-4000-a000-00000000000a/3e000000-0000-4000-a000-000000000001/x.jpg'),
  'can open stored files of their jobs');

select throws_ok($$ insert into job_assignments (job_id, user_id, company_id) values
  ('3e000000-0000-4000-a000-000000000003', '31000000-0000-4000-a000-000000000003', '30000000-0000-4000-a000-00000000000a') $$,
  '42501', null, 'cannot assign themselves to a hidden job');
select throws_ok($$ insert into job_activity (company_id, job_id, user_id, kind, body) values
  ('30000000-0000-4000-a000-00000000000a', '3e000000-0000-4000-a000-000000000003', '31000000-0000-4000-a000-000000000003', 'note', 'hi') $$,
  '42501', null, 'cannot add notes to a hidden job');
select throws_ok($$ insert into jobs (company_id, contact_id, title) values
  ('30000000-0000-4000-a000-00000000000a', '3c000000-0000-4000-a000-000000000003', 'Sneaky') $$,
  '42501', null, 'cannot reach a hidden contact by creating a job for it');
select throws_ok($$ update jobs set contact_id = '3c000000-0000-4000-a000-000000000003' where title = 'Rep job' $$,
  '42501', null, 'or by moving a job to it');
select throws_ok($$ insert into properties (company_id, contact_id, street) values
  ('30000000-0000-4000-a000-00000000000a', '3c000000-0000-4000-a000-000000000003', 'x') $$,
  '42501', null, 'cannot add an address to a hidden contact');
-- No WHERE: only the policies decide which rows are touched.
with x as (update jobs set title = title returning 1) select is(count(*)::int, 2, 'updates touch only their jobs') from x;
with x as (update contacts set notes = 'x' returning 1) select is(count(*)::int, 2, 'updates touch only their contacts') from x;
select throws_ok($$ update jobs set owner_user_id = '31000000-0000-4000-a000-000000000001' where title = 'Rep job' $$,
  '42501', null, 'cannot hand off a job in a way that would lock themselves out');

select lives_ok($$ insert into contacts (id, company_id, first_name) values
  ('3c000000-0000-4000-a000-000000000004', '30000000-0000-4000-a000-00000000000a', 'Mine') returning id $$, 'can add a contact and read it back');
select lives_ok($$ insert into jobs (id, company_id, contact_id, title) values
  ('3e000000-0000-4000-a000-000000000004', '30000000-0000-4000-a000-00000000000a', '3c000000-0000-4000-a000-000000000004', 'My new job') $$,
  'can create a job for it');
select is((select count(*)::int from jobs where title = 'My new job'), 1, 'and still sees it (assigned automatically)');
delete from jobs;
reset role;
select is((select array_agg(title) from jobs where company_id = '30000000-0000-4000-a000-00000000000a'), array['Hidden job'],
  'deletes reach only their jobs');

-- ---------- Crew is unchanged ----------
set local role authenticated;
select pg_temp.as_user('31000000-0000-4000-a000-000000000004');
select is((select count(*)::int from jobs), 0, 'crew still sees only assigned jobs');

-- ---------- Training link ----------
select throws_ok($$ insert into company_settings (company_id, training_url) values
  ('30000000-0000-4000-a000-00000000000a', 'https://x.example') $$, '42501', null, 'crew cannot set the training link');
select pg_temp.as_user('31000000-0000-4000-a000-000000000002');
select lives_ok($$ insert into company_settings (company_id, training_url) values
  ('30000000-0000-4000-a000-00000000000a', 'https://learn.example/course') $$, 'admin can set the training link');
select throws_ok($$ update company_settings set training_url = 'javascript:alert(1)' $$, '23514', null, 'only web addresses');
select pg_temp.as_user('31000000-0000-4000-a000-000000000004');
select is((select training_url from company_settings), 'https://learn.example/course', 'crew sees it by default');
select pg_temp.as_user('31000000-0000-4000-a000-000000000001');
update role_permissions set allowed = false where role = 'crew' and permission = 'view_training';
select pg_temp.as_user('31000000-0000-4000-a000-000000000004');
select is((select count(*)::int from company_settings), 0, 'crew cannot see it once switched off');
select pg_temp.as_user('32000000-0000-4000-a000-000000000001');
select is((select count(*)::int from company_settings), 0, 'other companies never see it');

-- ---------- Credentials ----------
select throws_ok($$ select public.save_integration_credentials('30000000-0000-4000-a000-00000000000a', 'docusign', '{}', 'k') $$,
  '42501', null, 'another company''s owner cannot save credentials here');
select pg_temp.as_user('31000000-0000-4000-a000-000000000002');
select throws_ok($$ select public.save_integration_credentials('30000000-0000-4000-a000-00000000000a', 'docusign', '{}', 'k') $$,
  '42501', null, 'admin cannot save credentials');
select pg_temp.as_user('31000000-0000-4000-a000-000000000001');
select throws_ok($$ select public.save_integration_credentials('30000000-0000-4000-a000-00000000000a', 'docusign', '{}') $$,
  '22023', null, 'the first save needs a secret');
select lives_ok($$ select public.save_integration_credentials('30000000-0000-4000-a000-00000000000a', 'docusign', '{"account_id":"1"}', 'top-secret-1') $$,
  'owner can save credentials');
select lives_ok($$ select public.save_integration_credentials('30000000-0000-4000-a000-00000000000a', 'docusign', '{"account_id":"2"}') $$,
  'owner can change settings without re-entering the secret');
select is((select config ->> 'account_id' from integration_credentials), '2', 'owner sees the settings');
select throws_ok($$ select * from vault.decrypted_secrets $$, '42501', null, 'not even the owner can read secrets back');
select pg_temp.as_user('31000000-0000-4000-a000-000000000002');
select is((select count(*)::int from integration_credentials), 0, 'admin cannot see credentials');
reset role;
select is((select s.decrypted_secret from vault.decrypted_secrets s join integration_credentials i on i.secret_id = s.id
           where i.company_id = '30000000-0000-4000-a000-00000000000a'), 'top-secret-1', 'the secret was kept');
select isnt((select s.secret from vault.secrets s join integration_credentials i on i.secret_id = s.id
           where i.company_id = '30000000-0000-4000-a000-00000000000a'), 'top-secret-1', 'and is encrypted at rest');
create temp table sid as select secret_id from integration_credentials where company_id = '30000000-0000-4000-a000-00000000000a';

set local role authenticated;
select pg_temp.as_user('31000000-0000-4000-a000-000000000001');
select lives_ok($$ select public.save_integration_credentials('30000000-0000-4000-a000-00000000000a', 'docusign', '{}', 'top-secret-2') $$,
  'owner can replace the secret');
with x as (delete from integration_credentials returning 1) select is(count(*)::int, 1, 'owner can remove credentials') from x;
reset role;
select is((select count(*)::int from vault.secrets where id in (select secret_id from sid)), 0, 'removing them erases the secret');

select * from finish();
rollback;
