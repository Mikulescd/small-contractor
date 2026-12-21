-- 0025: sales tiers. Owners set up tiers (a name and a commission rate) and give each sales rep
-- one, on the invite or on the Team page. The tier sets the rate. Owners only: admins never see
-- tiers or rates, and a rep sees their own only while the company's switch is on.
-- Rates are whole basis points (1000 = 10%), so they never pick up rounding errors.

create table sales_tiers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null check (name = trim(name) and length(name) between 1 and 60),
  rate_bp integer not null check (rate_bp between 1 and 10000),
  used_at timestamptz,    -- first given to a rep; from then on it can be retired but not deleted
  retired_at timestamptz, -- no longer offered
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id)
);
create unique index sales_tiers_name on sales_tiers (company_id, lower(name)) where retired_at is null;
create trigger sales_tiers_updated_at before update on sales_tiers
  for each row execute function public.set_updated_at();

create table sales_rep_tiers (
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null,
  tier_id uuid not null,
  updated_at timestamptz not null default now(),
  primary key (company_id, user_id),
  foreign key (company_id, user_id) references memberships (company_id, user_id) on delete cascade,
  foreign key (tier_id, company_id) references sales_tiers (id, company_id)
);
create index on sales_rep_tiers (tier_id);
create index on sales_rep_tiers (user_id);
create trigger sales_rep_tiers_updated_at before update on sales_rep_tiers
  for each row execute function public.set_updated_at();

-- The tier picked on an open invite. Its own table because admins can read invitations.
create table invitation_sales_tiers (
  invitation_id uuid primary key references invitations(id) on delete cascade,
  company_id uuid not null references companies(id) on delete cascade,
  tier_id uuid not null,
  foreign key (tier_id, company_id) references sales_tiers (id, company_id)
);
create index on invitation_sales_tiers (tier_id);
create index on invitation_sales_tiers (company_id);

-- No row = the defaults.
create table sales_settings (
  company_id uuid primary key references companies(id) on delete cascade,
  reps_see_tier boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger sales_settings_updated_at before update on sales_settings
  for each row execute function public.set_updated_at();

-- ============================================================
-- Access
-- ============================================================
-- SECURITY DEFINER: reps can't read sales_settings themselves.
create function public.sales_reps_see_tier(p_company_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_company_id in (select public.my_company_ids())
    and coalesce((select reps_see_tier from public.sales_settings where company_id = p_company_id), true)
$$;
revoke execute on function public.sales_reps_see_tier(uuid) from public, anon;
grant execute on function public.sales_reps_see_tier(uuid) to authenticated, service_role;

alter table sales_tiers enable row level security;
alter table sales_rep_tiers enable row level security;
alter table invitation_sales_tiers enable row level security;
alter table sales_settings enable row level security;

create policy sales_rep_tiers_select on sales_rep_tiers for select to authenticated using (
  public.has_role(company_id, array['owner']::public.user_role[])
  or (user_id = (select auth.uid()) and public.sales_reps_see_tier(company_id)));
create policy sales_rep_tiers_insert on sales_rep_tiers for insert to authenticated
  with check (public.has_role(company_id, array['owner']::public.user_role[]));
create policy sales_rep_tiers_update on sales_rep_tiers for update to authenticated
  using (public.has_role(company_id, array['owner']::public.user_role[]))
  with check (public.has_role(company_id, array['owner']::public.user_role[]));
create policy sales_rep_tiers_delete on sales_rep_tiers for delete to authenticated
  using (public.has_role(company_id, array['owner']::public.user_role[]));

-- A rep sees only the tier they're on (the subquery goes through the policy above).
create policy sales_tiers_select on sales_tiers for select to authenticated using (
  public.has_role(company_id, array['owner']::public.user_role[])
  or id in (select r.tier_id from public.sales_rep_tiers r where r.user_id = (select auth.uid())));
create policy sales_tiers_insert on sales_tiers for insert to authenticated
  with check (public.has_role(company_id, array['owner']::public.user_role[]));
create policy sales_tiers_update on sales_tiers for update to authenticated
  using (public.has_role(company_id, array['owner']::public.user_role[]))
  with check (public.has_role(company_id, array['owner']::public.user_role[]));
create policy sales_tiers_delete on sales_tiers for delete to authenticated
  using (public.has_role(company_id, array['owner']::public.user_role[]));

create policy invitation_sales_tiers_all on invitation_sales_tiers for all to authenticated
  using (public.has_role(company_id, array['owner']::public.user_role[]))
  with check (public.has_role(company_id, array['owner']::public.user_role[]));
create policy sales_settings_all on sales_settings for all to authenticated
  using (public.has_role(company_id, array['owner']::public.user_role[]))
  with check (public.has_role(company_id, array['owner']::public.user_role[]));

-- Explicit grants (see 0007).
revoke all on sales_tiers, sales_rep_tiers, invitation_sales_tiers, sales_settings from anon, authenticated;
grant select, insert, update, delete on sales_tiers, sales_rep_tiers, invitation_sales_tiers, sales_settings to authenticated;
grant all on sales_tiers, sales_rep_tiers, invitation_sales_tiers, sales_settings to service_role;

-- ============================================================
-- Rules. Error codes the app maps to messages:
--   ST409 the tier is in use, so it can't be retired · ST410 it has been used, so it can't be deleted
--   ST422 not a sales rep / sales invite · ST423 the tier is retired
-- ============================================================
create function public.sales_tiers_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- Deleting the whole company takes its tiers along.
    if old.used_at is not null and exists (select 1 from public.companies where id = old.company_id) then
      raise exception 'This tier has been used' using errcode = 'ST410';
    end if;
    return old;
  end if;
  if old.used_at is not null then new.used_at := old.used_at; end if;
  if new.retired_at is not null and old.retired_at is null
     and (exists (select 1 from public.sales_rep_tiers where tier_id = old.id)
       or exists (select 1 from public.invitation_sales_tiers where tier_id = old.id)) then
    raise exception 'This tier is in use' using errcode = 'ST409';
  end if;
  return new;
end $$;
create trigger sales_tiers_guard before update or delete on sales_tiers
  for each row execute function public.sales_tiers_guard();

create function public.sales_rep_tiers_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.memberships
                 where company_id = new.company_id and user_id = new.user_id and role = 'sales') then
    raise exception 'Only sales reps have a tier' using errcode = 'ST422';
  end if;
  if tg_op = 'INSERT' or new.tier_id <> old.tier_id then
    -- Locks the tier, so it can't be retired at the same moment.
    perform 1 from public.sales_tiers
    where id = new.tier_id and company_id = new.company_id and retired_at is null for update;
    if not found then
      raise exception 'That tier is retired' using errcode = 'ST423';
    end if;
    update public.sales_tiers set used_at = now() where id = new.tier_id and used_at is null;
  end if;
  return new;
end $$;
create trigger sales_rep_tiers_guard before insert or update on sales_rep_tiers
  for each row execute function public.sales_rep_tiers_guard();

create function public.invitation_sales_tiers_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.invitations
                 where id = new.invitation_id and company_id = new.company_id and role = 'sales') then
    raise exception 'Only sales invites have a tier' using errcode = 'ST422';
  end if;
  perform 1 from public.sales_tiers
  where id = new.tier_id and company_id = new.company_id and retired_at is null for update;
  if not found then
    raise exception 'That tier is retired' using errcode = 'ST423';
  end if;
  return new;
