-- 0009: someone with an open team invitation joins that team; they can't start their own company.
-- (Product decision 2026-12-17.) Once the invitation is cancelled or expires, they can.
-- Same as 0008's create_company, plus the invitation check (same rule as my_invitations()).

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
  if exists (
    select 1 from public.invitations i join auth.users u on u.id = v_uid
    where i.email = lower(u.email) and u.email_confirmed_at is not null and i.expires_at >= now()
  ) then
    raise exception 'You have an open team invitation; join that team instead' using errcode = 'IV428';
  end if;

  insert into public.companies (name) values (v_name)
  returning id into v_company_id;

  insert into public.memberships (company_id, user_id, role, full_name, email)
  values (v_company_id, v_uid, 'owner', nullif(trim(p_full_name), ''),
          (select u.email from auth.users u where u.id = v_uid));

  return v_company_id;
end $$;
