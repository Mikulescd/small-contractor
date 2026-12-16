-- Step 6: photo & document uploads.
-- Files live in the private "job-files" bucket at {company_id}/{job_id}/{uuid}.{ext}
-- (photo thumbnails at {company_id}/{job_id}/thumbs/{uuid}.jpg). Access is decided from
-- the path: the job must belong to that company, and the user must be staff there or
-- assigned to the job — the same rule as the job_files table.

-- ---------- Metadata ----------
alter table job_files
  add column file_name text,
  add column content_type text,
  add column size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  add column thumb_path text;
alter table job_files add constraint job_files_thumb_path_check
  check (thumb_path is null or thumb_path like company_id::text || '/' || job_id::text || '/%');
alter table job_files add constraint job_files_storage_path_key unique (storage_path);
drop index if exists job_files_job_id_idx;
create index job_files_job_created_idx on job_files (job_id, created_at desc);

-- Uploads get one timeline entry per batch ("Added 3 photos").
drop policy job_activity_insert on job_activity;
create policy job_activity_insert on job_activity for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and kind in ('note', 'upload')
    and (public.is_staff(company_id) or public.is_assigned_to_job(job_id))
  );

-- ---------- Bucket ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'job-files', 'job-files', false, 26214400, -- 25 MiB
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'text/csv'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ---------- Path-based access ----------
-- p_for_delete: also require staff, or that the caller uploaded the object.
create or replace function public.job_file_object_access(p_name text, p_owner_id text default null, p_for_delete boolean default false)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  parts text[] := string_to_array(p_name, '/');
  v_company uuid;
  v_job uuid;
begin
  if p_name is null or coalesce(array_length(parts, 1), 0) < 3
     or parts[1] !~ uuid_re or parts[2] !~ uuid_re
     or '' = any (parts) or '.' = any (parts) or '..' = any (parts) then
    return false;
  end if;
  v_company := parts[1]::uuid;
  v_job := parts[2]::uuid;
  if not exists (select 1 from public.jobs where id = v_job and company_id = v_company) then
    return false;
  end if;
  if not (public.is_staff(v_company) or public.is_assigned_to_job(v_job)) then
    return false;
  end if;
  return not p_for_delete
    or public.is_staff(v_company)
    or p_owner_id = (select auth.uid())::text;
end $$;

revoke all on function public.job_file_object_access(text, text, boolean) from public, anon;
grant execute on function public.job_file_object_access(text, text, boolean) to authenticated;

create policy job_files_objects_select on storage.objects for select to authenticated
  using (bucket_id = 'job-files' and public.job_file_object_access(name));
create policy job_files_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'job-files' and public.job_file_object_access(name));
create policy job_files_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'job-files' and public.job_file_object_access(name, owner_id, true));
-- No update policy: files are never overwritten (upload with upsert = false).
