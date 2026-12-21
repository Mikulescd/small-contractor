-- Independent Contractor Agreements: templates, who's asked to sign, signing in order, the tier
-- changing only once both have signed, declines, cancels, attached copies, files, invites (0027).
-- Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(56);

insert into auth.users (id, email, email_confirmed_at, aud, role)
select ('c9000000-0000-4000-a000-00000000000' || n)::uuid, 'ag-' || n || '@test.local', now(), 'authenticated', 'authenticated'
from generate_series(1, 8) n;
insert into companies (id, name) values
  ('c8000000-0000-4000-a000-00000000000a', 'Agree Co'), ('c8000000-0000-4000-a000-00000000000b', 'Other Co');
-- Sal and Sue were reps before the company had a template.
insert into memberships (company_id, user_id, role, full_name, created_at) values
  ('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000001', 'owner', 'Olive', now() - interval '1 day'),
  ('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000002', 'admin', 'Ada', now() - interval '1 day'),
  ('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000003', 'sales', 'Sal', now() - interval '1 day'),
  ('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000004', 'sales', 'Sue', now() - interval '1 day'),
  ('c8000000-0000-4000-a000-00000000000b', 'c9000000-0000-4000-a000-000000000005', 'owner', 'Otto', now() - interval '1 day');
insert into sales_tiers (id, company_id, name, rate_bp) values
  ('ca000000-0000-4000-a000-000000000001', 'c8000000-0000-4000-a000-00000000000a', 'Tier 1', 1000),
  ('ca000000-0000-4000-a000-000000000002', 'c8000000-0000-4000-a000-00000000000a', 'Tier 2', 1250),
  ('ca000000-0000-4000-a000-000000000003', 'c8000000-0000-4000-a000-00000000000a', 'Spare', 500);
insert into sales_rep_tiers (company_id, user_id, tier_id) values
  ('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000003', 'ca000000-0000-4000-a000-000000000001');
set constraints all immediate;
set constraints all deferred;

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'c9000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
create function pg_temp.notices(n text, k text) returns bigint language sql security definer as $$
  select count(*) from public.notifications where user_id = ('c9000000-0000-4000-a000-00000000000' || n)::uuid and kind = k
$$;
create function pg_temp.tier_of(n text) returns text language sql security definer as $$
  select t.name from public.sales_rep_tiers r join public.sales_tiers t on t.id = r.tier_id
  where r.user_id = ('c9000000-0000-4000-a000-00000000000' || n)::uuid
$$;
create function pg_temp.latest(n text) returns text language sql security definer as $$
  select status from public.agreements where user_id = ('c9000000-0000-4000-a000-00000000000' || n)::uuid
  order by created_at desc, (status in ('waiting_rep', 'waiting_owner')) desc limit 1
$$;
create function pg_temp.open_id(n text) returns uuid language sql security definer as $$
  select id from public.agreements where user_id = ('c9000000-0000-4000-a000-00000000000' || n)::uuid
    and status in ('waiting_rep', 'waiting_owner')
$$;
create function pg_temp.put_file(p_name text) returns void language sql security definer as $$
  insert into storage.objects (bucket_id, name) values ('agreements', p_name)
$$;
grant execute on function pg_temp.notices(text, text), pg_temp.tier_of(text), pg_temp.latest(text), pg_temp.open_id(text),
  pg_temp.put_file(text) to authenticated;

-- ============================================================
-- Templates
-- ============================================================
set local role authenticated;
select pg_temp.as_user('1');
select lives_ok($$ insert into agreement_templates (id, company_id, name, storage_path, file_sha256, pages, fields) values (
  'cb000000-0000-4000-a000-000000000001', 'c8000000-0000-4000-a000-00000000000a', 'Independent Contractor Agreement',
  'c8000000-0000-4000-a000-00000000000a/templates/cb000000-0000-4000-a000-000000000001.pdf', repeat('1', 64), '[{"w":612,"h":792}]',
  '[{"id":"a","type":"signature","signer":"rep","page":0,"x":0.1,"y":0.8,"w":0.3,"h":0.05},
    {"id":"b","type":"signature","signer":"owner","page":0,"x":0.6,"y":0.8,"w":0.3,"h":0.05}]') $$,
  'an owner adds a template with boxes for both signatures');
