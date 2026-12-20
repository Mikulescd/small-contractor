-- Tap to text: wording, who is reminded, and the record of opened texts (0022). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users (id, email, aud, role)
select ('b1000000-0000-4000-a000-00000000000' || n)::uuid, 'tt-' || n || '@test.local', 'authenticated', 'authenticated'
from generate_series(1, 6) n;
insert into companies (id, name) values
  ('b0000000-0000-4000-a000-00000000000a', 'Text Co'), ('b0000000-0000-4000-a000-00000000000b', 'Other Co');
insert into memberships (company_id, user_id, role, full_name) values
  ('b0000000-0000-4000-a000-00000000000a', 'b1000000-0000-4000-a000-000000000001', 'owner', 'Olive'),
  ('b0000000-0000-4000-a000-00000000000a', 'b1000000-0000-4000-a000-000000000002', 'office', 'Otis'),
  ('b0000000-0000-4000-a000-00000000000a', 'b1000000-0000-4000-a000-000000000003', 'sales', 'Sal'),
  ('b0000000-0000-4000-a000-00000000000a', 'b1000000-0000-4000-a000-000000000004', 'crew', 'Lee'),
  ('b0000000-0000-4000-a000-00000000000a', 'b1000000-0000-4000-a000-000000000005', 'crew', 'Cruz'),
  ('b0000000-0000-4000-a000-00000000000b', 'b1000000-0000-4000-a000-000000000006', 'owner', 'Otto');
insert into contacts (id, company_id, first_name) values ('bc000000-0000-4000-a000-00000000000a', 'b0000000-0000-4000-a000-00000000000a', 'Cust');
insert into jobs (id, company_id, contact_id, title) values
  ('be000000-0000-4000-a000-000000000001', 'b0000000-0000-4000-a000-00000000000a', 'bc000000-0000-4000-a000-00000000000a', 'Job 1');
insert into crews (id, company_id, name) values ('bf000000-0000-4000-a000-000000000001', 'b0000000-0000-4000-a000-00000000000a', 'Crew 1');
insert into crew_members (crew_id, user_id, company_id) values
  ('bf000000-0000-4000-a000-000000000001', 'b1000000-0000-4000-a000-000000000004', 'b0000000-0000-4000-a000-00000000000a'),
  ('bf000000-0000-4000-a000-000000000001', 'b1000000-0000-4000-a000-000000000005', 'b0000000-0000-4000-a000-00000000000a');
update crews set leader_user_id = 'b1000000-0000-4000-a000-000000000004' where id = 'bf000000-0000-4000-a000-000000000001';
insert into job_visits (id, company_id, job_id, crew_id, start_date, end_date) values
  ('bb000000-0000-4000-a000-000000000001', 'b0000000-0000-4000-a000-00000000000a', 'be000000-0000-4000-a000-000000000001',
   'bf000000-0000-4000-a000-000000000001', '2027-01-05', '2027-01-07');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'b1000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
create function pg_temp.open_text(p_audience text) returns void language sql as $$
  insert into visit_texts (company_id, job_id, visit_id, audience)
  values ('b0000000-0000-4000-a000-00000000000a', 'be000000-0000-4000-a000-000000000001', 'bb000000-0000-4000-a000-000000000001', p_audience)
$$;
grant execute on function pg_temp.open_text(text) to authenticated;
set local role authenticated;

-- Wording
select pg_temp.as_user('2');
with x as (update companies set crew_text = 'Hi' returning 1) select is(count(*)::int, 0, 'office cannot change the wording') from x;
select pg_temp.as_user('1');
with x as (update companies set crew_text = 'Hi' returning 1) select is(count(*)::int, 1, 'an owner can') from x;
select throws_ok($$ update companies set leader_text = '' $$, '23514', null, 'wording cannot be blank');

-- Opened texts
select pg_temp.as_user('2');
select lives_ok($$ select pg_temp.open_text('leaders') $$, 'office can open the leaders'' text');
select lives_ok($$ select pg_temp.open_text('crew') $$, 'office can open the crew''s text');
select is((select array_agg(distinct opened_by) from visit_texts), array['b1000000-0000-4000-a000-000000000002'::uuid], 'recorded as them');
select throws_ok($$ insert into visit_texts (company_id, job_id, visit_id, audience, opened_by) values
  ('b0000000-0000-4000-a000-00000000000a', 'be000000-0000-4000-a000-000000000001', 'bb000000-0000-4000-a000-000000000001', 'crew',
   'b1000000-0000-4000-a000-000000000001') $$, '42501', null, 'not as someone else');
with x as (delete from visit_texts returning 1) select is(count(*)::int, 0, 'and the record stays') from x;
select pg_temp.as_user('3');
select throws_ok($$ select pg_temp.open_text('leaders') $$, '42501', null, 'sales cannot');
select pg_temp.as_user('4');
select lives_ok($$ select pg_temp.open_text('crew') $$, 'the crew''s leader can text the crew');
select throws_ok($$ select pg_temp.open_text('leaders') $$, '42501', null, 'but not the sales rep and leader');
select pg_temp.as_user('5');
select throws_ok($$ select pg_temp.open_text('crew') $$, '42501', null, 'other crew members cannot');
select is((select count(*)::int from visit_texts), 3, 'crew on the job can see who opened one');
select pg_temp.as_user('6');
select is((select count(*)::int from visit_texts), 0, 'another company sees nothing');

-- Who is reminded
select pg_temp.as_user('1');
select throws_ok($$ update jobs set text_sender_user_id = 'b1000000-0000-4000-a000-000000000006' $$, '23503', null, 'not someone from another company');
select throws_ok($$ update jobs set text_sender_role = 'crew' $$, '23514', null, 'only admin or office as a role');
update jobs set text_sender_user_id = 'b1000000-0000-4000-a000-000000000002';
select is((select count(*)::int from job_assignments), 0, 'office who see every job are not assigned');
update jobs set text_sender_user_id = null;
update role_permissions set allowed = false where role = 'office' and permission = 'view_all_jobs';
update jobs set text_sender_user_id = 'b1000000-0000-4000-a000-000000000002';
select is((select count(*)::int from job_assignments), 1, 'office limited to their own jobs are, so they can open it');
select throws_ok($$ update jobs set text_sender_role = 'office' $$, '23514', null, 'a person or a role, not both');
delete from memberships where user_id = 'b1000000-0000-4000-a000-000000000002';
select is((select text_sender_user_id from jobs), null, 'someone who leaves the team is cleared');
select is((select count(*)::int from visit_texts where opened_by is null), 2, 'and their opened texts are kept');

select * from finish();
rollback;
