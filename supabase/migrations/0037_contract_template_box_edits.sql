-- Customer contracts: a used template's boxes can be changed. Each document keeps its own copy of
-- the boxes and its own filled PDF (0035), so changes only apply to documents made afterward. The
-- PDF itself (file, fingerprint, pages) still can't change once used, and a used template still
-- can't be deleted (retire it instead). Error CT410.

create or replace function public.contract_templates_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.used_at is not null and exists (select 1 from public.companies where id = old.company_id) then
      raise exception 'This contract has been used' using errcode = 'CT410';
    end if;
    return old;
  end if;
  if new.company_id <> old.company_id then
    raise exception 'Templates stay in their company' using errcode = 'CT403';
  end if;
  if old.used_at is not null then
    new.used_at := old.used_at;
    if new.storage_path <> old.storage_path or new.file_sha256 <> old.file_sha256 or new.pages <> old.pages then
      raise exception 'This contract''s PDF has been used' using errcode = 'CT410';
    end if;
  end if;
  return new;
end $$;
