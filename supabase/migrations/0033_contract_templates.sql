-- 0033: customer contract templates (Step 2 of customer contracts). A company uploads its contract
-- PDFs (say an insurance contract, a contingency agreement and a retail contract), says which jobs
-- each is for, and places boxes that fill from the job. Step 3 makes and signs documents from them.
--
-- Boxes ("fields") are fractions of the page: [{ id, key, page, x, y, w, h, itemId?, choice?,
-- format?, mark? }]. The app checks the details; the database checks the shape. Once a document has
-- been made from a template (used_at), the template is frozen and can only be retired.

create table contract_templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null check (name = trim(name) and length(name) between 1 and 80),
  applies_to text not null default 'all' check (applies_to in ('insurance', 'retail', 'all')),
  position integer not null default 0,
  storage_path text not null unique,
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  pages jsonb not null check (jsonb_typeof(pages) = 'array' and jsonb_array_length(pages) between 1 and 50),
  fields jsonb not null default '[]' check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) <= 300),
  used_at timestamptz,
  retired_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  check (storage_path ~ ('^' || company_id::text || '/templates/[0-9a-f-]{36}\.pdf$'))
);
create index on contract_templates (company_id, position);
create trigger contract_templates_updated_at before update on contract_templates
  for each row execute function public.set_updated_at();

-- Frozen once used; a used template can't be deleted (retire it instead). Error CT410.
create function public.contract_templates_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.used_at is not null and exists (select 1 from public.companies where id = old.company_id) then
      raise exception 'This contract has been used' using errcode = 'CT410';
    end if;
    return old;
  end if;
  if new.company_id <> old.company_id then
    raise exception 'Templates stay in their company' using errcode = 'CT403';
  end if;
  if old.used_at is not null then
    new.used_at := old.used_at;
    if new.storage_path <> old.storage_path or new.file_sha256 <> old.file_sha256 or new.pages <> old.pages
       or new.fields <> old.fields then
      raise exception 'This contract has been used' using errcode = 'CT410';
    end if;
  end if;
  return new;
end $$;
create trigger contract_templates_guard before update or delete on contract_templates
  for each row execute function public.contract_templates_guard();

-- Staff read them (reps make documents from them); people who manage sales change them.
alter table contract_templates enable row level security;
create policy contract_templates_select on contract_templates for select to authenticated
  using (public.is_staff(company_id));
create policy contract_templates_insert on contract_templates for insert to authenticated
  with check (public.has_permission(company_id, 'manage_sales'));
create policy contract_templates_update on contract_templates for update to authenticated
  using (public.has_permission(company_id, 'manage_sales'))
  with check (public.has_permission(company_id, 'manage_sales'));
create policy contract_templates_delete on contract_templates for delete to authenticated
  using (public.has_permission(company_id, 'manage_sales'));

revoke all on contract_templates from anon, authenticated;
grant select, insert, update, delete on contract_templates to authenticated;
grant all on contract_templates to service_role;

-- PDFs in their own private bucket: {company_id}/templates/{uuid}.pdf.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contracts', 'contracts', false, 15728640, array['application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- The path is checked before its folder is read as a company id.
create function public.contract_object_company(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/templates/[0-9a-f-]{36}\.pdf$'
    then split_part(p_name, '/', 1)::uuid end
$$;
revoke execute on function public.contract_object_company(text) from public, anon;
grant execute on function public.contract_object_company(text) to authenticated, service_role;

create policy contracts_objects_select on storage.objects for select to authenticated
  using (bucket_id = 'contracts' and coalesce(public.is_staff(public.contract_object_company(name)), false));
create policy contracts_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'contracts'
    and coalesce(public.has_permission(public.contract_object_company(name), 'manage_sales'), false));
-- Only a file no template points at (one the app couldn't use, or a removed unused template).
create policy contracts_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'contracts'
    and coalesce(public.has_permission(public.contract_object_company(name), 'manage_sales'), false)
    and not exists (select 1 from public.contract_templates t where t.storage_path = objects.name));
