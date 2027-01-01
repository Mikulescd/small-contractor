-- 0035: customer documents (Step 3 of customer contracts). Staff make a document from a job that's
-- ready: the app fills the job's customer contracts (0033) with the job's details, joins them into one
-- PDF and saves it here with a copy of the details it used. Then, in order:
--   1. Owner 1, then Owner 2 (if the job has one): in person on a staff member's phone, or by a link
--      sent by text or email (no sign-in). Owner 1's signature sets the contract date and the last
--      day to cancel (0034's cancel period).
--   2. The job's sales rep, in the app.
--   3. A company signer: an owner, or admin/office with the "sign_contracts" switch (0034). The app
--      stamps every signature, initials and date onto the PDF, adds a signing record page and saves
--      the finished file; the job moves to Signed (unless it's already past it).
-- Each person signs once; their signature and initials go in every box that's theirs. Staff can cancel
-- a document that isn't finished and make a new one. When it's signed, staff can make a download link
-- for the customer (30 days; a new link replaces the old).
--
-- Nobody writes these tables directly; the functions below do. Error codes the app maps to messages:
--   CD404 not found, or not yours to act on   CD409 not that signer's turn, or not open
--   CD422 bad input                           CD423 there's already an open document for the job
--   CL404 unknown link   CL409 already signed  CL410 expired   CL411 replaced   CL412 cancelled

create table customer_documents (
  id uuid primary key,
  company_id uuid not null references companies(id) on delete cascade,
  job_id uuid not null,
  title text not null check (length(title) between 1 and 300),
  status text not null default 'signing' check (status in ('signing', 'signed', 'cancelled')),
  has_owner2 boolean not null,
  rep_user_id uuid not null,
  -- The job's details when it was made (ContractValues in the app), so later edits don't change it.
  details jsonb not null check (jsonb_typeof(details) = 'object'),
  -- The joined PDF's page sizes, and the boxes filled at signing (pages counted across the PDF).
  pages jsonb not null check (jsonb_typeof(pages) = 'array' and jsonb_array_length(pages) between 1 and 200),
  fields jsonb not null check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) <= 1000),
  filled_path text not null,
  filled_sha256 text not null check (filled_sha256 ~ '^[0-9a-f]{64}$'),
  contract_date date,
  cancel_by date,
  file_path text,
  file_sha256 text check (file_sha256 ~ '^[0-9a-f]{64}$'),
  signed_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  foreign key (job_id, company_id) references jobs (id, company_id) on delete cascade,
  -- Files are in {company}/documents/{document id}/; the functions below check the document id.
  check (filled_path ~ ('^' || company_id::text || '/documents/[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$')),
  check (file_path is null or file_path ~ ('^' || company_id::text || '/documents/[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$')),
  check ((status = 'signed') = (file_path is not null and signed_at is not null))
);
-- One open document per job.
create unique index customer_documents_open on customer_documents (job_id) where status = 'signing';
create index on customer_documents (company_id, job_id, created_at desc);
create trigger customer_documents_updated_at before update on customer_documents
  for each row execute function public.set_updated_at();

-- Which contract templates it was made from, in order.
create table customer_document_parts (
  document_id uuid not null,
  company_id uuid not null references companies(id) on delete cascade,
  template_id uuid not null,
  position integer not null,
  name text not null,
  template_sha256 text not null,
  primary key (document_id, position),
  foreign key (document_id, company_id) references customer_documents (id, company_id) on delete cascade,
  foreign key (template_id, company_id) references contract_templates (id, company_id) on delete restrict
);
create index on customer_document_parts (template_id);
create index on customer_document_parts (company_id);

create table customer_document_signatures (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  document_id uuid not null,
  signer text not null check (signer in ('owner1', 'owner2', 'rep', 'company')),
  user_id uuid,
  name text not null check (length(name) between 1 and 120),
  title text check (length(title) <= 80),
  signature text not null check (signature like 'data:image/png;base64,%' and length(signature) <= 300000),
  initials text check (initials like 'data:image/png;base64,%' and length(initials) <= 150000),
  method text not null check (method in ('in_person', 'app', 'text', 'email')),
  ip text check (length(ip) <= 100),
  device text check (length(device) <= 500),
  signed_at timestamptz not null default now(),
  unique (document_id, signer),
  foreign key (document_id, company_id) references customer_documents (id, company_id) on delete cascade
);
create index on customer_document_signatures (company_id);

