-- Customer documents (0034 settings, 0035 documents): the cancel period and holidays, making a
-- document, signing in order, the company signer switch, links, and who sees what.
-- Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

insert into auth.users (id, email, email_confirmed_at, aud, role)
select ('c9350000-0000-4000-a000-00000000000' || n)::uuid, 'doc-' || n || '@test.local', now(), 'authenticated', 'authenticated'
from generate_series(1, 5) n;
insert into companies (id, name) values
  ('c8350000-0000-4000-a000-00000000000a', 'Doc Co'), ('c8350000-0000-4000-a000-00000000000b', 'Other Co');
insert into memberships (company_id, user_id, role, full_name) values
  ('c8350000-0000-4000-a000-00000000000a', 'c9350000-0000-4000-a000-000000000001', 'owner', 'Olive'),
  ('c8350000-0000-4000-a000-00000000000a', 'c9350000-0000-4000-a000-000000000002', 'sales', 'Sal'),
  ('c8350000-0000-4000-a000-00000000000a', 'c9350000-0000-4000-a000-000000000003', 'crew', 'Cam'),
  ('c8350000-0000-4000-a000-00000000000a', 'c9350000-0000-4000-a000-000000000004', 'admin', 'Ada'),
  ('c8350000-0000-4000-a000-00000000000b', 'c9350000-0000-4000-a000-000000000005', 'owner', 'Otto');
insert into contacts (id, company_id, first_name) values
  ('cc350000-0000-4000-a000-000000000001', 'c8350000-0000-4000-a000-00000000000a', 'Hal');
insert into jobs (id, company_id, contact_id, title, owner_user_id) values
  ('ce350000-0000-4000-a000-000000000001', 'c8350000-0000-4000-a000-00000000000a', 'cc350000-0000-4000-a000-000000000001', 'Roof', 'c9350000-0000-4000-a000-000000000002');
insert into job_assignments (job_id, user_id, company_id) values
  ('ce350000-0000-4000-a000-000000000001', 'c9350000-0000-4000-a000-000000000003', 'c8350000-0000-4000-a000-00000000000a');
insert into contract_templates (id, company_id, name, storage_path, file_sha256, pages, fields) values
  ('c7350000-0000-4000-a000-000000000001', 'c8350000-0000-4000-a000-00000000000a', 'Contract',
   'c8350000-0000-4000-a000-00000000000a/templates/c7350000-0000-4000-a000-000000000001.pdf', repeat('a', 64), '[{"w":612,"h":792}]',
   '[{"id":"a","key":"owner1_signature","page":0,"x":0.1,"y":0.1,"w":0.3,"h":0.05}]');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'c9350000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
-- Makes a document for the job as the current user.
create function pg_temp.make(p_id text) returns void language sql as $$
  select public.create_customer_document(p_id::uuid, 'ce350000-0000-4000-a000-000000000001',
    array['c7350000-0000-4000-a000-000000000001']::uuid[], 'Contract', '{"owner1":{"name":"Hal"}}', '[{"w":612,"h":792}]',
    '[{"id":"0-a","key":"owner1_signature","page":0,"x":0.1,"y":0.1,"w":0.3,"h":0.05}]',
    'c8350000-0000-4000-a000-00000000000a/documents/' || p_id || '/c6350000-0000-4000-a000-000000000001.pdf', repeat('b', 64), false)
$$;
grant execute on function pg_temp.make(text) to authenticated;
create function pg_temp.sig() returns text language sql as $$ select 'data:image/png;base64,iVBORw0KGgo=' $$;
grant execute on function pg_temp.sig() to authenticated, anon;
-- Owner 1's one box (0036), placed a minute ago.
create function pg_temp.marks() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('field', '0-a', 'image', pg_temp.sig(), 'placedAt', now() - interval '1 minute'))
$$;
grant execute on function pg_temp.marks() to authenticated, anon;

-- ============================================================ Cancel period and holidays (0034)
select is((select count(*) from public.us_federal_holidays(2027))::int, 11, 'eleven federal holidays a year');
select is((select day from public.us_federal_holidays(2027) where name = 'Independence Day'), '2027-07-05'::date,
  'a holiday on a Sunday is observed on Monday');
select is((select day from public.us_federal_holidays(2027) where name = 'Thanksgiving Day'), '2027-11-25'::date,
  'Thanksgiving is the fourth Thursday');
select is((select day from public.us_federal_holidays(2026) where name = 'Memorial Day'), '2026-05-25'::date,
  'Memorial Day is the last Monday of May');
select is(public.contract_cancel_by('c8350000-0000-4000-a000-00000000000a', '2027-07-02'), '2027-07-08'::date,
  '3 business days from a Friday skip the weekend and the observed July 4th');
select ok((select 2027 = any(holiday_years) from sales_settings where company_id = 'c8350000-0000-4000-a000-00000000000a'),
  'the year''s holidays were filled in once');
