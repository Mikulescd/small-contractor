-- 0003: signup — create a company and make the current user its owner.
-- Called from the app as: supabase.rpc('create_company', { p_name, p_full_name })
-- Default job stages are seeded by the companies_seed_stages trigger (0002).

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

  insert into public.memberships (company_id, user_id, role, full_name)
  values (v_company_id, v_uid, 'owner', nullif(trim(p_full_name), ''));

  return v_company_id;
end $$;

revoke execute on function public.create_company(text, text) from public, anon;
grant execute on function public.create_company(text, text) to authenticated;
