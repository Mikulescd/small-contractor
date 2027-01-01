-- 0032: a public warranty page per company, at /warranty/{warranty_slug}, showing the company's
-- warranty PDF. Owners and admins upload the PDF and choose the address in Company profile.
--
-- Nothing in storage is public. When an owner or admin uploads the warranty (or a logo), the app
-- saves a long-lived storage link to that one file; the public page reads it through
-- warranty_page(), which only answers for a company that has a page. Replacing the PDF keeps the
-- address; the page shows the newest, and earlier versions stay for the company's records.

alter table companies
  add column warranty_slug text unique
    check (warranty_slug ~ '^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])$' and warranty_slug !~ '--'),
  -- A storage link to the current logo, for the public page only. Set by the app with the logo.
  add column logo_public_url text check (length(logo_public_url) <= 2000);

create table company_warranties (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  storage_path text not null unique,
  file_url text not null check (length(file_url) <= 2000),
  -- Page sizes as shown ([{w, h}, ...]), so the page can lay out before the PDF loads.
  pages jsonb not null check (jsonb_typeof(pages) = 'array' and jsonb_array_length(pages) between 1 and 50),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (storage_path ~ ('^' || company_id::text || '/[0-9a-f-]{36}\.pdf$'))
);
create index on company_warranties (company_id, created_at desc);

-- The team reads it (the warranty address goes on contracts); owners and admins add versions.
-- No update or delete: old versions are kept.
alter table company_warranties enable row level security;
create policy company_warranties_select on company_warranties for select to authenticated
  using (company_id in (select public.my_company_ids()));
create policy company_warranties_insert on company_warranties for insert to authenticated
  with check (public.is_admin(company_id) and created_by = (select auth.uid()));

revoke all on company_warranties from anon, authenticated;
grant select, insert, update, delete on company_warranties to authenticated;
grant all on company_warranties to service_role;

-- PDFs only, in the company's folder: {company_id}/{uuid}.pdf. Private; no update.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('warranties', 'warranties', false, 20971520, array['application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy warranties_select on storage.objects for select to authenticated
  using (bucket_id = 'warranties' and exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid()) and m.company_id::text = split_part(objects.name, '/', 1)));
create policy warranties_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'warranties'
    and objects.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'
    and exists (
      select 1 from public.memberships m
      where m.user_id = (select auth.uid()) and m.role in ('owner', 'admin')
        and m.company_id::text = split_part(objects.name, '/', 1)));

-- Lets the app take back a file it couldn't use; versions it saved are never removed.
create policy warranties_delete on storage.objects for delete to authenticated
  using (bucket_id = 'warranties' and exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid()) and m.role in ('owner', 'admin')
      and m.company_id::text = split_part(objects.name, '/', 1)));

-- The public page: only companies with an address and a PDF; only what the page shows.
create function public.warranty_page(p_slug text)
returns table (company_name text, phone text, email text, logo_url text, file_url text, pages jsonb, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.name, c.phone, c.email, c.logo_public_url, w.file_url, w.pages, w.created_at
  from public.companies c
  join lateral (
    select file_url, pages, created_at from public.company_warranties
    where company_id = c.id order by created_at desc limit 1
  ) w on true
  where c.warranty_slug = lower(p_slug)
$$;
revoke execute on function public.warranty_page(text) from public;
grant execute on function public.warranty_page(text) to anon, authenticated, service_role;