-- Links: to sign (an owner, by text or email) or to download the signed copy (the customer).
create table customer_document_links (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  document_id uuid not null,
  purpose text not null check (purpose in ('sign', 'copy')),
  signer text check (signer in ('owner1', 'owner2')),
  method text check (method in ('text', 'email')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  -- A storage link to the PDF (filled for signing, finished for the copy), made by the sender and
  -- good for as long as this link; the page reads the PDF through it.
  pdf_url text not null check (length(pdf_url) <= 4000),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  foreign key (document_id, company_id) references customer_documents (id, company_id) on delete cascade,
  check ((purpose = 'sign') = (signer is not null and method is not null))
);
create index on customer_document_links (document_id);
create index on customer_document_links (company_id);

-- Staff who can see the job read its documents. Writes only through the functions below.
alter table customer_documents enable row level security;
alter table customer_document_parts enable row level security;
alter table customer_document_signatures enable row level security;
alter table customer_document_links enable row level security;

create function public.can_see_customer_document(p_document_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.customer_documents d
    where d.id = p_document_id and public.is_staff(d.company_id) and public.can_access_job(d.job_id))
$$;
revoke execute on function public.can_see_customer_document(uuid) from public, anon;
grant execute on function public.can_see_customer_document(uuid) to authenticated, service_role;

create policy customer_documents_select on customer_documents for select to authenticated
  using (public.is_staff(company_id) and public.can_access_job(job_id));
create policy customer_document_parts_select on customer_document_parts for select to authenticated
  using (public.can_see_customer_document(document_id));
create policy customer_document_signatures_select on customer_document_signatures for select to authenticated
  using (public.can_see_customer_document(document_id));
create policy customer_document_links_select on customer_document_links for select to authenticated
  using (public.can_see_customer_document(document_id));

revoke all on customer_documents, customer_document_parts, customer_document_signatures, customer_document_links
  from anon, authenticated;
grant select, insert, update, delete on customer_documents, customer_document_parts, customer_document_signatures,
  customer_document_links to authenticated;
grant all on customer_documents, customer_document_parts, customer_document_signatures, customer_document_links
  to service_role;

-- ============================================================
-- Files: {company}/documents/{document id}/{uuid}.pdf in the contracts bucket. Staff upload the
-- filled PDF just before making the document, and the finished one when it's signed.
-- ============================================================
create function public.contract_document_object(p_name text) returns table (company_id uuid, document_id uuid)
language sql immutable set search_path = '' as $$
  select split_part(p_name, '/', 1)::uuid, split_part(p_name, '/', 3)::uuid
  where p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/documents/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}\.pdf$'
$$;
revoke execute on function public.contract_document_object(text) from public, anon;
grant execute on function public.contract_document_object(text) to authenticated, service_role;

-- Readable by staff who can see the document's job (or by its maker before the document exists).
create policy contract_documents_objects_select on storage.objects for select to authenticated
  using (bucket_id = 'contracts' and exists (
    select 1 from public.contract_document_object(objects.name) o
    where public.is_staff(o.company_id) and (
      public.can_see_customer_document(o.document_id)
      or not exists (select 1 from public.customer_documents d where d.id = o.document_id))));
-- New files only for a document not made yet, or one still being signed that they can see.
create policy contract_documents_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'contracts' and exists (
    select 1 from public.contract_document_object(objects.name) o
    where public.is_staff(o.company_id) and (
      not exists (select 1 from public.customer_documents d where d.id = o.document_id)
      or exists (select 1 from public.customer_documents d
        where d.id = o.document_id and d.status = 'signing' and public.can_see_customer_document(d.id)))));
-- Only a file no document points at (one the app couldn't use).
create policy contract_documents_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'contracts' and exists (
    select 1 from public.contract_document_object(objects.name) o where public.is_staff(o.company_id))
    and not exists (select 1 from public.customer_documents d
      where d.filled_path = objects.name or d.file_path = objects.name));

