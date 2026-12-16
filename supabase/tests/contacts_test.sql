-- Contacts: name rule, display name, search column.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into companies (id, name) values ('99999999-9999-9999-9999-999999999999', 'Search Co');
insert into contacts (id, company_id, kind, first_name, last_name, phone, email) values
  ('99999999-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999999', 'person', 'Pat', 'Smith', '(555) 123-4567', 'Pat@Example.com');
insert into contacts (id, company_id, kind, business_name) values
  ('99999999-0000-0000-0000-000000000002', '99999999-9999-9999-9999-999999999999', 'business', '  Acme Gutters ');

select is((select display_name from contacts where id = '99999999-0000-0000-0000-000000000001'), 'Pat Smith',
  'person display name is first + last');
select is((select display_name from contacts where id = '99999999-0000-0000-0000-000000000002'), 'Acme Gutters',
  'business display name is trimmed business name');
select is((select count(*)::int from contacts
           where company_id = '99999999-9999-9999-9999-999999999999' and search_text ilike '%5551234%'), 1,
  'search matches phone digits regardless of formatting');
select throws_ok(
  $$ insert into contacts (company_id, kind) values ('99999999-9999-9999-9999-999999999999', 'person') $$,
  '23514', null, 'person without a name is rejected');
select throws_ok(
  $$ insert into contacts (company_id, kind, first_name) values ('99999999-9999-9999-9999-999999999999', 'business', 'Pat') $$,
  '23514', null, 'business without a business name is rejected');

select * from finish();
rollback;
