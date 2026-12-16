-- 0005: contact display name, fast search, and a "must have a name" rule.

create extension if not exists pg_trgm with schema extensions;

-- Every contact needs a name: people need a first or last name, businesses a business name.
alter table contacts add constraint contacts_name_required check (
  (kind = 'person'   and length(trim(coalesce(first_name, '') || coalesce(last_name, ''))) > 0) or
  (kind = 'business' and length(trim(coalesce(business_name, ''))) > 0)
);

-- What lists show and sort by.
alter table contacts add column display_name text generated always as (
  case
    when kind = 'business' then trim(business_name)
    else trim(coalesce(first_name, '') || ' ' || coalesce(last_name, ''))
  end
) stored;

-- One lowercase column to search: names, email, and phone digits only
-- (so "555-1234", "(555) 1234" and "5551234" all match).
alter table contacts add column search_text text generated always as (
  lower(
    coalesce(first_name, '') || ' ' || coalesce(last_name, '') || ' ' ||
    coalesce(business_name, '') || ' ' || coalesce(email, '') || ' ' ||
    regexp_replace(coalesce(phone, ''), '\D', '', 'g')
  )
) stored;

create index contacts_search_trgm on contacts using gin (search_text extensions.gin_trgm_ops);
create index contacts_company_display_name on contacts (company_id, lower(display_name));
