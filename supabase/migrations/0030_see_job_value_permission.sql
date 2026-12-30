-- 0030: the crew job-value setting (0029) becomes a crew switch in User permissions, "See jobs'
-- estimated value", off to start: crew don't see values unless an owner turns it on. Every company,
-- new or existing, starts with it off. Other roles always see values. Only owners change switches.
-- Values stay in job_values (0029); its read rule now follows this switch.

alter table role_permissions drop constraint role_permissions_permission_check;
alter table role_permissions add constraint role_permissions_permission_check check (
  permission in ('send_password_reset', 'view_training')
  or (permission = 'view_all_jobs' and role in ('sales', 'office'))
  or (permission = 'schedule_jobs' and role in ('admin', 'sales', 'office'))
  or (permission = 'manage_sales' and role in ('admin', 'office'))
  or (permission = 'manage_credentials' and role = 'admin')
  or (permission = 'see_job_value' and role = 'crew')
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
    (new.id, 'crew',   'see_job_value', false)
  on conflict do nothing;
  return new;
end $$;

insert into role_permissions (company_id, role, permission, allowed)
select id, 'crew', 'see_job_value', false from companies
on conflict do nothing;

-- Crew see values only with the switch on; everyone else always does.
create or replace function public.can_see_job_value(p_company_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select not public.has_role(p_company_id, array['crew']::public.user_role[])
    or public.has_permission(p_company_id, 'see_job_value')
$$;

alter table companies drop column crew_hide_job_value;
