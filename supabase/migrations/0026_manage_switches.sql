-- 0026: two more permission switches, both off to start. Owners always can.
--   manage_sales        admin/office: Sales settings (tiers, rates, what reps see) and each rep's tier
--   manage_credentials  admin: third-party credentials (the saved secret still can't be read back)
-- Only owners change switches (0010), so nobody can give themselves either one.

alter table role_permissions drop constraint role_permissions_permission_check;
alter table role_permissions add constraint role_permissions_permission_check check (
  permission in ('send_password_reset', 'view_training')
  or (permission = 'view_all_jobs' and role in ('sales', 'office'))
  or (permission = 'schedule_jobs' and role in ('admin', 'sales', 'office'))
  or (permission = 'manage_sales' and role in ('admin', 'office'))
  or (permission = 'manage_credentials' and role = 'admin')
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
    (new.id, 'admin',  'manage_credentials', false)
  on conflict do nothing;
  return new;
end $$;

insert into role_permissions (company_id, role, permission, allowed)
select c.id, v.role::user_role, v.permission, false
from companies c cross join (values
  ('admin', 'manage_sales'), ('office', 'manage_sales'), ('admin', 'manage_credentials')
) as v(role, permission)
on conflict do nothing;

-- ============================================================
-- Sales settings: "owner" becomes "anyone allowed to manage them" (has_permission says yes to owners)
-- ============================================================
drop policy sales_rep_tiers_select on sales_rep_tiers;
drop policy sales_rep_tiers_insert on sales_rep_tiers;
drop policy sales_rep_tiers_update on sales_rep_tiers;
drop policy sales_rep_tiers_delete on sales_rep_tiers;
create policy sales_rep_tiers_select on sales_rep_tiers for select to authenticated using (
  public.has_permission(company_id, 'manage_sales')
  or (user_id = (select auth.uid()) and public.sales_reps_see_tier(company_id)));
create policy sales_rep_tiers_insert on sales_rep_tiers for insert to authenticated
  with check (public.has_permission(company_id, 'manage_sales'));
create policy sales_rep_tiers_update on sales_rep_tiers for update to authenticated
  using (public.has_permission(company_id, 'manage_sales'))
  with check (public.has_permission(company_id, 'manage_sales'));
create policy sales_rep_tiers_delete on sales_rep_tiers for delete to authenticated
  using (public.has_permission(company_id, 'manage_sales'));

drop policy sales_tiers_select on sales_tiers;
drop policy sales_tiers_insert on sales_tiers;
drop policy sales_tiers_update on sales_tiers;
drop policy sales_tiers_delete on sales_tiers;
create policy sales_tiers_select on sales_tiers for select to authenticated using (
  public.has_permission(company_id, 'manage_sales')
  or id in (select r.tier_id from public.sales_rep_tiers r where r.user_id = (select auth.uid())));
create policy sales_tiers_insert on sales_tiers for insert to authenticated
  with check (public.has_permission(company_id, 'manage_sales'));
create policy sales_tiers_update on sales_tiers for update to authenticated
  using (public.has_permission(company_id, 'manage_sales'))
  with check (public.has_permission(company_id, 'manage_sales'));
create policy sales_tiers_delete on sales_tiers for delete to authenticated
  using (public.has_permission(company_id, 'manage_sales'));

drop policy invitation_sales_tiers_all on invitation_sales_tiers;
create policy invitation_sales_tiers_all on invitation_sales_tiers for all to authenticated
  using (public.has_permission(company_id, 'manage_sales'))
  with check (public.has_permission(company_id, 'manage_sales'));
drop policy sales_settings_all on sales_settings;
create policy sales_settings_all on sales_settings for all to authenticated
  using (public.has_permission(company_id, 'manage_sales'))
  with check (public.has_permission(company_id, 'manage_sales'));

-- "Choose a tier" goes to everyone who can choose one. Otherwise the same as 0025.
create or replace function public.memberships_need_tier() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (company_id, user_id, kind, title, body, dedupe_key)
  select m.company_id, o.user_id, 'choose_tier', coalesce(m.full_name, m.email, 'New sales rep'),
    'A sales rep needs a tier. Choose one on the Team page.', 'choose_tier:' || m.id
  from public.memberships m
  join public.memberships o on o.company_id = m.company_id and (
    o.role = 'owner'
    or exists (select 1 from public.role_permissions p
               where p.company_id = o.company_id and p.role = o.role and p.permission = 'manage_sales' and p.allowed))
  where m.id = new.id and m.role = 'sales'
    and o.user_id is distinct from (select auth.uid())
    and not exists (select 1 from public.sales_rep_tiers r where r.company_id = m.company_id and r.user_id = m.user_id)
    and exists (select 1 from public.sales_tiers t where t.company_id = m.company_id and t.retired_at is null)
  on conflict (user_id, dedupe_key) do nothing;
  return null;
end $$;

-- ============================================================
-- Third-party credentials
-- ============================================================
drop policy integration_credentials_select on integration_credentials;
drop policy integration_credentials_delete on integration_credentials;
create policy integration_credentials_select on integration_credentials for select to authenticated
  using (public.has_permission(company_id, 'manage_credentials'));
create policy integration_credentials_delete on integration_credentials for delete to authenticated
  using (public.has_permission(company_id, 'manage_credentials'));

-- Same as 0011 except who may call it. p_secret null = keep the saved one.
create or replace function public.save_integration_credentials(
  p_company_id uuid, p_provider text, p_config jsonb, p_secret text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_secret_id uuid;
begin
  if not public.has_permission(p_company_id, 'manage_credentials') then
    raise exception 'Not allowed to manage credentials' using errcode = '42501';
  end if;
  select secret_id into v_secret_id from public.integration_credentials
  where company_id = p_company_id and provider = p_provider for update;

  if v_secret_id is null then
    if coalesce(p_secret, '') = '' then
      raise exception 'A secret is required' using errcode = '22023';
    end if;
    v_secret_id := vault.create_secret(p_secret, p_company_id::text || '/' || p_provider);
  elsif coalesce(p_secret, '') <> '' then
    perform vault.update_secret(v_secret_id, p_secret);
  end if;

  insert into public.integration_credentials (company_id, provider, config, secret_id, updated_by)
  values (p_company_id, p_provider, p_config, v_secret_id, (select auth.uid()))
  on conflict (company_id, provider) do update
    set config = excluded.config, updated_by = excluded.updated_by, updated_at = now();
end $$;
