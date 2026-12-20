-- 0022: Tap to text. The app fills in a text and the person presses Send on their own phone.
-- Each company words its two messages, each job names who is reminded to text the sales rep and
-- crew leader, and each work visit remembers who opened a text.

-- Null = the app's starting wording (src/lib/schedule/texts.ts).
alter table companies
  add column leader_text text check (length(leader_text) between 1 and 1000),
  add column crew_text text check (length(crew_text) between 1 and 1000);

-- A teammate, or everyone with a role. Neither = the owners.
alter table jobs
  add column text_sender_user_id uuid,
  add column text_sender_role user_role check (text_sender_role in ('admin', 'office')),
  add constraint jobs_one_text_sender check (text_sender_user_id is null or text_sender_role is null),
  add constraint jobs_text_sender_fkey foreign key (company_id, text_sender_user_id)
    references memberships (company_id, user_id) on delete set null (text_sender_user_id);
create index on jobs (company_id, text_sender_user_id);

-- Office limited to their own jobs couldn't open the job, so it becomes one of theirs.
-- Runs after jobs_assign_creator (by name), with the caller's own access.
create function public.jobs_assign_text_sender() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.memberships m
             where m.company_id = new.company_id and m.user_id = new.text_sender_user_id and m.role = 'office')
     and not exists (select 1 from public.role_permissions p
                     where p.company_id = new.company_id and p.role = 'office' and p.permission = 'view_all_jobs' and p.allowed) then
    insert into public.job_assignments (job_id, user_id, company_id)
    values (new.id, new.text_sender_user_id, new.company_id) on conflict do nothing;
  end if;
  return null;
end $$;
revoke execute on function public.jobs_assign_text_sender() from public, anon, authenticated;
create trigger jobs_assign_text_sender after insert on jobs
  for each row when (new.text_sender_user_id is not null) execute function public.jobs_assign_text_sender();
create trigger jobs_assign_changed_text_sender after update on jobs
  for each row when (new.text_sender_user_id is not null and new.text_sender_user_id is distinct from old.text_sender_user_id)
  execute function public.jobs_assign_text_sender();

-- Who opened which text, and when. The app can't tell whether Send was pressed.
alter table job_visits add unique (id, job_id, company_id);
create table visit_texts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  job_id uuid not null,
  visit_id uuid not null,
  audience text not null check (audience in ('leaders', 'crew')),
  opened_by uuid default auth.uid(),
  opened_at timestamptz not null default now(),
  foreign key (visit_id, job_id, company_id) references job_visits (id, job_id, company_id) on delete cascade,
  foreign key (company_id, opened_by) references memberships (company_id, user_id) on delete set null (opened_by)
);
create index on visit_texts (visit_id, opened_at desc);
create index on visit_texts (company_id, opened_by);
create index on visit_texts (job_id);

alter table visit_texts enable row level security;
create policy visit_texts_select on visit_texts for select to authenticated
  using (public.can_access_job(job_id));
-- Owners, admins and office text anyone; a crew leader texts the crew.
create policy visit_texts_insert on visit_texts for insert to authenticated
  with check (
    opened_by = (select auth.uid()) and public.can_access_job(job_id)
    and (public.has_role(company_id, array['owner', 'admin', 'office']::public.user_role[])
      or (audience = 'crew' and exists (
        select 1 from public.crews c where c.company_id = visit_texts.company_id and c.leader_user_id = (select auth.uid())))));
-- No update or delete policy: it's a record of what happened.

-- Explicit grants (see 0007).
revoke all on visit_texts from anon, authenticated;
grant select, insert, update, delete on visit_texts to authenticated;
grant all on visit_texts to service_role;
