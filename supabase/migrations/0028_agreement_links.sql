-- 0028: signing links. Besides the in-app notice, someone who manages sales can send a rep a link by
-- text (opens their phone's texting app) or email (a message they copy into their own email). The link
-- alone opens the agreement for signing, no sign-in, so the same setup works for customers later.
--   * The link holds a long random code; only its SHA-256 hash is stored here.
--   * A link works for the company's link_days setting (1-7). A newer link replaces older ones.
--   * The agreement is the same one the app shows: whichever way the rep signs first wins.
--   * In-app signing isn't limited by link_days.
--
-- Error codes the app maps to messages (besides 0027's):
--   AL404 unknown link   AL409 already signed   AL410 link expired   AL411 replaced by a newer link
--   AL412 the agreement was cancelled or declined

-- How the rep signed, for the signing record. Null on older agreements and attached copies.
alter table agreements add column rep_method text check (rep_method in ('app', 'text', 'email'));

create table agreement_links (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  agreement_id uuid not null references agreements(id) on delete cascade,
  method text not null check (method in ('text', 'email')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  -- A storage link to the template PDF, made by the sender (who can read it) and good for as long as
  -- this link. The signing page reads the PDF through it, since the rep isn't signed in.
  template_url text not null check (length(template_url) <= 4000),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index on agreement_links (agreement_id);
create index on agreement_links (company_id);

-- People who manage sales can see their company's links (only the code's hash is stored). Nobody
-- writes them directly; the functions below do.
alter table agreement_links enable row level security;
create policy agreement_links_select on agreement_links for select to authenticated
  using (public.has_permission(company_id, 'manage_sales'));
revoke all on agreement_links from anon, authenticated;
grant select, insert, update, delete on agreement_links to authenticated;
grant all on agreement_links to service_role;

-- ============================================================
-- The rep's signature and decline, shared by the app and links (not callable directly).
-- ============================================================
create function public.agreement_rep_signed(p_agreement_id uuid, p_signature text, p_name text,
  p_ip text, p_device text, p_method text)
returns void language plpgsql set search_path = '' as $$
declare
  v_a public.agreements;
begin
  select * into v_a from public.agreements where id = p_agreement_id;
  if coalesce(trim(p_name), '') = '' or p_signature is null then
    raise exception 'Sign and type your name' using errcode = 'AG422';
  end if;
  update public.agreements set status = 'waiting_owner', rep_signature = p_signature, rep_signed_name = trim(p_name),
    rep_signed_at = now(), rep_ip = left(p_ip, 100), rep_device = left(p_device, 500), rep_method = p_method
  where id = v_a.id;
  delete from public.notifications where agreement_id = v_a.id and kind = 'sign_agreement';
  perform public.agreement_notify(v_a.id, 'countersign',
    array(select user_id from public.memberships where company_id = v_a.company_id and role = 'owner'),
    coalesce(v_a.rep_name, v_a.rep_email, 'Sales rep'), 'A sales rep signed their ' || v_a.title || '. Add your signature.');
end $$;

create function public.agreement_rep_declined(p_agreement_id uuid, p_reason text) returns void
language plpgsql set search_path = '' as $$
declare
  v_a public.agreements;
begin
  select * into v_a from public.agreements where id = p_agreement_id;
  update public.agreements set status = 'declined', declined_at = now(), decline_reason = nullif(left(trim(p_reason), 500), '')
  where id = v_a.id;
  delete from public.notifications where agreement_id = v_a.id and kind = 'sign_agreement';
  perform public.agreement_notify(v_a.id, 'agreement_declined',
    array(select m.user_id from public.memberships m where m.company_id = v_a.company_id and (
      m.role = 'owner' or exists (select 1 from public.role_permissions p where p.company_id = m.company_id
        and p.role = m.role and p.permission = 'manage_sales' and p.allowed))),
    coalesce(v_a.rep_name, v_a.rep_email, 'Sales rep'), 'A sales rep declined their ' || v_a.title || '.');
end $$;

revoke execute on function public.agreement_rep_signed(uuid, text, text, text, text, text),
  public.agreement_rep_declined(uuid, text) from public, anon, authenticated;

-- The in-app versions now use the shared steps (same checks and errors as 0027).
create or replace function public.sign_agreement_as_rep(p_agreement_id uuid, p_signature text, p_name text,
  p_ip text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_a public.agreements;
begin
  select * into v_a from public.agreements where id = p_agreement_id and user_id = (select auth.uid()) for update;
  if not found or v_a.company_id not in (select public.my_company_ids()) then
    raise exception 'Agreement not found' using errcode = 'AG404';
  end if;
  if v_a.status <> 'waiting_rep' then
    raise exception 'This agreement is not waiting for you' using errcode = 'AG409';
  end if;
  perform public.agreement_rep_signed(v_a.id, p_signature, p_name, p_ip, p_device, 'app');
end $$;

create or replace function public.decline_agreement(p_agreement_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.agreements;
begin
  select * into v_a from public.agreements where id = p_agreement_id and user_id = (select auth.uid()) for update;
  if not found or v_a.company_id not in (select public.my_company_ids()) then
    raise exception 'Agreement not found' using errcode = 'AG404';
  end if;
  if v_a.status <> 'waiting_rep' then
    raise exception 'This agreement is not waiting for you' using errcode = 'AG409';
  end if;
  perform public.agreement_rep_declined(v_a.id, p_reason);
end $$;

-- ============================================================
-- Links
-- ============================================================
-- Makes a link for an agreement waiting on the rep. The app makes the code and sends only its hash,
-- plus a storage link to the template. Older links for the agreement stop working. Returns when it expires.
create function public.create_agreement_link(p_agreement_id uuid, p_method text, p_token_hash text, p_template_url text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  v_a public.agreements;
  v_path text;
  v_expires timestamptz;
begin
  select * into v_a from public.agreements where id = p_agreement_id for update;
  if not found or not public.has_permission(v_a.company_id, 'manage_sales') then
    raise exception 'Agreement not found' using errcode = 'AG404';
  end if;
  if v_a.status <> 'waiting_rep' then
    raise exception 'This agreement is not waiting for the rep' using errcode = 'AG409';
  end if;
  select storage_path into v_path from public.agreement_templates where id = v_a.template_id;
  if p_method not in ('text', 'email') or coalesce(p_token_hash, '') !~ '^[0-9a-f]{64}$'
     or v_path is null or position('/storage/v1/object/sign/agreements/' || v_path || '?' in coalesce(p_template_url, '')) = 0 then
    raise exception 'Bad link' using errcode = 'AG422';
  end if;
  select now() + make_interval(days => coalesce(s.link_days, 7)) into v_expires
  from (select 1) one left join public.sales_settings s on s.company_id = v_a.company_id;
  update public.agreement_links set revoked_at = now() where agreement_id = v_a.id and revoked_at is null;
  insert into public.agreement_links (company_id, agreement_id, method, token_hash, template_url, expires_at, created_by)
  values (v_a.company_id, v_a.id, p_method, p_token_hash, p_template_url, v_expires, (select auth.uid()));
  return v_expires;
end $$;

-- The link and its agreement, a row for any known link. state:
--   sign       ready to sign (the template and boxes come with it)
--   signed     the rep already signed (the owner may still be signing)
--   closed     cancelled or declined
--   expired    past its time        replaced   a newer link was sent
create function public.agreement_link_lookup(p_token text) returns public.agreement_links
language sql stable set search_path = '' as $$
  select * from public.agreement_links
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
$$;
revoke execute on function public.agreement_link_lookup(text) from public, anon, authenticated;

create function public.open_agreement_link(p_token text)
returns table (state text, method text, title text, company_name text, rep_name text, tier_name text, rate_bp integer,
  effective_date date, time_zone text, expires_at timestamptz, template_url text, pages jsonb, fields jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_l public.agreement_links;
  v_a public.agreements;
  v_state text;
begin
  v_l := public.agreement_link_lookup(p_token);
  if v_l.id is null then
    return;
  end if;
  select * into v_a from public.agreements where id = v_l.agreement_id;
  v_state := case
    when v_a.status in ('waiting_owner', 'signed') then 'signed'
    when v_a.status in ('declined', 'cancelled') then 'closed'
    when v_l.revoked_at is not null then 'replaced'
    when v_l.expires_at <= now() then 'expired'
    else 'sign' end;
  return query
    select v_state, v_l.method, v_a.title, c.name, v_a.rep_name, v_a.tier_name, v_a.rate_bp, v_a.effective_date,
      coalesce(c.time_zone, 'UTC'), v_l.expires_at,
      case when v_state = 'sign' then v_l.template_url end,
      case when v_state = 'sign' then t.pages end,
      case when v_state = 'sign' then t.fields end
    from public.companies c left join public.agreement_templates t on t.id = v_a.template_id
    where c.id = v_a.company_id;
end $$;

-- Checks a link before signing or declining with it; returns the agreement, locked.
create function public.agreement_link_ready(p_token text) returns public.agreements
language plpgsql set search_path = '' as $$
declare
  v_l public.agreement_links;
  v_a public.agreements;
begin
  v_l := public.agreement_link_lookup(p_token);
  if v_l.id is null then
    raise exception 'Unknown link' using errcode = 'AL404';
  end if;
  select * into v_a from public.agreements where id = v_l.agreement_id for update;
  if v_a.status in ('waiting_owner', 'signed') then
    raise exception 'This agreement has already been signed' using errcode = 'AL409';
  elsif v_a.status <> 'waiting_rep' then
    raise exception 'This agreement was cancelled or declined' using errcode = 'AL412';
  elsif v_l.revoked_at is not null then
    raise exception 'A newer link was sent' using errcode = 'AL411';
  elsif v_l.expires_at <= now() then
    raise exception 'This link has expired' using errcode = 'AL410';
  end if;
  return v_a;
end $$;
revoke execute on function public.agreement_link_ready(text) from public, anon, authenticated;

create function public.sign_agreement_by_link(p_token text, p_signature text, p_name text,
  p_ip text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_a public.agreements;
begin
  v_a := public.agreement_link_ready(p_token);
  perform public.agreement_rep_signed(v_a.id, p_signature, p_name, p_ip, p_device,
    (public.agreement_link_lookup(p_token)).method);
end $$;

create function public.decline_agreement_by_link(p_token text, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.agreements;
begin
  v_a := public.agreement_link_ready(p_token);
  perform public.agreement_rep_declined(v_a.id, p_reason);
end $$;

revoke execute on function public.create_agreement_link(uuid, text, text, text) from public, anon;
grant execute on function public.create_agreement_link(uuid, text, text, text) to authenticated, service_role;
-- Anyone with the link: the rep needn't be signed in.
revoke execute on function public.open_agreement_link(text), public.sign_agreement_by_link(text, text, text, text, text),
  public.decline_agreement_by_link(text, text) from public;
grant execute on function public.open_agreement_link(text), public.sign_agreement_by_link(text, text, text, text, text),
  public.decline_agreement_by_link(text, text) to anon, authenticated, service_role;