update sales_settings set cancel_skip_saturday = false where company_id = 'c8350000-0000-4000-a000-00000000000a';
select is(public.contract_cancel_by('c8350000-0000-4000-a000-00000000000a', '2027-07-02'), '2027-07-07'::date,
  'when Saturdays count, Saturday is a business day');
update sales_settings set cancel_skip_saturday = true where company_id = 'c8350000-0000-4000-a000-00000000000a';
delete from company_holidays where company_id = 'c8350000-0000-4000-a000-00000000000a' and day = '2027-07-05';
select is(public.contract_cancel_by('c8350000-0000-4000-a000-00000000000a', '2027-07-02'), '2027-07-07'::date,
  'a removed holiday is a business day, and it isn''t filled in again');
select is((select count(*) from role_permissions where company_id = 'c8350000-0000-4000-a000-00000000000a'
  and permission = 'sign_contracts' and not allowed)::int, 2, 'admin and office start without the company signer switch');

set local role authenticated;
select pg_temp.as_user('2');
select throws_ok($$ insert into company_holidays (company_id, day, name) values ('c8350000-0000-4000-a000-00000000000a', '2027-03-17', 'X') $$,
  '42501', null, 'sales reps without the switch can''t add holidays');
select throws_ok($$ select public.contract_cancel_by('c8350000-0000-4000-a000-00000000000a', '2027-07-02') $$,
  '42501', null, 'the cancel-by count isn''t callable directly');
select pg_temp.as_user('1');
select lives_ok($$ insert into company_holidays (company_id, day, name) values ('c8350000-0000-4000-a000-00000000000a', '2027-07-24', 'Pioneer Day') $$,
  'an owner adds a holiday');
select pg_temp.as_user('5');
select is((select count(*) from company_holidays where company_id = 'c8350000-0000-4000-a000-00000000000a')::int, 0,
  'another company doesn''t see them');

-- ============================================================ Making a document (0035)
select pg_temp.as_user('3');
select throws_ok($$ select pg_temp.make('c5350000-0000-4000-a000-000000000001') $$, 'CD404', null, 'crew can''t make documents');
select pg_temp.as_user('2');
select throws_ok($$ select public.create_customer_document('c5350000-0000-4000-a000-000000000001', 'ce350000-0000-4000-a000-000000000001',
    array['c7350000-0000-4000-a000-000000000001']::uuid[], 'Contract', '{}', '[{"w":1,"h":1}]', '[]',
    'c8350000-0000-4000-a000-00000000000a/documents/c5350000-0000-4000-a000-000000000009/c6350000-0000-4000-a000-000000000001.pdf', repeat('b', 64), false) $$,
  'CD422', null, 'the file must be in the document''s folder');
select lives_ok($$ select pg_temp.make('c5350000-0000-4000-a000-000000000001') $$, 'the job''s sales rep makes a document');
select throws_ok($$ select pg_temp.make('c5350000-0000-4000-a000-000000000002') $$, 'CD423', null, 'one open document per job');
select throws_ok($$ insert into customer_documents (id, company_id, job_id, title, has_owner2, rep_user_id, details, pages, fields, filled_path, filled_sha256)
  values ('c5350000-0000-4000-a000-000000000003', 'c8350000-0000-4000-a000-00000000000a', 'ce350000-0000-4000-a000-000000000001', 'X', false,
  'c9350000-0000-4000-a000-000000000002', '{}', '[{"w":1,"h":1}]', '[]',
  'c8350000-0000-4000-a000-00000000000a/documents/c5350000-0000-4000-a000-000000000003/c6350000-0000-4000-a000-000000000001.pdf', repeat('b', 64)) $$,
  '42501', null, 'nobody writes documents directly');
select isnt((select used_at from contract_templates), null, 'the template is now used');
select pg_temp.as_user('3');
select is((select count(*) from customer_documents)::int, 0, 'crew don''t see documents');
select pg_temp.as_user('5');
select is((select count(*) from customer_documents)::int, 0, 'another company doesn''t either');

-- ============================================================ Signing in order
select pg_temp.as_user('2');
select throws_ok($$ select public.sign_customer_document_as_rep('c5350000-0000-4000-a000-000000000001', 'Sal', pg_temp.sig(), null) $$,
  'CD409', null, 'the rep signs after the owners');
select throws_ok($$ select public.sign_customer_document_in_person('c5350000-0000-4000-a000-000000000001', 'owner1', 'Hal', 'not a picture', null, pg_temp.marks()) $$,
  'CD422', null, 'a signature must be a picture');
select throws_ok($$ select public.sign_customer_document_in_person('c5350000-0000-4000-a000-000000000001', 'owner1', 'Hal', pg_temp.sig(), null, '[]') $$,
  'CD422', null, 'every one of the owner''s boxes must be signed');