end $$;
create trigger invitation_sales_tiers_guard before insert or update on invitation_sales_tiers
  for each row execute function public.invitation_sales_tiers_guard();

-- ============================================================
-- Notices: "choose a tier" for owners. It's about a person, not a job, so job_id is empty.
-- Phones get the text without the rep's name.
-- ============================================================
alter table notifications alter column job_id drop not null;
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (
  kind in ('scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders', 'choose_tier'));
alter table notifications add constraint notifications_job_check check ((job_id is null) = (kind = 'choose_tier'));

alter table companies drop constraint companies_push_kinds_check;
alter table companies add constraint companies_push_kinds_check check (
  push_kinds <@ array['scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders', 'choose_tier']);
alter table companies alter column push_kinds
  set default array['scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders', 'choose_tier'];
update companies set push_kinds = push_kinds || 'choose_tier'::text;

-- Someone became a sales rep without a tier. Runs at the end of the transaction, after
-- accept_invitation has had its chance to carry the invite's tier over. Companies without tiers
-- aren't bothered, and neither is the owner who made the change (they're looking at the page).
-- SECURITY DEFINER: people can't write notices, and admins can't see tiers.
create function public.memberships_need_tier() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (company_id, user_id, kind, title, body, dedupe_key)
  select m.company_id, o.user_id, 'choose_tier', coalesce(m.full_name, m.email, 'New sales rep'),
    'A sales rep needs a tier. Choose one on the Team page.', 'choose_tier:' || m.id
  from public.memberships m
  join public.memberships o on o.company_id = m.company_id and o.role = 'owner'
  where m.id = new.id and m.role = 'sales'
    and o.user_id is distinct from (select auth.uid())
    and not exists (select 1 from public.sales_rep_tiers r where r.company_id = m.company_id and r.user_id = m.user_id)
    and exists (select 1 from public.sales_tiers t where t.company_id = m.company_id and t.retired_at is null)
  on conflict (user_id, dedupe_key) do nothing;
  return null;
