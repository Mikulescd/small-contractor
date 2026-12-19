-- 0018: someone on a crew without a login (crew_workers) becomes a team member when they accept
-- an invite. Either the invite was made from their entry (crew_worker_id), or the email or phone
-- on the invite matches exactly one entry.

alter table invitations
  add column phone text check (length(phone) between 1 and 30),
  add column crew_worker_id uuid,
  add constraint invitations_crew_worker_fkey foreign key (crew_worker_id, company_id)
    references crew_workers (id, company_id) on delete set null (crew_worker_id);
create index on invitations (crew_worker_id);

-- Phone numbers as comparable digits: "+1 (555) 123-4567" and "555.123.4567" are the same.
-- Null when there are too few digits to be a phone number.
create function public.phone_key(p_phone text) returns text
language sql immutable set search_path = '' as $$
  select case
    when length(d) = 11 and left(d, 1) = '1' then substr(d, 2)
    when length(d) >= 7 then d
  end
  from (select regexp_replace(coalesce(p_phone, ''), '\D', '', 'g') as d) x
$$;

-- Entries with this email or phone. Runs with the caller's access (RLS), except inside accept_invitation.
create function public.matching_crew_workers(p_company_id uuid, p_email text, p_phone text) returns setof uuid
language sql stable set search_path = '' as $$
  select w.id from public.crew_workers w
  where w.company_id = p_company_id
    and (lower(w.email) = lower(p_email) or public.phone_key(w.phone) = public.phone_key(p_phone))
$$;

-- For the invite list: whose entry each open invite will replace. More than one match = nobody's.
create function public.invite_crew_workers(p_company_id uuid)
returns table (invitation_id uuid, crew_worker_id uuid, worker_name text, matches integer)
language sql stable set search_path = '' as $$
  select i.id, (array_agg(w.id))[1], min(w.name), count(*)::integer
  from public.invitations i
  join public.crew_workers w on w.company_id = i.company_id
    and case when i.crew_worker_id is not null then w.id = i.crew_worker_id
        else w.id in (select public.matching_crew_workers(i.company_id, i.email, i.phone)) end
  where i.company_id = p_company_id
  group by i.id
$$;

revoke execute on function public.phone_key(text), public.matching_crew_workers(uuid, text, text),
  public.invite_crew_workers(uuid) from public, anon;
grant execute on function public.phone_key(text), public.matching_crew_workers(uuid, text, text),
  public.invite_crew_workers(uuid) to authenticated, service_role;

-- Same as 0008, plus the phone and the swap. Only details the company entered are matched, never
-- what the person typed at sign-up, so nobody can claim someone else's place on a crew.
create or replace function public.accept_invitation(p_invitation_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.invitations;
  v_user auth.users;
  v_matches uuid[];
  v_worker public.crew_workers;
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

  -- Before the entry goes: deleting it updates invites linked to it, and the invitations guard
  -- refuses an invite for someone who is now a member.
  delete from public.invitations where id = v_inv.id;

  if v_worker.id is not null then
    insert into public.crew_members (crew_id, user_id, company_id)
    select crew_id, v_uid, company_id from public.crew_worker_members where worker_id = v_worker.id
    on conflict do nothing;
    update public.crews set leader_user_id = v_uid, leader_worker_id = null where leader_worker_id = v_worker.id;
    delete from public.crew_workers where id = v_worker.id; -- and their crew_worker_members
  end if;

  return v_inv.company_id;
end $$;
