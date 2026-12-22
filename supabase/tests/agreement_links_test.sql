-- Signing links (0028): who can make one, opening and signing without a sign-in, one sign wins,
-- newer links replace older ones, expiry, and closed agreements.
-- Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

insert into auth.users (id, email, email_confirmed_at, aud, role)
select ('c9100000-0000-4000-a000-00000000000' || n)::uuid, 'al-' || n || '@test.local', now(), 'authenticated', 'authenticated'
from generate_series(1, 5) n;
insert into companies (id, name) values
  ('c8100000-0000-4000-a000-00000000000a', 'Link Co'), ('c8100000-0000-4000-a000-00000000000b', 'Other Co');
insert into memberships (company_id, user_id, role, full_name) values
  ('c8100000-0000-4000-a000-00000000000a', 'c9100000-0000-4000-a000-000000000001', 'owner', 'Olive'),
  ('c8100000-0000-4000-a000-00000000000a', 'c9100000-0000-4000-a000-000000000002', 'admin', 'Ada'),
  ('c8100000-0000-4000-a000-00000000000a', 'c9100000-0000-4000-a000-000000000003', 'sales', 'Sal'),
  ('c8100000-0000-4000-a000-00000000000a', 'c9100000-0000-4000-a000-000000000004', 'sales', 'Sue'),
  ('c8100000-0000-4000-a000-00000000000b', 'c9100000-0000-4000-a000-000000000005', 'owner', 'Otto');
insert into sales_tiers (id, company_id, name, rate_bp) values
  ('ca100000-0000-4000-a000-000000000001', 'c8100000-0000-4000-a000-00000000000a', 'Tier 1', 1000);
insert into sales_settings (company_id, link_days) values ('c8100000-0000-4000-a000-00000000000a', 3);
insert into agreement_templates (id, company_id, name, storage_path, file_sha256, pages, fields) values (
  'cb100000-0000-4000-a000-000000000001', 'c8100000-0000-4000-a000-00000000000a', 'Independent Contractor Agreement',
  'c8100000-0000-4000-a000-00000000000a/templates/cb100000-0000-4000-a000-000000000001.pdf', repeat('1', 64), '[{"w":612,"h":792}]',
  '[{"id":"a","type":"signature","signer":"rep","page":0,"x":0.1,"y":0.8,"w":0.3,"h":0.05},
    {"id":"b","type":"signature","signer":"owner","page":0,"x":0.6,"y":0.8,"w":0.3,"h":0.05}]');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'c9100000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.hash(t text) returns text language sql as $$
  select encode(sha256(convert_to(t, 'UTF8')), 'hex')
$$;
create function pg_temp.url(t text) returns text language sql as $$
  select 'http://127.0.0.1:54321/storage/v1/object/sign/agreements/c8100000-0000-4000-a000-00000000000a/templates/cb100000-0000-4000-a000-000000000001.pdf?token=' || t
$$;
create function pg_temp.open_id(n text) returns uuid language sql security definer as $$
  select id from public.agreements where user_id = ('c9100000-0000-4000-a000-00000000000' || n)::uuid
    and status in ('waiting_rep', 'waiting_owner')
$$;
create function pg_temp.agreement(n text) returns public.agreements language sql security definer as $$
  select * from public.agreements where user_id = ('c9100000-0000-4000-a000-00000000000' || n)::uuid order by created_at desc limit 1
$$;
create function pg_temp.notices(n text, k text) returns bigint language sql security definer as $$
  select count(*) from public.notifications where user_id = ('c9100000-0000-4000-a000-00000000000' || n)::uuid and kind = k
$$;
create function pg_temp.age_links() returns void language sql security definer as $$
  update public.agreement_links set expires_at = now() - interval '1 minute'
$$;
grant execute on function pg_temp.as_user(text), pg_temp.hash(text), pg_temp.url(text), pg_temp.open_id(text),
  pg_temp.agreement(text), pg_temp.notices(text, text), pg_temp.age_links() to authenticated, anon;

-- Agreements for Sal and Sue.
set local role authenticated;
select pg_temp.as_user('1');
select assign_rep_tier('c8100000-0000-4000-a000-00000000000a', ('c9100000-0000-4000-a000-00000000000' || n)::uuid,
  'ca100000-0000-4000-a000-000000000001', current_date, true) from (values ('3'), ('4')) v(n);

-- ============================================================
-- Making links
-- ============================================================
select ok((select e between now() + interval '3 days' - interval '1 minute' and now() + interval '3 days'
  from create_agreement_link(pg_temp.open_id('3'), 'text', pg_temp.hash('sal-old'), pg_temp.url('x')) e), 'an owner makes a link, good for the company''s 3 days');
select lives_ok(format('select create_agreement_link(%L, %L, %L, %L)', pg_temp.open_id('3'), 'email', pg_temp.hash('sal-new'),
  pg_temp.url('y')), 'and a newer one');
select throws_ok(format('select create_agreement_link(%L, %L, %L, %L)', pg_temp.open_id('4'), 'email', pg_temp.hash('bad'),
  'https://evil.example/x?y'), 'AG422', null, 'the template link must be to this agreement''s template');
select throws_ok(format('select create_agreement_link(%L, %L, %L, %L)', pg_temp.open_id('4'), 'fax', pg_temp.hash('bad'),
  pg_temp.url('z')), 'AG422', null, 'only text and email');
