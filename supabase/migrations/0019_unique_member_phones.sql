-- 0019: two people on the same team can't have the same phone number. (Emails can't repeat already:
-- sign-in emails are unique, and invitations_guard refuses a teammate's email.)
-- A trigger rather than a unique index, so duplicates saved before this stay until someone edits them.

create function public.memberships_phone_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.phone_key(new.phone) is null
     or (tg_op = 'UPDATE' and public.phone_key(new.phone) is not distinct from public.phone_key(old.phone)) then
    return new;
  end if;
  if exists (
    select 1 from public.memberships m
    where m.company_id = new.company_id and m.id <> new.id
      and public.phone_key(m.phone) = public.phone_key(new.phone)
  ) then
    if tg_op = 'UPDATE' then
      raise exception 'Phone number belongs to a teammate' using errcode = 'TM409';
    end if;
    -- Joining: the number was taken after the invite was made. Let them in without it.
    new.phone := null;
  end if;
  return new;
end $$;

revoke execute on function public.memberships_phone_guard() from public, anon, authenticated;

create trigger memberships_phone_guard before insert or update of phone on memberships
  for each row execute function public.memberships_phone_guard();
