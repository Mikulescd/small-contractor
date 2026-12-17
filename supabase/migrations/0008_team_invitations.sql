-- 0008: team invitations (copy-link for now; no email sending yet).
--
-- Flow: an owner/admin creates an invitation for an email + role. The app keeps the random
-- link token only long enough to show it; the table stores its SHA-256 hash. The invitee opens
-- /invite/<token>, signs up or logs in with THAT email, and accepts. Accepting is authorized by
-- the signed-in, confirmed email matching the invitation, not by the token, so a forwarded link
-- is useless to anyone else. Someone already in another company is refused (no company switcher yet).

-- ============================================================
-- memberships.email: so the Team page can show who's who
-- ============================================================
alter table memberships add column email text;
update memberships m set email = u.email from auth.users u where u.id = m.user_id;

-- The guard now also:
--  * keeps email read-only for app users (only trusted code sets it), and
--  * applies its permission checks to app users only. Trusted code (service role, and the
--    reviewed SECURITY DEFINER functions such as accept_invitation, which runs as the table
--    owner) is exempt. accept_invitation must be able to add an invited owner.
create or replace function public.memberships_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_company uuid := coalesce(new.company_id, old.company_id);
  v_app_user boolean := v_uid is not null and current_user in ('authenticated', 'anon');
begin
  -- Cascade from deleting the whole company: nothing to protect.
  if tg_op = 'DELETE' and not exists (select 1 from public.companies where id = old.company_id) then
    return old;
  end if;

  if tg_op = 'UPDATE' and (new.company_id <> old.company_id or new.user_id <> old.user_id) then
    raise exception 'company_id and user_id cannot be changed';
  end if;

  if v_app_user and tg_op = 'UPDATE' and new.email is distinct from old.email then
    raise exception 'email cannot be changed here' using errcode = '42501';
  end if;
  if v_app_user and tg_op = 'INSERT' then
    new.email := null; -- app users can't set someone's email; trusted code fills it in
  end if;

  -- The first membership of a brand-new company (created by create_company) is always allowed.
  if v_app_user
     and not (tg_op = 'INSERT' and not exists (
       select 1 from public.memberships where company_id = new.company_id)) then
    if tg_op = 'UPDATE' and new.role is distinct from old.role and not public.is_admin(v_company) then
      raise exception 'Only owners and admins can change roles';
    end if;
    if (   (tg_op = 'INSERT' and new.role = 'owner')
        or (tg_op = 'DELETE' and old.role = 'owner')
        or (tg_op = 'UPDATE' and new.role is distinct from old.role and 'owner' in (old.role, new.role)))
       and not public.has_role(v_company, array['owner']::public.user_role[]) then
      raise exception 'Only owners can grant or remove the owner role';
    end if;
  end if;

  if tg_op in ('UPDATE','DELETE') and old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner')
     and not exists (
       select 1 from public.memberships
       where company_id = old.company_id and role = 'owner' and id <> old.id
     ) then
    raise exception 'A company must keep at least one owner';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

-- create_company: same as 0003, plus the owner's email.
create or replace function public.create_company(p_name text, p_full_name text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_company_id uuid;
  v_name text := trim(p_name);
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if v_name is null or length(v_name) not between 1 and 120 then
    raise exception 'Company name must be 1-120 characters' using errcode = '22023';
  end if;

  insert into public.companies (name) values (v_name)
  returning id into v_company_id;

  insert into public.memberships (company_id, user_id, role, full_name, email)
  values (v_company_id, v_uid, 'owner', nullif(trim(p_full_name), ''),
          (select u.email from auth.users u where u.id = v_uid));

  return v_company_id;
end $$;

-- ============================================================
-- invitations
-- ============================================================
create table invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email like '%_@_%' and length(email) <= 254),
  role user_role not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid default auth.uid() references auth.users(id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One open invitation per email per company; inviting again replaces the link.
  unique (company_id, email)
);
create trigger invitations_updated_at before update on invitations
  for each row execute function public.set_updated_at();

-- Only owners invite owners; can't invite someone already on the team; can't move companies.
create or replace function public.invitations_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.company_id <> old.company_id then
    raise exception 'company_id cannot be changed';
  end if;
  if new.role = 'owner' and (select auth.uid()) is not null and current_user in ('authenticated', 'anon')
     and not public.has_role(new.company_id, array['owner']::public.user_role[]) then
    raise exception 'Only owners can invite an owner' using errcode = '42501';
  end if;
  if exists (select 1 from public.memberships m where m.company_id = new.company_id and lower(m.email) = new.email) then
    raise exception 'Already a member of this company' using errcode = 'IV409';
  end if;
  return new;
end $$;
create trigger invitations_guard before insert or update on invitations
  for each row execute function public.invitations_guard();

alter table invitations enable row level security;
create policy invitations_select on invitations for select to authenticated
  using (public.is_admin(company_id));
create policy invitations_insert on invitations for insert to authenticated
  with check (public.is_admin(company_id));
create policy invitations_update on invitations for update to authenticated
  using (public.is_admin(company_id)) with check (public.is_admin(company_id));
create policy invitations_delete on invitations for delete to authenticated
  using (public.is_admin(company_id));

-- Explicit grants (see 0007).
revoke all on invitations from anon, authenticated;
grant select, insert, update, delete on invitations to authenticated;
grant all on invitations to service_role;

-- ============================================================
-- Invitee-side functions (SECURITY DEFINER: the invitee isn't a member yet)
-- ============================================================

-- What an invite link is for. Anyone with the link may see the company name, email and role.
-- Returns no row for an unknown token.
create or replace function public.get_invitation(p_token text)
returns table (id uuid, company_name text, email text, role public.user_role, expired boolean)
language sql stable security definer set search_path = '' as $$
  select i.id, c.name, i.email, i.role, i.expires_at < now()
  from public.invitations i join public.companies c on c.id = i.company_id
  where i.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
$$;

-- Open invitations for the signed-in user's email (shown on the company setup page).
create or replace function public.my_invitations()
returns table (id uuid, company_name text, role public.user_role, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, c.name, i.role, i.expires_at
  from public.invitations i
  join public.companies c on c.id = i.company_id
  join auth.users u on u.id = (select auth.uid())
  where i.email = lower(u.email) and u.email_confirmed_at is not null and i.expires_at >= now()
  order by i.created_at
$$;

-- Join the company. Error codes the app maps to messages:
--   IV404 no such invitation · IV410 expired · IV403 signed in with a different/unconfirmed email
--   IV409 already in another company
create or replace function public.accept_invitation(p_invitation_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.invitations;
  v_user auth.users;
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

  insert into public.memberships (company_id, user_id, role, full_name, email)
  values (v_inv.company_id, v_uid, v_inv.role,
          nullif(trim(v_user.raw_user_meta_data ->> 'full_name'), ''), v_user.email)
  on conflict (company_id, user_id) do nothing;

  delete from public.invitations where id = v_inv.id;
  return v_inv.company_id;
end $$;

revoke execute on function public.get_invitation(text) from public;
grant execute on function public.get_invitation(text) to anon, authenticated, service_role;
revoke execute on function public.my_invitations() from public, anon;
grant execute on function public.my_invitations() to authenticated, service_role;
revoke execute on function public.accept_invitation(uuid) from public, anon;
grant execute on function public.accept_invitation(uuid) to authenticated, service_role;
