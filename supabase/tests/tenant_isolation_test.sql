-- Proof that company A can never read or change company B's data.
--
-- Instead of listing tables by hand, the probes run against EVERY table in the public schema
-- that has a company_id column, so a table added later is covered automatically (and the
-- "fixtures cover every table" check fails until test rows are added for it here).
--
-- For each probe, a company A user (owner = most access, crew = least) tries to:
--   read B rows, update B rows, delete B rows, insert rows into B, move A rows into B.
-- Each attempt runs in a savepoint that is always rolled back, so probes can't affect each other.
-- The schema guards at the end catch the usual ways tenancy breaks: a table without RLS or
-- company_id, a policy open to anon, a view that skips RLS, a new SECURITY DEFINER function.
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

-- =====================================================================
-- Fixtures (as postgres, bypassing RLS): one row in every company-scoped table, for A and B
-- =====================================================================
insert into auth.users (id, email, aud, role) values
  ('fa000000-0000-4000-a000-000000000001', 'iso-owner-a@test.local', 'authenticated', 'authenticated'),
  ('fa000000-0000-4000-a000-000000000002', 'iso-crew-a@test.local',  'authenticated', 'authenticated'),
  ('fb000000-0000-4000-a000-000000000001', 'iso-owner-b@test.local', 'authenticated', 'authenticated'),
  ('fb000000-0000-4000-a000-000000000002', 'iso-crew-b@test.local',  'authenticated', 'authenticated'),
  ('fa000000-0000-4000-a000-000000000003', 'iso-sales-a@test.local', 'authenticated', 'authenticated'),
  ('fb000000-0000-4000-a000-000000000003', 'iso-sales-b@test.local', 'authenticated', 'authenticated');

insert into companies (id, name) values
  ('f0000000-0000-4000-a000-00000000000a', 'Iso A Roofing'),
  ('f0000000-0000-4000-a000-00000000000b', 'Iso B Roofing');
insert into memberships (company_id, user_id, role) values
  ('f0000000-0000-4000-a000-00000000000a', 'fa000000-0000-4000-a000-000000000001', 'owner'),
  ('f0000000-0000-4000-a000-00000000000a', 'fa000000-0000-4000-a000-000000000002', 'crew'),
  ('f0000000-0000-4000-a000-00000000000b', 'fb000000-0000-4000-a000-000000000001', 'owner'),
  ('f0000000-0000-4000-a000-00000000000b', 'fb000000-0000-4000-a000-000000000002', 'crew'),
  ('f0000000-0000-4000-a000-00000000000a', 'fa000000-0000-4000-a000-000000000003', 'sales'),
  ('f0000000-0000-4000-a000-00000000000b', 'fb000000-0000-4000-a000-000000000003', 'sales');

