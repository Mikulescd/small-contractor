-- 0010: per-company, per-role permission switches (Settings > User permissions).
--
-- One switch so far: send_password_reset (who may email teammates a password reset link).
-- Everything else a role can do is still fixed by RLS. To add a switch: extend the check
-- below and seed_role_permissions(), and backfill existing companies.
-- Owners always have every permission, so they have no rows. No row = not allowed.

create table role_permissions (
  company_id uuid not null references companies(id) on delete cascade,
  role user_role not null check (role <> 'owner'),
  permission text not null check (permission in ('send_password_reset')),
  allowed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (company_id, role, permission)
);
create trigger role_permissions_updated_at before update on role_permissions
  for each row execute function public.set_updated_at();

alter table role_permissions enable row level security;
-- Admins see every switch; everyone else only their own role's (so the app can show or hide buttons).
create policy role_permissions_select on role_permissions for select to authenticated
  using (public.is_admin(company_id) or public.has_role(company_id, array[role]));
-- Only owners change them: an admin can't give themselves more access.
-- No insert/delete policies: rows are created with the company.
create policy role_permissions_update on role_permissions for update to authenticated
  using (public.has_role(company_id, array['owner']::public.user_role[]))
  with check (public.has_role(company_id, array['owner']::public.user_role[]));

-- Explicit grants (see 0007).
revoke all on role_permissions from anon, authenticated;
grant select, insert, update, delete on role_permissions to authenticated;
grant all on role_permissions to service_role;

-- Defaults for a new company. Not SECURITY DEFINER: companies are only ever created by trusted
-- code (create_company, service role), and the trigger runs as that code.
create function public.seed_role_permissions() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.role_permissions (company_id, role, permission, allowed) values
    (new.id, 'admin',  'send_password_reset', true),
    (new.id, 'sales',  'send_password_reset', false),
    (new.id, 'office', 'send_password_reset', false),
    (new.id, 'crew',   'send_password_reset', false)
  on conflict do nothing;
  return new;
end $$;
revoke execute on function public.seed_role_permissions() from public, anon, authenticated;
create trigger companies_seed_permissions after insert on companies
  for each row execute function public.seed_role_permissions();

-- Companies that already exist.
insert into role_permissions (company_id, role, permission, allowed)
select c.id, r.role, 'send_password_reset', r.role = 'admin'
from companies c cross join unnest(array['admin', 'sales', 'office', 'crew']::user_role[]) as r(role)
on conflict do nothing;