-- ============================================================
-- Notices: "contract_sign" (your turn to sign a customer contract) and "contract_signed" (everyone
-- signed). They're about a job, so job_id is set; they open the job.
-- ============================================================
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders', 'choose_tier',
  'sign_agreement', 'countersign', 'agreement_signed', 'agreement_declined', 'contract_sign', 'contract_signed'));
alter table companies drop constraint companies_push_kinds_check;
alter table companies add constraint companies_push_kinds_check check (push_kinds <@ array[
  'scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders', 'choose_tier',
  'sign_agreement', 'countersign', 'agreement_signed', 'agreement_declined', 'contract_sign', 'contract_signed']);
alter table companies alter column push_kinds set default array[
  'scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders', 'choose_tier',
  'sign_agreement', 'countersign', 'agreement_signed', 'agreement_declined', 'contract_sign', 'contract_signed'];
update companies set push_kinds = push_kinds || array['contract_sign', 'contract_signed'];

create function public.customer_document_notify(p_document_id uuid, p_kind text, p_user_ids uuid[], p_body text)
returns void language sql set search_path = '' as $$
  insert into public.notifications (company_id, user_id, job_id, kind, title, body, dedupe_key)
  select d.company_id, u, d.job_id, p_kind, j.title, p_body, p_kind || ':' || d.id || ':' || u
  from public.customer_documents d join public.jobs j on j.id = d.job_id
  cross join (select distinct x from unnest(p_user_ids) x) us(u)
  where d.id = p_document_id and u is not null
    and exists (select 1 from public.memberships m where m.company_id = d.company_id and m.user_id = u)
  on conflict (user_id, dedupe_key) do nothing
$$;
revoke execute on function public.customer_document_notify(uuid, text, uuid[], text) from public, anon, authenticated;

-- People who can sign for the company: owners, and admin/office with the switch on.
create function public.contract_company_signers(p_company_id uuid) returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(m.user_id), '{}') from public.memberships m
  where m.company_id = p_company_id and (m.role = 'owner' or exists (
    select 1 from public.role_permissions p where p.company_id = m.company_id and p.role = m.role
      and p.permission = 'sign_contracts' and p.allowed))
$$;
revoke execute on function public.contract_company_signers(uuid) from public, anon, authenticated;