insert into contacts (id, company_id, first_name, phone) values
  ('fc000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 'Alma', '3035550001'),
  ('fc000000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 'Bert', '7135550001');
insert into properties (id, company_id, contact_id, street) values
  ('fd000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 'fc000000-0000-4000-a000-00000000000a', '1 A St'),
  ('fd000000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 'fc000000-0000-4000-a000-00000000000b', '1 B St');
insert into jobs (id, company_id, contact_id, property_id, title) values
  ('fe000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 'fc000000-0000-4000-a000-00000000000a', 'fd000000-0000-4000-a000-00000000000a', 'A job'),
  ('fe000000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 'fc000000-0000-4000-a000-00000000000b', 'fd000000-0000-4000-a000-00000000000b', 'B job');
insert into job_values (job_id, company_id, estimated_value_cents) values
  ('fe000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 100000),
  ('fe000000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 200000);
insert into company_warranties (company_id, storage_path, file_url, pages) values
  ('f0000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a/f6000000-0000-4000-a000-00000000000a.pdf', 'https://a', '[{"w":1,"h":1}]'),
  ('f0000000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b/f6000000-0000-4000-a000-00000000000b.pdf', 'https://b', '[{"w":1,"h":1}]');
insert into contract_templates (company_id, name, storage_path, file_sha256, pages) values
  ('f0000000-0000-4000-a000-00000000000a', 'A contract', 'f0000000-0000-4000-a000-00000000000a/templates/f7000000-0000-4000-a000-00000000000a.pdf', repeat('a', 64), '[{"w":1,"h":1}]'),
  ('f0000000-0000-4000-a000-00000000000b', 'B contract', 'f0000000-0000-4000-a000-00000000000b/templates/f7000000-0000-4000-a000-00000000000b.pdf', repeat('b', 64), '[{"w":1,"h":1}]');
insert into scope_items (id, company_id, section, name) values
  ('f5000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 'roofing', 'A item'),
  ('f5000000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 'roofing', 'B item');
insert into job_scope (job_id, item_id, company_id) values
  ('fe000000-0000-4000-a000-00000000000a', 'f5000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a'),
  ('fe000000-0000-4000-a000-00000000000b', 'f5000000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b');
insert into job_contracts (job_id, company_id, notes) values
  ('fe000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 'A notes'),
  ('fe000000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 'B notes');
insert into company_holidays (company_id, day, name) values
  ('f0000000-0000-4000-a000-00000000000a', '2027-07-05', 'A day'), ('f0000000-0000-4000-a000-00000000000b', '2027-07-05', 'B day');
insert into customer_documents (id, company_id, job_id, title, has_owner2, rep_user_id, details, pages, fields, filled_path, filled_sha256)
select ('f8000000-0000-4000-a000-00000000000' || s)::uuid, ('f0000000-0000-4000-a000-00000000000' || s)::uuid,
  ('fe000000-0000-4000-a000-00000000000' || s)::uuid, upper(s) || ' document', false,
  (case s when 'a' then 'fa000000-0000-4000-a000-000000000001' else 'fb000000-0000-4000-a000-000000000001' end)::uuid,
  '{}', '[{"w":1,"h":1}]', '[]',
  'f0000000-0000-4000-a000-00000000000' || s || '/documents/f8000000-0000-4000-a000-00000000000' || s || '/f9000000-0000-4000-a000-00000000000' || s || '.pdf',
  repeat(s, 64)
from unnest(array['a', 'b']) s;
insert into customer_document_parts (document_id, company_id, template_id, position, name, template_sha256)
select d.id, d.company_id, t.id, 1, t.name, t.file_sha256
from customer_documents d join contract_templates t on t.company_id = d.company_id
where d.company_id in ('f0000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000b');
insert into customer_document_signatures (company_id, document_id, signer, name, signature, method)
select company_id, id, 'owner1', 'Owner', 'data:image/png;base64,AA==', 'in_person' from customer_documents
where company_id in ('f0000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000b');
insert into customer_document_marks (company_id, document_id, signer, field_id, kind, image, placed_at)
select company_id, id, 'owner1', 'box', 'signature', 'data:image/png;base64,AA==', now() from customer_documents
where company_id in ('f0000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000b');
insert into customer_document_links (company_id, document_id, purpose, signer, method, token_hash, pdf_url, expires_at)
select company_id, id, 'sign', 'owner1', 'text', repeat(right(id::text, 1), 64), 'https://x', now() + interval '1 day' from customer_documents
where company_id in ('f0000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000b');
insert into job_assignments (job_id, user_id, company_id) values
  ('fe000000-0000-4000-a000-00000000000a', 'fa000000-0000-4000-a000-000000000002', 'f0000000-0000-4000-a000-00000000000a'),
  ('fe000000-0000-4000-a000-00000000000b', 'fb000000-0000-4000-a000-000000000002', 'f0000000-0000-4000-a000-00000000000b');
insert into job_activity (company_id, job_id, user_id, kind, body) values
  ('f0000000-0000-4000-a000-00000000000a', 'fe000000-0000-4000-a000-00000000000a', 'fa000000-0000-4000-a000-000000000001', 'note', 'A note'),
  ('f0000000-0000-4000-a000-00000000000b', 'fe000000-0000-4000-a000-00000000000b', 'fb000000-0000-4000-a000-000000000001', 'note', 'B note');
insert into job_files (company_id, job_id, storage_path, kind, uploaded_by) values
  ('f0000000-0000-4000-a000-00000000000a', 'fe000000-0000-4000-a000-00000000000a',
   'f0000000-0000-4000-a000-00000000000a/fe000000-0000-4000-a000-00000000000a/a.jpg', 'photo', 'fa000000-0000-4000-a000-000000000001'),
  ('f0000000-0000-4000-a000-00000000000b', 'fe000000-0000-4000-a000-00000000000b',
   'f0000000-0000-4000-a000-00000000000b/fe000000-0000-4000-a000-00000000000b/b.jpg', 'photo', 'fb000000-0000-4000-a000-000000000001');
insert into crews (id, company_id, name) values
  ('ff000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 'A crew'),
  ('ff000000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 'B crew');
insert into crew_members (crew_id, user_id, company_id) values
  ('ff000000-0000-4000-a000-00000000000a', 'fa000000-0000-4000-a000-000000000002', 'f0000000-0000-4000-a000-00000000000a'),
  ('ff000000-0000-4000-a000-00000000000b', 'fb000000-0000-4000-a000-000000000002', 'f0000000-0000-4000-a000-00000000000b');
insert into crew_workers (id, company_id, name, phone) values
  ('fb100000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 'A worker', '3035550009'),
  ('fb100000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 'B worker', '7135550009');
insert into crew_worker_members (crew_id, worker_id, company_id) values
  ('ff000000-0000-4000-a000-00000000000a', 'fb100000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a'),
  ('ff000000-0000-4000-a000-00000000000b', 'fb100000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b');
insert into job_crews (job_id, crew_id, company_id) values
  ('fe000000-0000-4000-a000-00000000000a', 'ff000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a'),
  ('fe000000-0000-4000-a000-00000000000b', 'ff000000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b');
insert into job_visits (company_id, job_id, crew_id, start_date, end_date) values
  ('f0000000-0000-4000-a000-00000000000a', 'fe000000-0000-4000-a000-00000000000a', 'ff000000-0000-4000-a000-00000000000a', '2027-01-05', '2027-01-06'),
  ('f0000000-0000-4000-a000-00000000000b', 'fe000000-0000-4000-a000-00000000000b', 'ff000000-0000-4000-a000-00000000000b', '2027-01-05', '2027-01-06');
insert into visit_texts (company_id, job_id, visit_id, audience)
select company_id, job_id, id, 'crew' from job_visits
where company_id in ('f0000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000b');
insert into notifications (company_id, user_id, job_id, kind, title, body) values
  ('f0000000-0000-4000-a000-00000000000a', 'fa000000-0000-4000-a000-000000000001', 'fe000000-0000-4000-a000-00000000000a', 'reminder', 'A job', 'A'),
  ('f0000000-0000-4000-a000-00000000000b', 'fb000000-0000-4000-a000-000000000001', 'fe000000-0000-4000-a000-00000000000b', 'reminder', 'B job', 'B');
insert into push_subscriptions (company_id, user_id, endpoint, p256dh, auth) values
  ('f0000000-0000-4000-a000-00000000000a', 'fa000000-0000-4000-a000-000000000001', 'https://push.example/iso-a', 'k', 'a'),
  ('f0000000-0000-4000-a000-00000000000b', 'fb000000-0000-4000-a000-000000000001', 'https://push.example/iso-b', 'k', 'b');
insert into job_inspections (job_id, company_id, final_date) values
  ('fe000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', '2027-01-12'), ('fe000000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', '2027-01-12');
insert into company_settings (company_id, training_url) values
  ('f0000000-0000-4000-a000-00000000000a', 'https://a.example'), ('f0000000-0000-4000-a000-00000000000b', 'https://b.example');
insert into integration_credentials (company_id, provider, secret_id) values
  ('f0000000-0000-4000-a000-00000000000a', 'docusign', gen_random_uuid()), ('f0000000-0000-4000-a000-00000000000b', 'docusign', gen_random_uuid());
insert into invitations (company_id, email, role, token_hash) values
  ('f0000000-0000-4000-a000-00000000000a', 'invitee-a@test.local', 'crew', encode(sha256('iso-a'::bytea), 'hex')),
  ('f0000000-0000-4000-a000-00000000000b', 'invitee-b@test.local', 'crew', encode(sha256('iso-b'::bytea), 'hex'));
insert into invitations (id, company_id, email, role, token_hash) values
  ('fb200000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 'rep-a@test.local', 'sales', encode(sha256('iso-rep-a'::bytea), 'hex')),
  ('fb200000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 'rep-b@test.local', 'sales', encode(sha256('iso-rep-b'::bytea), 'hex'));
insert into sales_tiers (id, company_id, name, rate_bp) values
  ('fb300000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 'A tier', 1000),
  ('fb300000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 'B tier', 1000);
insert into sales_rep_tiers (company_id, user_id, tier_id) values
  ('f0000000-0000-4000-a000-00000000000a', 'fa000000-0000-4000-a000-000000000003', 'fb300000-0000-4000-a000-00000000000a'),
  ('f0000000-0000-4000-a000-00000000000b', 'fb000000-0000-4000-a000-000000000003', 'fb300000-0000-4000-a000-00000000000b');
insert into invitation_sales_tiers (invitation_id, company_id, tier_id) values
  ('fb200000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 'fb300000-0000-4000-a000-00000000000a'),
  ('fb200000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 'fb300000-0000-4000-a000-00000000000b');
insert into sales_settings (company_id) values
  ('f0000000-0000-4000-a000-00000000000a'), ('f0000000-0000-4000-a000-00000000000b');
insert into agreement_templates (id, company_id, name, storage_path, file_sha256, pages) values
  ('fb400000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000a', 'A agreement', 'f0000000-0000-4000-a000-00000000000a/templates/fb400000-0000-4000-a000-00000000000a.pdf', repeat('a', 64), '[{"w":612,"h":792}]'),
  ('fb400000-0000-4000-a000-00000000000b', 'f0000000-0000-4000-a000-00000000000b', 'B agreement', 'f0000000-0000-4000-a000-00000000000b/templates/fb400000-0000-4000-a000-00000000000b.pdf', repeat('b', 64), '[{"w":612,"h":792}]');
insert into agreements (company_id, title, template_id, user_id, effective_date, status) values
  ('f0000000-0000-4000-a000-00000000000a', 'A agreement', 'fb400000-0000-4000-a000-00000000000a', 'fa000000-0000-4000-a000-000000000003', '2027-01-01', 'waiting_rep'),
  ('f0000000-0000-4000-a000-00000000000b', 'B agreement', 'fb400000-0000-4000-a000-00000000000b', 'fb000000-0000-4000-a000-000000000003', '2027-01-01', 'waiting_rep');
insert into agreement_links (company_id, agreement_id, method, token_hash, template_url, expires_at)
select company_id, id, 'text', encode(sha256(convert_to(id::text, 'UTF8')), 'hex'), 'x', now() + interval '1 day' from agreements;

-- =====================================================================
-- Probe machinery
-- =====================================================================
-- Every table in public that carries company_id.
create temp table scoped as
  select c.relname::text as tbl
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
    and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'company_id' and not a.attisdropped);

-- One company B row per table, re-keyed, ready to be inserted by an attacker.
create temp table b_rows (tbl text primary key, row jsonb not null, insert_sql text not null);
create temp table coverage (tbl text primary key, a_rows int not null, b_rows int not null);
do $$
declare t text; r jsonb; cols text;
begin
  for t in select tbl from scoped loop
    execute format('insert into coverage select %L, count(*) filter (where company_id = %L), count(*) filter (where company_id = %L) from public.%I',
      t, 'f0000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000b', t);
    execute format('select to_jsonb(x) from public.%I x where company_id = %L limit 1', t, 'f0000000-0000-4000-a000-00000000000b') into r;
    continue when r is null;
    if r ? 'id' then r := jsonb_set(r, '{id}', to_jsonb(gen_random_uuid())); end if;
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns
    where table_schema = 'public' and table_name = t and is_generated = 'NEVER' and identity_generation is null;
    insert into b_rows values (t, r, format(
      'with x as (insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, (select row from b_rows where tbl = %1$L)) returning 1) select count(*) from x',
      t, cols));
  end loop;
end $$;

-- Every probe attempt, for the "probes are valid SQL" check.
create temp table probe_log (probe text, tbl text, outcome text);
grant select on scoped, b_rows to authenticated, anon;
grant insert, select on probe_log to authenticated, anon;

-- Runs a statement template against every scoped table as the CURRENT role and returns the
-- tables where it touched rows (as "table=count"). %1$I = table; $1 = company B; $2 = company A.
-- A template of 'INSERT' uses the per-table insert of a B row. Errors count as blocked.
create function pg_temp.probe(p_name text, p_template text) returns text[] language plpgsql as $$
declare t text; n bigint; v_sql text; bad text[] := '{}';
begin
  for t in select tbl from scoped order by tbl loop
    v_sql := case when p_template = 'INSERT' then (select insert_sql from b_rows where tbl = t) else format(p_template, t) end;
    begin
      execute v_sql into n using 'f0000000-0000-4000-a000-00000000000b'::uuid, 'f0000000-0000-4000-a000-00000000000a'::uuid;
      if n > 0 then bad := bad || (t || '=' || n); end if;
      raise exception using errcode = 'PX001', message = 'undo';
    exception
      when sqlstate 'PX001' then insert into probe_log values (p_name, t, 'ran');
      when others then insert into probe_log values (p_name, t, sqlstate);
    end;
  end loop;
  return bad;
end $$;

-- Tables a probe result does not mention (i.e. where it touched no rows).
create function pg_temp.untouched(p_bad text[]) returns text[] language sql as $$
  select array_agg(tbl order by tbl) from scoped where tbl not in (select split_part(x, '=', 1) from unnest(p_bad) x)
$$;

-- $1 = B, $2 = A
create temp table probes (name text primary key, template text not null);
insert into probes values
  ('read',   'select count(*) from public.%1$I where company_id is distinct from $2'),
  ('update', 'with x as (update public.%1$I set company_id = company_id where company_id is distinct from $2 returning 1) select count(*) from x'),
  ('delete', 'with x as (delete from public.%1$I where company_id is distinct from $2 returning 1) select count(*) from x'),
  ('insert', 'INSERT'),
  ('move',   'with x as (update public.%1$I set company_id = $1 where company_id = $2 returning 1) select count(*) from x');
grant select on probes to authenticated, anon;

-- =====================================================================
-- Sanity: the probes are real
-- =====================================================================
select is((select array_agg(tbl order by tbl) from coverage where a_rows = 0 or b_rows = 0), null,
  'fixtures have company A and company B rows in every company-scoped table');
select ok((select count(*) from scoped) >= 8, 'found the company-scoped tables (' || (select string_agg(tbl, ', ' order by tbl) from scoped) || ')');

-- As postgres (no RLS) every probe must run without SQL errors, and read/update/insert must hit rows.
select is(pg_temp.untouched(pg_temp.probe('ctl_' || name, template)), null,
  'control: "' || name || '" probe reaches B rows in every table when RLS is bypassed')
from probes where name in ('read', 'update') order by name;
do $$ begin perform pg_temp.probe('ctl_' || name, template) from probes where name not in ('read', 'update'); end $$;
select is(
  (select array_agg(distinct probe || ':' || tbl || ':' || outcome) from probe_log
   where probe like 'ctl_%' and outcome like '42%'),
  null, 'control: every probe is valid SQL for every table');
select is(
  (select array_agg(tbl order by tbl) from probe_log where probe = 'ctl_insert' and outcome not in ('ran', '23505')),
  null, 'control: a B row can be re-inserted into every table when RLS is bypassed');

-- =====================================================================
-- Owner of company A (the most access a tenant user has)
-- =====================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-a000-000000000001","role":"authenticated"}', true);

select is(pg_temp.untouched(pg_temp.probe('own_read', 'select count(*) from public.%1$I where company_id = $2')), null,
  'owner A can read their own rows in every table (so "sees nothing of B" is not vacuous)');
select is(pg_temp.probe('owner_' || name, template), '{}'::text[], 'owner A: ' || name || ' company B rows — blocked in every table')
from probes order by name;
select is((select count(*)::int from companies where id <> 'f0000000-0000-4000-a000-00000000000a'), 0, 'owner A sees no other company');
with x as (update companies set name = 'pwned' where id = 'f0000000-0000-4000-a000-00000000000b' returning 1)
select is(count(*)::int, 0, 'owner A cannot rename company B') from x;
with x as (delete from companies where id = 'f0000000-0000-4000-a000-00000000000b' returning 1)
select is(count(*)::int, 0, 'owner A cannot delete company B') from x;
select is(array(select public.my_company_ids()), array['f0000000-0000-4000-a000-00000000000a'::uuid], 'my_company_ids() returns only A');
select ok(not public.has_role('f0000000-0000-4000-a000-00000000000b', array['owner','admin','sales','office','crew']::public.user_role[])
       and not public.is_staff('f0000000-0000-4000-a000-00000000000b')
       and not public.is_admin('f0000000-0000-4000-a000-00000000000b')
       and not public.is_assigned_to_job('fe000000-0000-4000-a000-00000000000b'),
  'role helpers grant owner A nothing in company B');
select ok(not public.job_file_object_access('f0000000-0000-4000-a000-00000000000b/fe000000-0000-4000-a000-00000000000b/b.jpg')
       and not public.job_file_object_access('f0000000-0000-4000-a000-00000000000a/fe000000-0000-4000-a000-00000000000b/b.jpg'),
  'storage access helper refuses B paths, even with A''s company id in front');
select is((select count(*)::int from storage.objects where name like 'f0000000-0000-4000-a000-00000000000b/%'), 0,
  'owner A sees no company B storage objects');
reset role;

-- =====================================================================
-- Crew in company A (least access)
-- =====================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-a000-000000000002","role":"authenticated"}', true);
select is(pg_temp.probe('crew_' || name, template), '{}'::text[], 'crew A: ' || name || ' company B rows — blocked in every table')
from probes order by name;
select is(array(select x from (select public.my_assigned_contact_ids() union all select public.my_assigned_property_ids()) t(x) order by x),
  array['fc000000-0000-4000-a000-00000000000a', 'fd000000-0000-4000-a000-00000000000a']::uuid[],
  'crew A''s assigned-record helpers return only A records');
reset role;

-- =====================================================================
-- Not signed in
-- =====================================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(pg_temp.probe('anon_read', 'select count(*) from public.%1$I'), '{}'::text[], 'anon reads nothing from any company-scoped table');
select throws_ok($$ select count(*) from companies $$, '42501', null, 'anon has no access to companies at all');
reset role;

-- =====================================================================
-- Schema guards: keep it this way as the app grows
-- =====================================================================
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  null, 'every public table has row level security enabled');
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname <> 'companies'
     and not exists (select 1 from information_schema.columns k
                     where k.table_schema = 'public' and k.table_name = c.relname and k.column_name = 'company_id'
                       and k.data_type = 'uuid' and k.is_nullable = 'NO')),
  null, 'every business table has company_id uuid not null');
select is(
  (select array_agg(tablename || '.' || policyname) from pg_policies
   where (schemaname = 'public' or (schemaname = 'storage' and tablename = 'objects'))
     and roles && array['public', 'anon']::name[]),
  null, 'no policy on app tables or storage objects is open to anon/public');
select is(
  (select array_agg(c.relname::text) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('v', 'm')
     and not coalesce(c.reloptions @> array['security_invoker=true'], false)),
  null, 'no public view bypasses RLS (views must use security_invoker)');
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosecdef),
  array['accept_invitation', 'agreement_object_access', 'assign_rep_tier', 'attach_signed_agreement', 'can_access_contact', 'can_access_job', 'can_see_all_jobs', 'can_see_customer_document',
        'cancel_agreement', 'cancel_customer_document', 'clear_choose_tier_notice', 'companies_after_insert', 'create_agreement_link', 'create_company', 'create_customer_copy_link',
        'create_customer_document', 'create_customer_sign_link', 'crew_bookings', 'decline_agreement', 'decline_agreement_by_link', 'fill_company_holidays', 'finish_customer_document',
        'get_invitation', 'has_permission', 'has_role', 'integration_credentials_delete_secret', 'invitations_drop_tier', 'is_admin', 'is_assigned_to_job', 'is_staff', 'job_file_object_access',
        'job_inspections_log', 'job_visits_log', 'job_visits_notify', 'jobs_assign_creator', 'jobs_log_stage_change', 'memberships_close_agreements', 'memberships_drop_tier', 'memberships_need_tier',
        'my_assigned_contact_ids', 'my_assigned_property_ids', 'my_company_ids', 'my_invitations', 'open_agreement_link', 'open_customer_copy_link', 'open_customer_sign_link', 'sales_reps_see_tier',
        'save_integration_credentials', 'seed_default_job_stages', 'send_tier_agreements', 'sign_agreement_as_owner', 'sign_agreement_as_rep', 'sign_agreement_by_link',
        'sign_customer_document_as_rep', 'sign_customer_document_by_link', 'sign_customer_document_in_person', 'warranty_page']::text[],
  'SECURITY DEFINER functions (they skip RLS) match the reviewed list — review any new one for tenant leaks, then add it here');
select is((select array_agg(id) from storage.buckets where public), null, 'no storage bucket is public');
-- Grants are explicit (0007): hosted projects don't add default grants the way the local stack does.
select is(
  (select array_agg(distinct table_name::text || ':' || privilege_type order by table_name::text || ':' || privilege_type)
   from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'),
  null, 'anon has no privileges on any public table');
select is(
  (select array_agg(c.relname::text || ':' || p order by c.relname, p)
   from pg_class c cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v')
     and has_table_privilege('authenticated', c.oid, p) <> (p in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'))),
  null, 'authenticated has exactly select/insert/update/delete on every public table (no TRUNCATE, which skips RLS)');
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('my_company_ids', 'has_role', 'is_staff', 'is_admin', 'is_assigned_to_job',
                       'my_assigned_contact_ids', 'my_assigned_property_ids', 'create_company', 'job_file_object_access',
                       'has_permission', 'can_see_all_jobs', 'can_access_job', 'can_access_contact', 'can_manage_crews', 'can_schedule_jobs', 'crew_bookings', 'sales_reps_see_tier', 'agreement_object_access',
                       'can_see_customer_document')
     and not has_function_privilege('authenticated', p.oid, 'EXECUTE')),
  null, 'authenticated can execute the RLS helpers its policies call');

select * from finish();
rollback;
