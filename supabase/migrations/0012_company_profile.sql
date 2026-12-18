-- 0012: company profile (name, phone, email, logo), edited in Settings by owners and admins.
-- The columns and the owner/admin update policy already exist (0001, 0002).

alter table companies
  add constraint companies_name_length check (length(trim(name)) between 1 and 120),
  add constraint companies_phone_length check (length(phone) <= 30),
  add constraint companies_email_length check (length(email) <= 254),
  -- A company can only point at a logo in its own folder.
  add constraint companies_logo_path_check check (
    logo_path ~ ('^' || id::text || '/[0-9a-f-]{36}\.(png|jpg|webp)$'));

-- Logos live in their own private bucket at {company_id}/{uuid}.{png|jpg|webp}.
-- No SVG: it can carry scripts.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-logos', 'company-logos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- The whole team can see the logo; owners and admins change it. Comparing as text means an odd
-- path is simply refused rather than failing a uuid cast. `memberships` is read through its own RLS.
create policy company_logos_select on storage.objects for select to authenticated
  using (bucket_id = 'company-logos' and exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid()) and m.company_id::text = split_part(objects.name, '/', 1)));
create policy company_logos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'company-logos'
    and objects.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|webp)$'
    and exists (
      select 1 from public.memberships m
      where m.user_id = (select auth.uid()) and m.role in ('owner', 'admin')
        and m.company_id::text = split_part(objects.name, '/', 1)));
create policy company_logos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'company-logos' and exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid()) and m.role in ('owner', 'admin')
      and m.company_id::text = split_part(objects.name, '/', 1)));
-- No update policy: a new logo is a new file.
