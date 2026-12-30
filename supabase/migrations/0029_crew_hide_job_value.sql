-- 0029: a crew setting to keep crew users from seeing jobs' estimated value. Off by default.
-- Row rules can hide rows but not single columns, so the value moves off the jobs table into its
-- own table, job_values, whose read rule leaves crew users out when the company turns this on.
-- The data stays the same; only where it's kept changes.

alter table companies add column crew_hide_job_value boolean not null default false;

create table job_values (
  job_id uuid primary key,
  company_id uuid not null references companies(id) on delete cascade,
  estimated_value_cents integer not null check (estimated_value_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (job_id, company_id) references jobs (id, company_id) on delete cascade
);
create index on job_values (company_id);
create trigger job_values_updated_at before update on job_values
  for each row execute function public.set_updated_at();

insert into job_values (job_id, company_id, estimated_value_cents)
select id, company_id, estimated_value_cents from jobs where estimated_value_cents is not null;

-- The old column goes, taking its share of jobs_money_nonnegative with it.
alter table jobs drop constraint jobs_money_nonnegative;
alter table jobs drop column estimated_value_cents;
alter table jobs add constraint jobs_money_nonnegative check (deductible_cents is null or deductible_cents >= 0);

-- False for a crew user when their company hides job values.
create function public.can_see_job_value(p_company_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select not (
    public.has_role(p_company_id, array['crew']::public.user_role[])
    and coalesce((select crew_hide_job_value from public.companies where id = p_company_id), false))
$$;
revoke execute on function public.can_see_job_value(uuid) from public, anon;
grant execute on function public.can_see_job_value(uuid) to authenticated, service_role;

-- Read: whoever can see the job, unless the setting hides it from them. Write: staff who can see
-- the job (crew never set the value).
alter table job_values enable row level security;
create policy job_values_select on job_values for select to authenticated
  using (public.can_access_job(job_id) and public.can_see_job_value(company_id));
create policy job_values_insert on job_values for insert to authenticated
  with check (public.is_staff(company_id) and public.can_access_job(job_id));
create policy job_values_update on job_values for update to authenticated
  using (public.is_staff(company_id) and public.can_access_job(job_id))
  with check (public.is_staff(company_id) and public.can_access_job(job_id));
create policy job_values_delete on job_values for delete to authenticated
  using (public.is_staff(company_id) and public.can_access_job(job_id));

revoke all on job_values from anon, authenticated;
grant select, insert, update, delete on job_values to authenticated;
grant all on job_values to service_role;