select isnt((select agreements_started_at from sales_settings where company_id = 'c8000000-0000-4000-a000-00000000000a'), null,
  'which starts agreements for the company');
select throws_ok($$ update sales_settings set link_days = 8 $$, '23514', null, 'signing links last at most 7 days');

select pg_temp.as_user('2');
select throws_ok($$ insert into agreement_templates (company_id, name, storage_path, file_sha256, pages) values (
  'c8000000-0000-4000-a000-00000000000a', 'Mine', 'c8000000-0000-4000-a000-00000000000a/templates/cb000000-0000-4000-a000-000000000009.pdf',
  repeat('1', 64), '[{"w":1,"h":1}]') $$, '42501', null, 'an admin without the sales switch can''t add one');
select is((select count(*) from agreement_templates)::int, 1, 'but the team can see it (reps need it to sign)');
select pg_temp.as_user('5');
select is((select count(*) from agreement_templates)::int, 0, 'another company sees none');

-- ============================================================
-- Who's asked to sign
-- ============================================================
select pg_temp.as_user('1');
select is(assign_rep_tier('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000004',
  'ca000000-0000-4000-a000-000000000001'), 'set', 'a rep from before agreements gets their first tier right away');
select throws_ok($$ select assign_rep_tier('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000004',
  'ca000000-0000-4000-a000-000000000002') $$, 'AG422', null, 'changing a tier needs an effective date');
select is(assign_rep_tier('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000003',
  'ca000000-0000-4000-a000-000000000002', '2027-01-01'), 'sent', 'changing a tier sends an agreement');
select is(pg_temp.tier_of('3'), 'Tier 1', 'and the old tier stays until both have signed');
select is(pg_temp.notices('3', 'sign_agreement'), 1::bigint, 'the rep is told to sign');

select pg_temp.as_user('3');
select is((select rate_bp from agreements), 1250, 'the rep sees their agreement and its rate');
update agreements set status = 'signed';
select is(pg_temp.latest('3'), 'waiting_rep', 'but can''t change it directly');
select pg_temp.as_user('4');
select is((select count(*) from agreements)::int, 0, 'another rep doesn''t see it');
select throws_ok(format('select sign_agreement_as_rep(%L, %L, %L)', pg_temp.open_id('3'), 'data:image/png;base64,AAAA', 'Sue'),
  'AG404', null, 'or sign it');
select pg_temp.as_user('2');
select is((select count(*) from agreements)::int, 0, 'an admin without the sales switch doesn''t see agreements');

-- ============================================================
-- Signing: rep, then owner
-- ============================================================
select pg_temp.as_user('3');
select lives_ok(format('select sign_agreement_as_rep(%L, %L, %L, %L, %L)', pg_temp.open_id('3'), 'data:image/png;base64,AAAA',
  'Sal Rep', '1.2.3.4', 'Phone'), 'the rep signs');
select is(pg_temp.latest('3'), 'waiting_owner', 'now it waits for an owner');
select is(pg_temp.notices('1', 'countersign'), 1::bigint, 'owners are told');
select is(pg_temp.notices('3', 'sign_agreement'), 0::bigint, 'and the rep''s reminder is gone');
select throws_ok(format('select sign_agreement_as_rep(%L, %L, %L)', pg_temp.open_id('3'), 'data:image/png;base64,AAAA', 'Sal'),
  'AG409', null, 'a rep can''t sign twice');

select pg_temp.as_user('2');
select throws_ok(format('select sign_agreement_as_owner(%L, %L, %L, %L, now(), %L, %L)', pg_temp.open_id('3'),
  'data:image/png;base64,AAAA', 'Ada', 'Admin', 'x', repeat('f', 64)), 'AG404', null, 'only an owner signs for the company');
select pg_temp.as_user('1');
select throws_ok(format('select sign_agreement_as_owner(%L, %L, %L, %L, now(), %L, %L)', pg_temp.open_id('3'),
  'data:image/png;base64,AAAA', 'Olive', 'CEO',
  'c8000000-0000-4000-a000-00000000000a/agreements/' || pg_temp.open_id('3') || '/cc000000-0000-4000-a000-000000000001.pdf',
  repeat('f', 64)), 'AG422', null, 'the signed PDF must be saved first');