select is((select count(*) from agreement_links)::int, 2, 'the owner sees the company''s links');
select lives_ok($$ update agreement_links set expires_at = now() + interval '30 days' $$, 'but can''t change them');
select is((select count(*) from agreement_links where expires_at > now() + interval '4 days')::int, 0, 'nothing changed');

select pg_temp.as_user('2');
select throws_ok(format('select create_agreement_link(%L, %L, %L, %L)', pg_temp.open_id('4'), 'text', pg_temp.hash('ada'),
  pg_temp.url('z')), 'AG404', null, 'an admin without the sales switch can''t make one');
select pg_temp.as_user('3');
select throws_ok(format('select create_agreement_link(%L, %L, %L, %L)', pg_temp.open_id('3'), 'text', pg_temp.hash('sal'),
  pg_temp.url('z')), 'AG404', null, 'nor can the rep');
select is((select count(*) from agreement_links)::int, 0, 'and the rep can''t see links');
select pg_temp.as_user('5');
select throws_ok(format('select create_agreement_link(%L, %L, %L, %L)', pg_temp.open_id('4'), 'text', pg_temp.hash('otto'),
  pg_temp.url('z')), 'AG404', null, 'nor another company');
reset role;
update role_permissions set allowed = true where company_id = 'c8100000-0000-4000-a000-00000000000a' and role = 'admin'
  and permission = 'manage_sales';
set local role authenticated;
select pg_temp.as_user('2');
select lives_ok(format('select create_agreement_link(%L, %L, %L, %L)', pg_temp.open_id('4'), 'text', pg_temp.hash('sue'),
  pg_temp.url('z')), 'an admin with the sales switch can');

-- ============================================================
-- Opening and signing without a sign-in
-- ============================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select state from open_agreement_link('sal-new')), 'sign', 'the newest link opens for signing, no sign-in');
select is((select row(title, company_name, rep_name, tier_name, rate_bp, method)::text from open_agreement_link('sal-new')),
  '("Independent Contractor Agreement","Link Co",Sal,"Tier 1",1000,email)', 'with what''s agreed');
select isnt((select fields from open_agreement_link('sal-new')), null, 'and the boxes');
select is((select state from open_agreement_link('sal-old')), 'replaced', 'the older link says a newer one was sent');
select is((select template_url from open_agreement_link('sal-old')), null, 'and gives no document');
select is((select count(*) from open_agreement_link('nope'))::int, 0, 'an unknown link shows nothing');
select throws_ok($$ select sign_agreement_by_link('sal-old', 'data:image/png;base64,AAAA', 'Sal') $$, 'AL411', null,
  'the older link can''t sign');
select throws_ok($$ select sign_agreement_by_link('nope', 'data:image/png;base64,AAAA', 'Sal') $$, 'AL404', null,
  'nor an unknown one');
select throws_ok($$ select sign_agreement_by_link('sal-new', null, 'Sal') $$, 'AG422', null, 'a signature is needed');
select lives_ok($$ select sign_agreement_by_link('sal-new', 'data:image/png;base64,AAAA', 'Sal Rep', '1.2.3.4', 'Phone') $$,
  'the rep signs with the link');
select is((select row(status, rep_signed_name, rep_method, rep_ip)::text from pg_temp.agreement('3')),
  '(waiting_owner,"Sal Rep",email,1.2.3.4)', 'it waits for an owner, noting it was signed by email link');
select is(pg_temp.notices('1', 'countersign'), 1::bigint, 'owners are told');
select is(pg_temp.notices('3', 'sign_agreement'), 0::bigint, 'and the rep''s in-app notice is gone');
select throws_ok($$ select sign_agreement_by_link('sal-new', 'data:image/png;base64,AAAA', 'Sal') $$, 'AL409', null,
  'signing again says it''s already signed');
select is((select state from open_agreement_link('sal-new')), 'signed', 'and the link shows that');

-- In the app, too.
set local role authenticated;
select pg_temp.as_user('3');
select throws_ok(format('select sign_agreement_as_rep(%L, %L, %L)', pg_temp.open_id('3'), 'data:image/png;base64,AAAA', 'Sal'),
  'AG409', null, 'the in-app page can''t sign it again either');

-- Sue signs in the app; her link then says signed.
select pg_temp.as_user('4');
select lives_ok(format('select sign_agreement_as_rep(%L, %L, %L)', pg_temp.open_id('4'), 'data:image/png;base64,AAAA', 'Sue'),
  'a rep signs in the app');
select is((pg_temp.agreement('4')).rep_method, 'app', 'noted as signed in the app');
set local role anon;
select throws_ok($$ select sign_agreement_by_link('sue', 'data:image/png;base64,AAAA', 'Sue') $$, 'AL409', null,
  'then her link says it''s already signed');

-- ============================================================
-- Expired and closed
-- ============================================================
set local role authenticated;
select pg_temp.as_user('1');
select cancel_agreement(pg_temp.open_id('4'));
select assign_rep_tier('c8100000-0000-4000-a000-00000000000a', 'c9100000-0000-4000-a000-000000000004',
  'ca100000-0000-4000-a000-000000000001', current_date, true);
select create_agreement_link(pg_temp.open_id('4'), 'text', pg_temp.hash('sue-2'), pg_temp.url('w'));
select pg_temp.age_links();
set local role anon;
select throws_ok($$ select decline_agreement_by_link('sue-2', 'no') $$, 'AL410', null, 'an expired link can''t be used');
select is((select state from open_agreement_link('sue')), 'closed', 'a link to a cancelled agreement says so');

select * from finish();
rollback;
