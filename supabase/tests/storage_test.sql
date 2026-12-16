-- Storage tenancy for job files: path {company_id}/{job_id}/... decides access.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);
-- The Storage API sets this before deleting; row security still applies.
select set_config('storage.allow_delete_query', 'true', true);

-- ---------- Fixtures ----------
insert into auth.users (id, email, aud, role) values
  ('a1000000-0000-0000-0000-00000000000a', 'st-owner-a@test.local', 'authenticated', 'authenticated'),
  ('a1000000-0000-0000-0000-00000000000c', 'st-crew-a@test.local',  'authenticated', 'authenticated'),
  ('a1000000-0000-0000-0000-00000000000d', 'st-crew2-a@test.local', 'authenticated', 'authenticated'),
  ('b1000000-0000-0000-0000-00000000000a', 'st-owner-b@test.local', 'authenticated', 'authenticated');

insert into companies (id, name) values
  ('11111111-1111-1111-1111-11111111111a', 'Storage A'),
  ('11111111-1111-1111-1111-11111111111b', 'Storage B');
insert into memberships (company_id, user_id, role) values
  ('11111111-1111-1111-1111-11111111111a', 'a1000000-0000-0000-0000-00000000000a', 'owner'),
  ('11111111-1111-1111-1111-11111111111a', 'a1000000-0000-0000-0000-00000000000c', 'crew'),
  ('11111111-1111-1111-1111-11111111111a', 'a1000000-0000-0000-0000-00000000000d', 'crew'),
  ('11111111-1111-1111-1111-11111111111b', 'b1000000-0000-0000-0000-00000000000a', 'owner');
insert into contacts (id, company_id, first_name) values
  ('c1000000-0000-0000-0000-0000000000a1', '11111111-1111-1111-1111-11111111111a', 'Ann'),
  ('c1000000-0000-0000-0000-0000000000b1', '11111111-1111-1111-1111-11111111111b', 'Ben');
insert into jobs (id, company_id, contact_id, title) values
  ('e1000000-0000-0000-0000-0000000000a1', '11111111-1111-1111-1111-11111111111a', 'c1000000-0000-0000-0000-0000000000a1', 'A roof'),
  ('e1000000-0000-0000-0000-0000000000a2', '11111111-1111-1111-1111-11111111111a', 'c1000000-0000-0000-0000-0000000000a1', 'A gutters'),
  ('e1000000-0000-0000-0000-0000000000b1', '11111111-1111-1111-1111-11111111111b', 'c1000000-0000-0000-0000-0000000000b1', 'B roof');
insert into job_assignments (job_id, user_id, company_id) values
  ('e1000000-0000-0000-0000-0000000000a1', 'a1000000-0000-0000-0000-00000000000c', '11111111-1111-1111-1111-11111111111a'),
  ('e1000000-0000-0000-0000-0000000000a1', 'a1000000-0000-0000-0000-00000000000d', '11111111-1111-1111-1111-11111111111a');

-- Existing objects (as postgres)
insert into storage.objects (bucket_id, name, owner_id) values
  ('job-files', '11111111-1111-1111-1111-11111111111a/e1000000-0000-0000-0000-0000000000a1/owner.jpg', 'a1000000-0000-0000-0000-00000000000a'),
  ('job-files', '11111111-1111-1111-1111-11111111111a/e1000000-0000-0000-0000-0000000000a2/other-job.jpg', 'a1000000-0000-0000-0000-00000000000a'),
  ('job-files', '11111111-1111-1111-1111-11111111111b/e1000000-0000-0000-0000-0000000000b1/b.jpg', 'b1000000-0000-0000-0000-00000000000a');

select is((select public from storage.buckets where id = 'job-files'), false, 'job-files bucket is private');

-- ---------- Anonymous ----------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'job-files'), 0, 'anon sees no job files');
reset role;

-- ---------- Owner A ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'job-files'), 2, 'owner A sees only company A files');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values
  ('job-files', '11111111-1111-1111-1111-11111111111a/e1000000-0000-0000-0000-0000000000a2/new.jpg', 'a1000000-0000-0000-0000-00000000000a') $$,
  'owner A can upload to their own job');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('job-files', '11111111-1111-1111-1111-11111111111b/e1000000-0000-0000-0000-0000000000b1/x.jpg') $$,
  '42501', null, 'owner A cannot upload into company B');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('job-files', '11111111-1111-1111-1111-11111111111a/e1000000-0000-0000-0000-0000000000b1/x.jpg') $$,
  '42501', null, 'owner A cannot pair their company id with a company B job');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('job-files', 'e1000000-0000-0000-0000-0000000000a1/x.jpg') $$,
  '42501', null, 'paths outside {company}/{job}/ are rejected');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('job-files', '11111111-1111-1111-1111-11111111111a/e1000000-0000-0000-0000-0000000000a1/../x.jpg') $$,
  '42501', null, 'dot-dot path segments are rejected');
delete from storage.objects where name like '11111111-1111-1111-1111-11111111111b/%';
reset role;
select is((select count(*)::int from storage.objects where name like '11111111-1111-1111-1111-11111111111b/%'), 1,
  'owner A cannot delete company B files');

-- ---------- Crew A (assigned to job a1 only) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select array_agg(name) from storage.objects where bucket_id = 'job-files'),
  array['11111111-1111-1111-1111-11111111111a/e1000000-0000-0000-0000-0000000000a1/owner.jpg'],
  'crew sees only files of jobs assigned to them');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values
  ('job-files', '11111111-1111-1111-1111-11111111111a/e1000000-0000-0000-0000-0000000000a1/crew.jpg', 'a1000000-0000-0000-0000-00000000000c') $$,
  'crew can upload to an assigned job');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('job-files', '11111111-1111-1111-1111-11111111111a/e1000000-0000-0000-0000-0000000000a2/crew.jpg') $$,
  '42501', null, 'crew cannot upload to an unassigned job');
delete from storage.objects where name like '%/owner.jpg';
reset role;
select is((select count(*)::int from storage.objects where name like '%/owner.jpg'), 1,
  'crew cannot delete files someone else uploaded');

-- Another crew member on the same job can see but not delete crew.jpg
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where name like '%/crew.jpg'), 1, 'teammate on the job sees crew upload');
delete from storage.objects where name like '%/crew.jpg';
reset role;
select is((select count(*)::int from storage.objects where name like '%/crew.jpg'), 1, 'teammate cannot delete it');

-- The uploader can delete their own
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
delete from storage.objects where name like '%/crew.jpg';
reset role;
select is((select count(*)::int from storage.objects where name like '%/crew.jpg'), 0, 'crew can delete their own upload');

-- ---------- Timeline: upload entries allowed, other kinds still blocked ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok($$ insert into job_activity (company_id, job_id, user_id, kind, body) values
  ('11111111-1111-1111-1111-11111111111a', 'e1000000-0000-0000-0000-0000000000a1', 'a1000000-0000-0000-0000-00000000000c', 'stage_change', 'Paid') $$,
  '42501', null, 'clients still cannot fake stage_change entries');
reset role;

select * from finish();
rollback;