select pg_temp.put_file('c8000000-0000-4000-a000-00000000000a/agreements/' || pg_temp.open_id('3') || '/cc000000-0000-4000-a000-000000000001.pdf');
select lives_ok(format('select sign_agreement_as_owner(%L, %L, %L, %L, now(), %L, %L)', pg_temp.open_id('3'),
  'data:image/png;base64,AAAA', 'Olive', 'CEO',
  'c8000000-0000-4000-a000-00000000000a/agreements/' || pg_temp.open_id('3') || '/cc000000-0000-4000-a000-000000000001.pdf',
  repeat('f', 64)), 'the owner signs');
select is(pg_temp.latest('3'), 'signed', 'the agreement is signed');
select is(pg_temp.tier_of('3'), 'Tier 2', 'and the new tier is in force');
select is(pg_temp.notices('3', 'agreement_signed'), 1::bigint, 'the rep is told');
select is(pg_temp.notices('1', 'countersign'), 0::bigint, 'and the owner''s notice is gone');

-- ============================================================
-- Changing your mind, declining, rate changes
-- ============================================================
select is(assign_rep_tier('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000004',
  'ca000000-0000-4000-a000-000000000003', '2027-02-01'), 'sent', 'Sue is offered the Spare tier');
select throws_ok($$ update sales_tiers set retired_at = now() where id = 'ca000000-0000-4000-a000-000000000003' $$,
  'ST409', null, 'a tier on an open agreement can''t be retired');
select is(assign_rep_tier('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000004',
  'ca000000-0000-4000-a000-000000000001'), 'cancelled', 'putting her back on her own tier cancels it');
select is(pg_temp.latest('4'), 'cancelled', 'so it''s cancelled');
select is(pg_temp.notices('4', 'sign_agreement'), 0::bigint, 'and so is her reminder');

select assign_rep_tier('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000004',
  'ca000000-0000-4000-a000-000000000003', '2027-02-01');
select pg_temp.as_user('4');
select lives_ok(format('select decline_agreement(%L, %L)', pg_temp.open_id('4'), 'Not now'), 'a rep can decline');
select is(pg_temp.open_id('4'), null, 'it''s declined, so nothing is open');
select is(pg_temp.notices('1', 'agreement_declined'), 1::bigint, 'and owners are told');

select pg_temp.as_user('1');
select is(send_tier_agreements('ca000000-0000-4000-a000-000000000002', '2027-03-01'), 1,
  'after a rate change, everyone on the tier gets a new agreement');

-- A rep who joined after agreements started.
reset role;
insert into memberships (company_id, user_id, role, full_name) values
  ('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000006', 'sales', 'Nia');
set constraints all immediate;
set constraints all deferred;
set local role authenticated;
select pg_temp.as_user('1');
select is(assign_rep_tier('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000006',
  'ca000000-0000-4000-a000-000000000001', '2027-01-15'), 'sent', 'a new rep''s first tier comes with an agreement');
reset role;
delete from memberships where user_id = 'c9000000-0000-4000-a000-000000000006';
select is(pg_temp.latest('6'), 'cancelled', 'someone who leaves has their open agreement cancelled');
set local role authenticated;
select pg_temp.as_user('1');

-- ============================================================
-- Used templates, attached copies
-- ============================================================
select throws_ok($$ update agreement_templates set fields = '[]' where id = 'cb000000-0000-4000-a000-000000000001' $$,
  'AG410', null, 'a used template can''t be changed');
select throws_ok($$ delete from agreement_templates where id = 'cb000000-0000-4000-a000-000000000001' $$,
  'AG410', null, 'or deleted');
select lives_ok($$ update agreement_templates set retired_at = now() where id = 'cb000000-0000-4000-a000-000000000001' $$,
  'but it can be retired');
select is(assign_rep_tier('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000004',
  'ca000000-0000-4000-a000-000000000002'), 'set', 'without a ready template, tiers apply right away');