-- ============================================================
-- Making a document.
-- ============================================================
create function public.create_customer_document(p_id uuid, p_job_id uuid, p_template_ids uuid[], p_title text,
  p_details jsonb, p_pages jsonb, p_fields jsonb, p_filled_path text, p_filled_sha256 text, p_has_owner2 boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_job public.jobs;
  v_count integer;
begin
  select * into v_job from public.jobs where id = p_job_id;
  if not found or not public.is_staff(v_job.company_id) or not public.can_access_job(v_job.id) then
    raise exception 'Job not found' using errcode = 'CD404';
  end if;
  if v_job.owner_user_id is null or coalesce(array_length(p_template_ids, 1), 0) = 0 then
    raise exception 'The job needs a sales rep and a contract' using errcode = 'CD422';
  end if;
  select count(*) into v_count from public.contract_templates
  where company_id = v_job.company_id and retired_at is null and id = any(p_template_ids);
  if v_count <> array_length(p_template_ids, 1)
     or (select count(distinct t) from unnest(p_template_ids) t) <> v_count then
    raise exception 'A contract was removed' using errcode = 'CD422';
  end if;
  if split_part(coalesce(p_filled_path, ''), '/', 3) <> p_id::text then
    raise exception 'The file must be in the document''s folder' using errcode = 'CD422';
  end if;
  if exists (select 1 from public.customer_documents where job_id = v_job.id and status = 'signing') then
    raise exception 'There is already an open document' using errcode = 'CD423';
  end if;

  insert into public.customer_documents (id, company_id, job_id, title, has_owner2, rep_user_id, details, pages,
    fields, filled_path, filled_sha256, created_by)
  values (p_id, v_job.company_id, v_job.id, trim(p_title), coalesce(p_has_owner2, false), v_job.owner_user_id,
    p_details, p_pages, p_fields, p_filled_path, p_filled_sha256, (select auth.uid()));
  insert into public.customer_document_parts (document_id, company_id, template_id, position, name, template_sha256)
  select p_id, v_job.company_id, t.id, o.n, t.name, t.file_sha256
  from unnest(p_template_ids) with ordinality o(id, n) join public.contract_templates t on t.id = o.id;
  -- Used templates are frozen (0033).
  update public.contract_templates set used_at = coalesce(used_at, now()) where id = any(p_template_ids);
end $$;

create function public.cancel_customer_document(p_document_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.customer_documents;
begin
  select * into v_d from public.customer_documents where id = p_document_id for update;
  if not found or not public.can_see_customer_document(v_d.id) then
    raise exception 'Document not found' using errcode = 'CD404';
  end if;
  if v_d.status <> 'signing' then
    raise exception 'Only a document being signed can be cancelled' using errcode = 'CD409';
  end if;
  update public.customer_documents set status = 'cancelled', cancelled_at = now(), cancelled_by = (select auth.uid())
  where id = v_d.id;
  update public.customer_document_links set revoked_at = now() where document_id = v_d.id and revoked_at is null;
  delete from public.notifications where job_id = v_d.job_id and kind = 'contract_sign'
    and dedupe_key like 'contract_sign:' || v_d.id || ':%';
end $$;

-- ============================================================
-- Signing.
-- ============================================================
-- Whose turn it is: the first of Owner 1, Owner 2 (if any), the rep, the company, who hasn't signed.
create function public.customer_document_next_signer(p_document_id uuid) returns text
language sql stable set search_path = '' as $$
  select s from public.customer_documents d,
    unnest(case when d.has_owner2 then array['owner1', 'owner2', 'rep', 'company']
                else array['owner1', 'rep', 'company'] end) with ordinality as o(s, n)
  where d.id = p_document_id and d.status = 'signing'
    and not exists (select 1 from public.customer_document_signatures g where g.document_id = d.id and g.signer = o.s)
  order by n limit 1
$$;
revoke execute on function public.customer_document_next_signer(uuid) from public, anon, authenticated;

-- Records one signature (not callable directly). The caller has locked the document and checked who's signing.
create function public.customer_document_record(p_d public.customer_documents, p_signer text, p_user_id uuid,
  p_name text, p_title text, p_signature text, p_initials text, p_method text, p_ip text, p_device text)
returns void language plpgsql set search_path = '' as $$
declare
  v_today date;
  v_next text;
begin
  if p_d.status <> 'signing' or public.customer_document_next_signer(p_d.id) is distinct from p_signer then
    raise exception 'It is not this signer''s turn' using errcode = 'CD409';
  end if;
  if coalesce(trim(p_name), '') = '' or p_signature is null or p_signature not like 'data:image/png;base64,%'
     or (p_initials is not null and p_initials not like 'data:image/png;base64,%') then
    raise exception 'Sign, add initials and type the name' using errcode = 'CD422';
  end if;
  insert into public.customer_document_signatures (company_id, document_id, signer, user_id, name, title, signature,
    initials, method, ip, device)
  values (p_d.company_id, p_d.id, p_signer, p_user_id, left(trim(p_name), 120), nullif(left(trim(p_title), 80), ''),
    p_signature, p_initials, p_method, left(p_ip, 100), left(p_device, 500));

  if p_signer = 'owner1' then
    select (now() at time zone coalesce(time_zone, 'UTC'))::date into v_today from public.companies where id = p_d.company_id;
    update public.customer_documents set contract_date = v_today,
      cancel_by = public.contract_cancel_by(p_d.company_id, v_today)
    where id = p_d.id;
  end if;

  -- The signer's own "your turn" notice is done with.
  delete from public.notifications where user_id = (select auth.uid()) and kind = 'contract_sign'
    and dedupe_key like 'contract_sign:' || p_d.id || ':%';
  v_next := public.customer_document_next_signer(p_d.id);
  if v_next = 'rep' then
    perform public.customer_document_notify(p_d.id, 'contract_sign', array[p_d.rep_user_id],
      'The customer signed the contract. Add your signature.');
  elsif v_next = 'company' then
    perform public.customer_document_notify(p_d.id, 'contract_sign', public.contract_company_signers(p_d.company_id),
      'A customer contract is ready for the company''s signature.');
  end if;
end $$;
revoke execute on function public.customer_document_record(public.customer_documents, text, uuid, text, text, text,
  text, text, text, text) from public, anon, authenticated;

-- An owner signs on a staff member's phone.
create function public.sign_customer_document_in_person(p_document_id uuid, p_signer text, p_name text,
  p_signature text, p_initials text, p_ip text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_d public.customer_documents;
begin
  select * into v_d from public.customer_documents where id = p_document_id for update;
  if not found or not public.can_see_customer_document(v_d.id) or p_signer not in ('owner1', 'owner2') then
    raise exception 'Document not found' using errcode = 'CD404';
  end if;
  perform public.customer_document_record(v_d, p_signer, null, p_name, null, p_signature, p_initials, 'in_person',
    p_ip, p_device);
end $$;

-- The job's sales rep signs in the app.
create function public.sign_customer_document_as_rep(p_document_id uuid, p_name text, p_signature text,
  p_initials text, p_ip text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_d public.customer_documents;
begin
  select * into v_d from public.customer_documents where id = p_document_id for update;
  if not found or v_d.rep_user_id <> (select auth.uid()) or not public.can_see_customer_document(v_d.id) then
    raise exception 'Document not found' using errcode = 'CD404';
  end if;
  perform public.customer_document_record(v_d, 'rep', v_d.rep_user_id, p_name, null, p_signature, p_initials, 'app',
    p_ip, p_device);
end $$;

-- The company signs last. The app has stamped the finished PDF and uploaded it; this records it,
-- moves the job to Signed (unless it's past it) and tells the rep and whoever made it.
create function public.finish_customer_document(p_document_id uuid, p_name text, p_title text, p_signature text,
  p_initials text, p_file_path text, p_file_sha256 text, p_ip text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_d public.customer_documents;
  v_signed_stage public.job_stages;
  v_current_position integer;
begin
  select * into v_d from public.customer_documents where id = p_document_id for update;
  if not found or not public.can_see_customer_document(v_d.id)
     or not (select auth.uid()) = any(public.contract_company_signers(v_d.company_id)) then
    raise exception 'Document not found' using errcode = 'CD404';
  end if;
  if split_part(coalesce(p_file_path, ''), '/', 3) <> v_d.id::text or coalesce(p_file_sha256, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'The file must be in the document''s folder' using errcode = 'CD422';
  end if;
  perform public.customer_document_record(v_d, 'company', (select auth.uid()), p_name, p_title, p_signature,
    p_initials, 'app', p_ip, p_device);
  update public.customer_documents set status = 'signed', signed_at = now(), file_path = p_file_path,
    file_sha256 = p_file_sha256
  where id = v_d.id;

  select * into v_signed_stage from public.job_stages
  where company_id = v_d.company_id and system_key = 'signed' and not is_archived;
  select s.position into v_current_position from public.jobs j join public.job_stages s on s.id = j.stage_id
  where j.id = v_d.job_id;
  if v_signed_stage.id is not null and coalesce(v_current_position, 0) < v_signed_stage.position then
    update public.jobs set stage_id = v_signed_stage.id where id = v_d.job_id;
  end if;

  delete from public.notifications where kind = 'contract_sign' and dedupe_key like 'contract_sign:' || v_d.id || ':%';
  perform public.customer_document_notify(v_d.id, 'contract_signed',
    array_remove(array[v_d.rep_user_id, v_d.created_by], (select auth.uid())), 'The customer contract is signed by everyone.');
end $$;

-- ============================================================
-- Links.
-- ============================================================
-- A link for an owner to sign (their turn or not yet; signing checks the order). Works for the
-- company's signing-link days; a newer link for the same owner replaces older ones.
create function public.create_customer_sign_link(p_document_id uuid, p_signer text, p_method text,
  p_token_hash text, p_pdf_url text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  v_d public.customer_documents;
  v_expires timestamptz;
begin
  select * into v_d from public.customer_documents where id = p_document_id for update;
  if not found or not public.can_see_customer_document(v_d.id) then
    raise exception 'Document not found' using errcode = 'CD404';
  end if;
  if v_d.status <> 'signing' or (p_signer = 'owner2' and not v_d.has_owner2)
     or exists (select 1 from public.customer_document_signatures where document_id = v_d.id and signer = p_signer) then
    raise exception 'This owner has nothing to sign' using errcode = 'CD409';
  end if;
  if p_signer not in ('owner1', 'owner2') or p_method not in ('text', 'email')
     or coalesce(p_token_hash, '') !~ '^[0-9a-f]{64}$'
     or position('/storage/v1/object/sign/contracts/' || v_d.filled_path || '?' in coalesce(p_pdf_url, '')) = 0 then
    raise exception 'Bad link' using errcode = 'CD422';
  end if;
  select now() + make_interval(days => coalesce(s.link_days, 7)) into v_expires
  from (select 1) one left join public.sales_settings s on s.company_id = v_d.company_id;
  update public.customer_document_links set revoked_at = now()
  where document_id = v_d.id and purpose = 'sign' and signer = p_signer and revoked_at is null;
  insert into public.customer_document_links (company_id, document_id, purpose, signer, method, token_hash, pdf_url,
    expires_at, created_by)
  values (v_d.company_id, v_d.id, 'sign', p_signer, p_method, p_token_hash, p_pdf_url, v_expires, (select auth.uid()));
  return v_expires;
end $$;

-- A download link for the signed copy, good for 30 days; a newer one replaces older ones.
create function public.create_customer_copy_link(p_document_id uuid, p_token_hash text, p_pdf_url text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  v_d public.customer_documents;
  v_expires timestamptz := now() + interval '30 days';
begin
  select * into v_d from public.customer_documents where id = p_document_id for update;
  if not found or not public.can_see_customer_document(v_d.id) then
    raise exception 'Document not found' using errcode = 'CD404';
  end if;
  if v_d.status <> 'signed' then
    raise exception 'The document is not signed yet' using errcode = 'CD409';
  end if;
  if coalesce(p_token_hash, '') !~ '^[0-9a-f]{64}$'
     or position('/storage/v1/object/sign/contracts/' || v_d.file_path || '?' in coalesce(p_pdf_url, '')) = 0 then
    raise exception 'Bad link' using errcode = 'CD422';
  end if;
  update public.customer_document_links set revoked_at = now()
  where document_id = v_d.id and purpose = 'copy' and revoked_at is null;
  insert into public.customer_document_links (company_id, document_id, purpose, token_hash, pdf_url, expires_at, created_by)
  values (v_d.company_id, v_d.id, 'copy', p_token_hash, p_pdf_url, v_expires, (select auth.uid()));
  return v_expires;
end $$;

create function public.customer_link_lookup(p_token text) returns public.customer_document_links
language sql stable set search_path = '' as $$
  select * from public.customer_document_links
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
$$;
revoke execute on function public.customer_link_lookup(text) from public, anon, authenticated;

-- What a signing link shows, a row for any known signing link. state:
--   sign      ready to sign (the PDF and boxes come with it)   waiting   Owner 1 hasn't signed yet
--   signed    this owner already signed     closed   cancelled
--   expired   past its time                 replaced a newer link was sent
create function public.open_customer_sign_link(p_token text)
returns table (state text, signer text, signer_name text, title text, company_name text, company_phone text,
  time_zone text, has_owner2 boolean, expires_at timestamptz, pdf_url text, pages jsonb, fields jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_l public.customer_document_links;
  v_d public.customer_documents;
  v_state text;
begin
  v_l := public.customer_link_lookup(p_token);
  if v_l.id is null or v_l.purpose <> 'sign' then
    return;
  end if;
  select * into v_d from public.customer_documents where id = v_l.document_id;
  v_state := case
    when exists (select 1 from public.customer_document_signatures g where g.document_id = v_d.id and g.signer = v_l.signer)
      then 'signed'
    when v_d.status <> 'signing' then 'closed'
    when v_l.revoked_at is not null then 'replaced'
    when v_l.expires_at <= now() then 'expired'
    when public.customer_document_next_signer(v_d.id) <> v_l.signer then 'waiting'
    else 'sign' end;
  return query
    select v_state, v_l.signer, v_d.details -> v_l.signer ->> 'name', v_d.title, coalesce(c.legal_name, c.name), c.phone,
      coalesce(c.time_zone, 'UTC'), v_d.has_owner2, v_l.expires_at,
      case when v_state = 'sign' then v_l.pdf_url end,
      case when v_state = 'sign' then v_d.pages end,
      case when v_state = 'sign' then v_d.fields end
    from public.companies c where c.id = v_d.company_id;
end $$;

create function public.sign_customer_document_by_link(p_token text, p_name text, p_signature text, p_initials text,
  p_ip text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_l public.customer_document_links;
  v_d public.customer_documents;
begin
  v_l := public.customer_link_lookup(p_token);
  if v_l.id is null or v_l.purpose <> 'sign' then
    raise exception 'Unknown link' using errcode = 'CL404';
  end if;
  select * into v_d from public.customer_documents where id = v_l.document_id for update;
  if exists (select 1 from public.customer_document_signatures where document_id = v_d.id and signer = v_l.signer) then
    raise exception 'Already signed' using errcode = 'CL409';
  elsif v_d.status <> 'signing' then
    raise exception 'This document was cancelled' using errcode = 'CL412';
  elsif v_l.revoked_at is not null then
    raise exception 'A newer link was sent' using errcode = 'CL411';
  elsif v_l.expires_at <= now() then
    raise exception 'This link has expired' using errcode = 'CL410';
  end if;
  perform public.customer_document_record(v_d, v_l.signer, null, p_name, null, p_signature, p_initials, v_l.method,
    p_ip, p_device);
end $$;

-- What a download link shows: the file's storage link while it works.
create function public.open_customer_copy_link(p_token text)
returns table (state text, title text, company_name text, company_phone text, expires_at timestamptz, pdf_url text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_l public.customer_document_links;
  v_state text;
begin
  v_l := public.customer_link_lookup(p_token);
  if v_l.id is null or v_l.purpose <> 'copy' then
    return;
  end if;
  v_state := case when v_l.revoked_at is not null then 'replaced' when v_l.expires_at <= now() then 'expired' else 'open' end;
  return query
    select v_state, d.title, coalesce(c.legal_name, c.name), c.phone, v_l.expires_at,
      case when v_state = 'open' then v_l.pdf_url end
    from public.customer_documents d join public.companies c on c.id = d.company_id
    where d.id = v_l.document_id;
end $$;

revoke execute on function public.create_customer_document(uuid, uuid, uuid[], text, jsonb, jsonb, jsonb, text, text, boolean),
  public.cancel_customer_document(uuid),
  public.sign_customer_document_in_person(uuid, text, text, text, text, text, text),
  public.sign_customer_document_as_rep(uuid, text, text, text, text, text),
  public.finish_customer_document(uuid, text, text, text, text, text, text, text, text),
  public.create_customer_sign_link(uuid, text, text, text, text),
  public.create_customer_copy_link(uuid, text, text) from public, anon;
grant execute on function public.create_customer_document(uuid, uuid, uuid[], text, jsonb, jsonb, jsonb, text, text, boolean),
  public.cancel_customer_document(uuid),
  public.sign_customer_document_in_person(uuid, text, text, text, text, text, text),
  public.sign_customer_document_as_rep(uuid, text, text, text, text, text),
  public.finish_customer_document(uuid, text, text, text, text, text, text, text, text),
  public.create_customer_sign_link(uuid, text, text, text, text),
  public.create_customer_copy_link(uuid, text, text) to authenticated, service_role;
-- Anyone with the link: customers aren't signed in.
revoke execute on function public.open_customer_sign_link(text),
  public.sign_customer_document_by_link(text, text, text, text, text, text),
  public.open_customer_copy_link(text) from public;
grant execute on function public.open_customer_sign_link(text),
  public.sign_customer_document_by_link(text, text, text, text, text, text),
  public.open_customer_copy_link(text) to anon, authenticated, service_role;