end $$;
create constraint trigger memberships_need_tier after insert or update of role on memberships
  deferrable initially deferred for each row
  when (new.role = 'sales') execute function public.memberships_need_tier();

-- Once a tier is chosen, or they stop being a sales rep, the notice has done its job.
create function public.clear_choose_tier_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications n using public.memberships m
  where m.company_id = new.company_id and m.user_id = new.user_id
    and n.company_id = m.company_id and n.dedupe_key = 'choose_tier:' || m.id;
  return null;
end $$;
create trigger clear_choose_tier_notice after insert on sales_rep_tiers
  for each row execute function public.clear_choose_tier_notice();

create function public.memberships_drop_tier() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    delete from public.sales_rep_tiers where company_id = old.company_id and user_id = old.user_id;
  end if;
  delete from public.notifications where company_id = old.company_id and dedupe_key = 'choose_tier:' || old.id;
  return null;
end $$;
create trigger memberships_drop_tier after update of role on memberships
  for each row when (old.role = 'sales' and new.role <> 'sales') execute function public.memberships_drop_tier();
create trigger memberships_drop_tier_removed after delete on memberships
  for each row when (old.role = 'sales') execute function public.memberships_drop_tier();

-- Inviting the same email again as another role drops the tier picked before.
create function public.invitations_drop_tier() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.invitation_sales_tiers where invitation_id = new.id;
  return null;
end $$;
create trigger invitations_drop_tier after update of role on invitations
  for each row when (old.role = 'sales' and new.role <> 'sales') execute function public.invitations_drop_tier();

revoke execute on function public.sales_tiers_guard(), public.sales_rep_tiers_guard(), public.invitation_sales_tiers_guard(),
  public.memberships_need_tier(), public.clear_choose_tier_notice(), public.memberships_drop_tier(),
  public.invitations_drop_tier() from public, anon, authenticated;

-- ============================================================
-- accept_invitation: same as 0018, plus the invite's tier.
-- ============================================================
create or replace function public.accept_invitation(p_invitation_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.invitations;
  v_user auth.users;
  v_matches uuid[];
  v_worker public.crew_workers;
  v_tier_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select * into v_inv from public.invitations where id = p_invitation_id for update;
  if not found then
    raise exception 'Invitation not found' using errcode = 'IV404';
  end if;

  select * into v_user from auth.users where id = v_uid;
  if lower(v_user.email) is distinct from v_inv.email or v_user.email_confirmed_at is null then
    raise exception 'This invitation is for a different email' using errcode = 'IV403';
  end if;
  if v_inv.expires_at < now() then
    raise exception 'Invitation expired' using errcode = 'IV410';
  end if;
  if exists (select 1 from public.memberships where user_id = v_uid and company_id <> v_inv.company_id) then
    raise exception 'Already in another company' using errcode = 'IV409';
  end if;

  v_matches := case when v_inv.crew_worker_id is not null then array[v_inv.crew_worker_id]
    else array(select public.matching_crew_workers(v_inv.company_id, v_inv.email, v_inv.phone)) end;
  if cardinality(v_matches) = 1 then
    select * into v_worker from public.crew_workers
    where id = v_matches[1] and company_id = v_inv.company_id for update;
  end if;

  insert into public.memberships (company_id, user_id, role, full_name, email, phone)
  values (v_inv.company_id, v_uid, v_inv.role,
          coalesce(v_worker.name, nullif(trim(v_user.raw_user_meta_data ->> 'full_name'), '')), v_user.email,
          coalesce(v_inv.phone, v_worker.phone))
  on conflict (company_id, user_id) do nothing;

  -- The tier picked on the invite. If it isn't there, owners are told to choose one.
  select t.id into v_tier_id
  from public.invitation_sales_tiers i join public.sales_tiers t on t.id = i.tier_id and t.retired_at is null
  where i.invitation_id = v_inv.id;

  -- Before the entry goes: deleting it updates invites linked to it, and the invitations guard
  -- refuses an invite for someone who is now a member.
  delete from public.invitations where id = v_inv.id;

  if v_tier_id is not null
     and exists (select 1 from public.memberships where company_id = v_inv.company_id and user_id = v_uid and role = 'sales') then
    insert into public.sales_rep_tiers (company_id, user_id, tier_id)
    values (v_inv.company_id, v_uid, v_tier_id)
    on conflict (company_id, user_id) do nothing;
  end if;

  if v_worker.id is not null then
    insert into public.crew_members (crew_id, user_id, company_id)
    select crew_id, v_uid, company_id from public.crew_worker_members where worker_id = v_worker.id
    on conflict do nothing;
    update public.crews set leader_user_id = v_uid, leader_worker_id = null where leader_worker_id = v_worker.id;
    delete from public.crew_workers where id = v_worker.id; -- and their crew_worker_members
  end if;

  return v_inv.company_id;
end $$;