select throws_ok($$ select attach_signed_agreement('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000004',
  'Independent Contractor Agreement', '2026-06-01',
  'c8000000-0000-4000-a000-00000000000a/agreements/cc000000-0000-4000-a000-000000000002/cc000000-0000-4000-a000-000000000003.pdf',
  repeat('e', 64)) $$, 'AG422', null, 'attaching a copy needs the file');
select pg_temp.put_file('c8000000-0000-4000-a000-00000000000a/agreements/cc000000-0000-4000-a000-000000000002/cc000000-0000-4000-a000-000000000003.pdf');
select isnt(attach_signed_agreement('c8000000-0000-4000-a000-00000000000a', 'c9000000-0000-4000-a000-000000000004',
  'Independent Contractor Agreement', '2026-06-01',
  'c8000000-0000-4000-a000-00000000000a/agreements/cc000000-0000-4000-a000-000000000002/cc000000-0000-4000-a000-000000000003.pdf',
  repeat('e', 64)), null, 'an owner attaches a copy signed on paper');
select is((select source || ' ' || status || ' ' || tier_name from agreements where source = 'upload'), 'upload signed Tier 2',
  'it''s marked signed with her current tier');

-- ============================================================
-- Files
-- ============================================================
select pg_temp.as_user('3');
select ok(agreement_object_access('c8000000-0000-4000-a000-00000000000a/templates/cb000000-0000-4000-a000-000000000001.pdf', 'read'),
  'a rep can open the template of their agreement');
select ok(not agreement_object_access('c8000000-0000-4000-a000-00000000000a/templates/cb000000-0000-4000-a000-000000000001.pdf', 'insert'),
  'but can''t add files');
select pg_temp.as_user('2');
select ok(not agreement_object_access('c8000000-0000-4000-a000-00000000000a/templates/cb000000-0000-4000-a000-000000000001.pdf', 'read'),
  'an admin without the sales switch can''t open it');
select pg_temp.as_user('5');
select ok(not agreement_object_access('c8000000-0000-4000-a000-00000000000a/templates/cb000000-0000-4000-a000-000000000001.pdf', 'read'),
  'nor can another company');
select pg_temp.as_user('1');
select ok(not agreement_object_access('c8000000-0000-4000-a000-00000000000a/agreements/cc000000-0000-4000-a000-000000000002/cc000000-0000-4000-a000-000000000003.pdf', 'delete'),
  'a signed copy can''t be deleted');

-- ============================================================
-- Invites: a new rep's tier comes as an agreement
-- ============================================================
select lives_ok($$ insert into agreement_templates (company_id, name, storage_path, file_sha256, pages, fields) values (
  'c8000000-0000-4000-a000-00000000000a', 'Independent Contractor Agreement',
  'c8000000-0000-4000-a000-00000000000a/templates/cb000000-0000-4000-a000-000000000002.pdf', repeat('2', 64), '[{"w":612,"h":792}]',
  '[{"id":"a","type":"signature","signer":"rep","page":0,"x":0.1,"y":0.8,"w":0.3,"h":0.05},
    {"id":"b","type":"signature","signer":"owner","page":0,"x":0.6,"y":0.8,"w":0.3,"h":0.05}]') $$, 'a new template replaces the retired one');
reset role;
insert into invitations (id, company_id, email, role, token_hash) values
  ('cd000000-0000-4000-a000-000000000001', 'c8000000-0000-4000-a000-00000000000a', 'ag-7@test.local', 'sales', repeat('7', 64));
insert into invitation_sales_tiers (invitation_id, company_id, tier_id) values
  ('cd000000-0000-4000-a000-000000000001', 'c8000000-0000-4000-a000-00000000000a', 'ca000000-0000-4000-a000-000000000001');
set local role authenticated;
select pg_temp.as_user('7');
select lives_ok($$ select accept_invitation('cd000000-0000-4000-a000-000000000001') $$, 'a sales rep accepts an invite with a tier');
set constraints all immediate;
set constraints all deferred;
select is(pg_temp.latest('7'), 'waiting_rep', 'they get an agreement to sign');
select is(pg_temp.tier_of('7'), null, 'and no tier until it''s signed');
select is(pg_temp.notices('1', 'choose_tier'), 0::bigint, 'owners aren''t asked to choose a tier for them');

select * from finish();
rollback;
