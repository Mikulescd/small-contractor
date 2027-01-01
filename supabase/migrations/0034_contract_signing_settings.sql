-- 0034: settings for signing customer contracts (Step 3 of customer contracts).
--   * Cancel period: how many business days a customer has to cancel after Owner 1 signs (3 to
--     start), whether Saturdays count as business days (they don't, to start), and the company's
--     holidays. Each company starts with the US federal holidays (observed dates), filled in a year
--     at a time the first time that year is needed; people who manage sales add or remove any.
--   * A switch "Sign customer contracts for the company" for admin and office, off to start.
--     Owners always can.

alter table sales_settings
  add column cancel_days integer not null default 3 check (cancel_days between 0 and 30),
  add column cancel_skip_saturday boolean not null default true,
  -- Years the federal holidays were already filled in, so a removed one doesn't come back.
  add column holiday_years integer[] not null default '{}';

create table company_holidays (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  day date not null,
  name text not null check (name = trim(name) and length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (company_id, day)
);

alter table company_holidays enable row level security;
create policy company_holidays_select on company_holidays for select to authenticated
  using (public.is_staff(company_id));
create policy company_holidays_insert on company_holidays for insert to authenticated
  with check (public.has_permission(company_id, 'manage_sales'));
create policy company_holidays_update on company_holidays for update to authenticated
  using (public.has_permission(company_id, 'manage_sales'))
  with check (public.has_permission(company_id, 'manage_sales'));
create policy company_holidays_delete on company_holidays for delete to authenticated
  using (public.has_permission(company_id, 'manage_sales'));
revoke all on company_holidays from anon, authenticated;
grant select, insert, update, delete on company_holidays to authenticated;
grant all on company_holidays to service_role;

-- The US federal holidays of a year, on the days they're observed (Saturday → Friday, Sunday → Monday).
create function public.us_federal_holidays(p_year integer) returns table (day date, name text)
language sql immutable set search_path = '' as $$
  with fixed(d, n) as (values
    (make_date(p_year, 1, 1), 'New Year''s Day'),
    (make_date(p_year, 6, 19), 'Juneteenth'),
    (make_date(p_year, 7, 4), 'Independence Day'),
    (make_date(p_year, 11, 11), 'Veterans Day'),
    (make_date(p_year, 12, 25), 'Christmas Day')),
  -- The nth given weekday (0 = Sunday) of a month; n = 5 means the last.
  nth(m, dow, n, label) as (values
    (1, 1, 3, 'Martin Luther King Jr. Day'),
    (2, 1, 3, 'Presidents'' Day'),
    (5, 1, 5, 'Memorial Day'),
    (9, 1, 1, 'Labor Day'),
    (10, 1, 2, 'Columbus Day'),
    (11, 4, 4, 'Thanksgiving Day'))
  select case extract(dow from d)::int when 6 then d - 1 when 0 then d + 1 else d end, n from fixed
  union all
  select case when n = 5 then
      (make_date(p_year, m, 1) + interval '1 month' - interval '1 day')::date
        - ((extract(dow from (make_date(p_year, m, 1) + interval '1 month' - interval '1 day'))::int - dow + 7) % 7)
    else
      make_date(p_year, m, 1) + ((dow - extract(dow from make_date(p_year, m, 1))::int + 7) % 7) + (n - 1) * 7
    end, label
  from nth
$$;

-- Fills in a year's federal holidays the first time that year is needed (not callable directly).
create function public.ensure_company_holidays(p_company_id uuid, p_year integer) returns void
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.sales_settings where company_id = p_company_id and p_year = any(holiday_years)) then
    return;
  end if;
  insert into public.company_holidays (company_id, day, name)
  select p_company_id, h.day, h.name from public.us_federal_holidays(p_year) h
  on conflict (company_id, day) do nothing;
  insert into public.sales_settings (company_id, holiday_years) values (p_company_id, array[p_year])
  on conflict (company_id) do update set holiday_years = public.sales_settings.holiday_years || p_year;
end $$;
revoke execute on function public.ensure_company_holidays(uuid, integer) from public, anon, authenticated;

-- For the settings page: this year's and next year's holidays, filled in if they aren't yet.
create function public.fill_company_holidays(p_company_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_year integer;
begin
  if not public.is_staff(p_company_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select extract(year from (now() at time zone coalesce(time_zone, 'UTC')))::int into v_year
  from public.companies where id = p_company_id;
  perform public.ensure_company_holidays(p_company_id, v_year);
  perform public.ensure_company_holidays(p_company_id, v_year + 1);
end $$;
revoke execute on function public.fill_company_holidays(uuid) from public, anon;
grant execute on function public.fill_company_holidays(uuid) to authenticated, service_role;

-- The last day to cancel: the company's cancel period in business days after p_from, skipping
-- Sundays, Saturdays (unless they count) and the company's holidays. Not callable directly.
create function public.contract_cancel_by(p_company_id uuid, p_from date) returns date
language plpgsql set search_path = '' as $$
declare
  v_days integer;
  v_skip_sat boolean;
  v_day date := p_from;
  v_left integer;
begin
  select coalesce(s.cancel_days, 3), coalesce(s.cancel_skip_saturday, true) into v_days, v_skip_sat
  from (select 1) one left join public.sales_settings s on s.company_id = p_company_id;
  perform public.ensure_company_holidays(p_company_id, extract(year from p_from)::int);
  perform public.ensure_company_holidays(p_company_id, extract(year from p_from)::int + 1);
  v_left := v_days;
  while v_left > 0 loop
    v_day := v_day + 1;
    continue when extract(dow from v_day) = 0 or (v_skip_sat and extract(dow from v_day) = 6)
      or exists (select 1 from public.company_holidays where company_id = p_company_id and day = v_day);
    v_left := v_left - 1;
  end loop;
  return v_day;
end $$;
revoke execute on function public.contract_cancel_by(uuid, date) from public, anon, authenticated;

-- ============================================================
-- The company signer switch.
-- ============================================================
alter table role_permissions drop constraint role_permissions_permission_check;
alter table role_permissions add constraint role_permissions_permission_check check (
  permission in ('send_password_reset', 'view_training')
  or (permission = 'view_all_jobs' and role in ('sales', 'office'))
  or (permission = 'schedule_jobs' and role in ('admin', 'sales', 'office'))
  or (permission = 'manage_sales' and role in ('admin', 'office'))
  or (permission = 'manage_credentials' and role = 'admin')
  or (permission = 'see_job_value' and role = 'crew')
  or (permission = 'sign_contracts' and role in ('admin', 'office'))
);

create or replace function public.seed_role_permissions() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.role_permissions (company_id, role, permission, allowed) values
    (new.id, 'admin',  'send_password_reset', true),
    (new.id, 'sales',  'send_password_reset', false),
    (new.id, 'office', 'send_password_reset', false),
    (new.id, 'crew',   'send_password_reset', false),
    (new.id, 'sales',  'view_all_jobs', true),
    (new.id, 'office', 'view_all_jobs', true),
    (new.id, 'admin',  'view_training', true),
    (new.id, 'sales',  'view_training', true),
    (new.id, 'office', 'view_training', true),
    (new.id, 'crew',   'view_training', true),
    (new.id, 'admin',  'schedule_jobs', true),
    (new.id, 'sales',  'schedule_jobs', false),
    (new.id, 'office', 'schedule_jobs', true),
    (new.id, 'admin',  'manage_sales', false),
    (new.id, 'office', 'manage_sales', false),
    (new.id, 'admin',  'manage_credentials', false),
    (new.id, 'crew',   'see_job_value', false),
    (new.id, 'admin',  'sign_contracts', false),
    (new.id, 'office', 'sign_contracts', false)
  on conflict do nothing;
  return new;
end $$;

insert into role_permissions (company_id, role, permission, allowed)
select c.id, r.role::public.user_role, 'sign_contracts', false
from companies c cross join (values ('admin'), ('office')) r(role)
on conflict do nothing;