select throws_ok($$ select public.sign_customer_document_in_person('c5350000-0000-4000-a000-000000000001', 'owner1', 'Hal', pg_temp.sig(), null,
    pg_temp.marks() || jsonb_build_array(jsonb_build_object('field', '0-z', 'image', pg_temp.sig()))) $$,
  'CD422', null, 'and only the owner''s own boxes');
select throws_ok($$ select public.sign_customer_document_in_person('c5350000-0000-4000-a000-000000000001', 'owner1', 'Hal', pg_temp.sig(), null,
    jsonb_build_array(jsonb_build_object('field', '0-a', 'image', 'not a picture'))) $$,
  'CD422', null, 'each box needs a picture');
select lives_ok($$ select public.sign_customer_document_in_person('c5350000-0000-4000-a000-000000000001', 'owner1', 'Hal', pg_temp.sig(), pg_temp.sig(), pg_temp.marks()) $$,
  'Owner 1 signs on the rep''s phone');
select ok((select count(*) = 1 and bool_and(field_id = '0-a' and kind = 'signature' and placed_at < now()) from customer_document_marks),
  'the box is saved with the time it was placed');
select ok((select contract_date is not null and cancel_by > contract_date from customer_documents),
  'Owner 1''s signature sets the contract date and the last day to cancel');
select throws_ok($$ select public.sign_customer_document_in_person('c5350000-0000-4000-a000-000000000001', 'owner1', 'Hal', pg_temp.sig(), null, pg_temp.marks()) $$,
  'CD409', null, 'nobody signs twice');
select is((select count(*) from notifications where kind = 'contract_sign')::int, 1, 'the rep gets a notice that it''s their turn');
select lives_ok($$ select public.sign_customer_document_as_rep('c5350000-0000-4000-a000-000000000001', 'Sal', pg_temp.sig(), null) $$,
  'then the rep signs');

select pg_temp.as_user('4');
select throws_ok($$ select public.finish_customer_document('c5350000-0000-4000-a000-000000000001', 'Ada', '', pg_temp.sig(), null,
    'c8350000-0000-4000-a000-00000000000a/documents/c5350000-0000-4000-a000-000000000001/c6350000-0000-4000-a000-000000000002.pdf', repeat('c', 64)) $$,
  'CD404', null, 'an admin without the switch can''t sign for the company');
select pg_temp.as_user('1');
select lives_ok($$ select public.finish_customer_document('c5350000-0000-4000-a000-000000000001', 'Olive', 'Owner', pg_temp.sig(), null,
    'c8350000-0000-4000-a000-00000000000a/documents/c5350000-0000-4000-a000-000000000001/c6350000-0000-4000-a000-000000000002.pdf', repeat('c', 64)) $$,
  'an owner signs for the company last');
select is((select status from customer_documents), 'signed', 'the document is signed');
select is((select s.system_key from jobs j join job_stages s on s.id = j.stage_id), 'signed', 'the job moved to Signed');

-- ============================================================ Links
select lives_ok($$ select public.create_customer_copy_link('c5350000-0000-4000-a000-000000000001', repeat('d', 64),
    'http://x/storage/v1/object/sign/contracts/c8350000-0000-4000-a000-00000000000a/documents/c5350000-0000-4000-a000-000000000001/c6350000-0000-4000-a000-000000000002.pdf?token=1') $$,
  'staff make a download link for the signed copy');
-- A second document, signed by link.
select lives_ok($$ select pg_temp.make('c5350000-0000-4000-a000-000000000004') $$, 'a new document once the last is finished');
select lives_ok($$ select public.create_customer_sign_link('c5350000-0000-4000-a000-000000000004', 'owner1', 'text', encode(sha256('tok-1'::bytea), 'hex'),
    'http://x/storage/v1/object/sign/contracts/c8350000-0000-4000-a000-00000000000a/documents/c5350000-0000-4000-a000-000000000004/c6350000-0000-4000-a000-000000000001.pdf?token=1') $$,
  'staff make a signing link for Owner 1');

reset role;
set local role anon;
select is((select state from public.open_customer_sign_link('tok-1')), 'sign', 'the link opens for signing without signing in');
select lives_ok($$ select public.sign_customer_document_by_link('tok-1', 'Hal', pg_temp.sig(), null, pg_temp.marks()) $$, 'Owner 1 signs with the link');
select is((select state from public.open_customer_sign_link('tok-1')), 'signed', 'then the link says it''s signed');

-- Changing the contract's boxes afterward (0037) leaves documents already made as they were.
reset role;
set local role authenticated;
select pg_temp.as_user('1');
update contract_templates set fields = '[{"id":"b","key":"owner1_signature","page":0,"x":0.5,"y":0.5,"w":0.3,"h":0.05}]';
select ok((select bool_and(fields = '[{"id":"0-a","key":"owner1_signature","page":0,"x":0.1,"y":0.1,"w":0.3,"h":0.05}]'::jsonb)
  from customer_documents), 'documents keep their own boxes when the contract changes');

select * from finish();
rollback;
