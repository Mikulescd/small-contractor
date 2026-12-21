-- 0024: notices on the phone. Each device that turns them on is saved here. When a notice is
-- written, the database hands it to the app's push route (/api/push/send), which delivers it.
-- Each company picks which kinds go to phones (Crew settings); all kinds still show in the app.
-- Until push_url and push_secret are stored in Vault, nothing is sent.

create extension if not exists pg_net with schema extensions;

-- Which notice kinds go to phones. All of them to start.
alter table companies add column push_kinds text[] not null
  default array['scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders']
  check (push_kinds <@ array['scheduled', 'changed', 'cancelled', 'reminder', 'text_crew', 'text_leaders']);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  endpoint text not null unique check (endpoint like 'https://%' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 1 and 200),
  auth text not null check (length(auth) between 1 and 100),
  device text check (length(device) <= 100), -- e.g. "iPhone", so people can tell their devices apart
  created_at timestamptz not null default now(),
  -- Leaving the company stops their phone notices.
  foreign key (company_id, user_id) references memberships (company_id, user_id) on delete cascade
);
create index on push_subscriptions (user_id);
create index on push_subscriptions (company_id, user_id);

alter table push_subscriptions enable row level security;
-- Your own devices only.
create policy push_subscriptions_select on push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()) and company_id in (select public.my_company_ids()));
create policy push_subscriptions_insert on push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()) and company_id in (select public.my_company_ids()));
create policy push_subscriptions_delete on push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()) and company_id in (select public.my_company_ids()));
-- No update policy: a changed device is removed and added again.

-- Explicit grants (see 0007).
revoke all on push_subscriptions from anon, authenticated;
grant select, insert, update, delete on push_subscriptions to authenticated;
grant all on push_subscriptions to service_role;

-- ============================================================
-- Hand each new notice to the push route. Notices are only written by the database itself
-- (no insert policy), so this runs as the database owner and can read Vault.
-- The lock screen shows the notice text only (it names no job, customer or address).
-- ============================================================
create function public.notifications_push() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_url text;
  v_secret text;
  v_subs jsonb;
begin
  if not exists (select 1 from public.companies where id = new.company_id and new.kind = any (push_kinds)) then
    return null;
  end if;
  select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'keys', jsonb_build_object('p256dh', p256dh, 'auth', auth)))
  into v_subs
  from public.push_subscriptions where user_id = new.user_id and company_id = new.company_id;
  if v_subs is null then return null; end if;

  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_secret';
  if v_url is null or v_secret is null then return null; end if;

  perform net.http_post(
    url := v_url,
    body := jsonb_build_object(
      'notice', jsonb_build_object('id', new.id, 'kind', new.kind, 'body', new.body),
      'subscriptions', v_subs),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 10000);
  return null;
end $$;
revoke execute on function public.notifications_push() from public, anon, authenticated;
create trigger notifications_push after insert on notifications
  for each row execute function public.notifications_push();

-- ============================================================
-- Devices the push service says are gone (uninstalled, notices turned off in the phone's
-- settings) are reported back in the route's reply; the reminder timer removes them.
-- ============================================================
create function public.remove_gone_push_subscriptions() returns integer
language plpgsql set search_path = '' as $$
declare
  v_removed integer := 0;
  r record;
begin
  for r in
    select content from net._http_response
    where status_code = 200 and created > now() - interval '30 minutes' and content like '{"gone":[%'
  loop
    begin
      with gone as (
        delete from public.push_subscriptions
        where endpoint in (select jsonb_array_elements_text(r.content::jsonb -> 'gone'))
        returning 1)
      select v_removed + count(*) into v_removed from gone;
    exception when others then
      null; -- not one of ours, or not JSON
    end;
  end loop;
  return v_removed;
end $$;
revoke execute on function public.remove_gone_push_subscriptions() from public, anon, authenticated;

select cron.schedule('remove-gone-push-subscriptions', '*/15 * * * *', 'select public.remove_gone_push_subscriptions()');
