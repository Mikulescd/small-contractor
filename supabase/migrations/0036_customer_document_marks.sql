-- Customer documents: each owner signs every one of their signature and initials boxes separately.
-- Each box keeps its own picture and the time it was placed (the signer's phone clock, kept within
-- the last day). The rep and the company still sign once for all their boxes.

create table customer_document_marks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  document_id uuid not null,
  signer text not null check (signer in ('owner1', 'owner2')),
  field_id text not null check (length(field_id) between 1 and 100),
  kind text not null check (kind in ('signature', 'initials')),
  image text not null check (image like 'data:image/png;base64,%'
    and length(image) <= case kind when 'initials' then 150000 else 300000 end),
  placed_at timestamptz not null,
  unique (document_id, field_id),
  foreign key (document_id, company_id) references customer_documents (id, company_id) on delete cascade
);
create index on customer_document_marks (company_id);

alter table customer_document_marks enable row level security;
create policy customer_document_marks_select on customer_document_marks for select to authenticated
  using (public.can_see_customer_document(document_id));
revoke all on customer_document_marks from anon, authenticated;
grant select, insert, update, delete on customer_document_marks to authenticated;
grant all on customer_document_marks to service_role;

-- Records an owner's boxes (not callable directly). There must be exactly one for each of the
-- signer's signature and initials boxes on the document.
create function public.customer_document_record_marks(p_d public.customer_documents, p_signer text, p_marks jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  v_expected text[];
  v_given text[];
begin
  if p_marks is null or jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks) > 200 then
    raise exception 'Sign every box' using errcode = 'CD422';
  end if;
  select coalesce(array_agg(f->>'id' order by f->>'id'), '{}') into v_expected
  from jsonb_array_elements(p_d.fields) f
  where f->>'key' in (p_signer || '_signature', p_signer || '_initials');
  select coalesce(array_agg(m->>'field' order by m->>'field'), '{}') into v_given
  from jsonb_array_elements(p_marks) m;
  if v_given is distinct from v_expected then
    raise exception 'Sign every box' using errcode = 'CD422';
  end if;
  if exists (select 1 from jsonb_array_elements(p_marks) m
             where coalesce(m->>'image', '') not like 'data:image/png;base64,%') then
    raise exception 'Each box needs a signature picture' using errcode = 'CD422';
  end if;
  insert into public.customer_document_marks (company_id, document_id, signer, field_id, kind, image, placed_at)
  select p_d.company_id, p_d.id, p_signer, m->>'field',
    case when f->>'key' = p_signer || '_initials' then 'initials' else 'signature' end,
    m->>'image',
    least(now(), greatest(now() - interval '1 day', coalesce((m->>'placedAt')::timestamptz, now())))
  from jsonb_array_elements(p_marks) m
  join jsonb_array_elements(p_d.fields) f on f->>'id' = m->>'field';
end $$;
revoke execute on function public.customer_document_record_marks(public.customer_documents, text, jsonb)
  from public, anon, authenticated;

-- The owner signing functions now take the boxes too.
drop function public.sign_customer_document_in_person(uuid, text, text, text, text, text, text);
drop function public.sign_customer_document_by_link(text, text, text, text, text, text);

-- An owner signs on a staff member's phone.
create function public.sign_customer_document_in_person(p_document_id uuid, p_signer text, p_name text,
  p_signature text, p_initials text, p_marks jsonb, p_ip text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_d public.customer_documents;
begin
  select * into v_d from public.customer_documents where id = p_document_id for update;
  if not found or not public.can_see_customer_document(v_d.id) or p_signer not in ('owner1', 'owner2') then
    raise exception 'Document not found' using errcode = 'CD404';
  end if;
  perform public.customer_document_record(v_d, p_signer, null, p_name, null, p_signature, p_initials, 'in_person',
    p_ip, p_device);
  perform public.customer_document_record_marks(v_d, p_signer, p_marks);
end $$;

-- An owner signs with their link.
create function public.sign_customer_document_by_link(p_token text, p_name text, p_signature text, p_initials text,
  p_marks jsonb, p_ip text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_l public.customer_document_links;
  v_d public.customer_documents;
begin
  v_l := public.customer_link_lookup(p_token);
  if v_l.id is null or v_l.purpose <> 'sign' then
    raise exception 'Unknown link' using errcode = 'CL404';
  end if;
  select * into v_d from public.customer_documents where id = v_l.document_id for update;
  if exists (select 1 from public.customer_document_signatures where document_id = v_d.id and signer = v_l.signer) then
    raise exception 'Already signed' using errcode = 'CL409';
  elsif v_d.status <> 'signing' then
    raise exception 'This document was cancelled' using errcode = 'CL412';
  elsif v_l.revoked_at is not null then
    raise exception 'A newer link was sent' using errcode = 'CL411';
  elsif v_l.expires_at <= now() then
    raise exception 'This link has expired' using errcode = 'CL410';
  end if;
  perform public.customer_document_record(v_d, v_l.signer, null, p_name, null, p_signature, p_initials, v_l.method,
    p_ip, p_device);
  perform public.customer_document_record_marks(v_d, v_l.signer, p_marks);
end $$;

revoke execute on function public.sign_customer_document_in_person(uuid, text, text, text, text, jsonb, text, text)
  from public, anon;
grant execute on function public.sign_customer_document_in_person(uuid, text, text, text, text, jsonb, text, text)
  to authenticated, service_role;
-- Anyone with the link: customers aren't signed in.
revoke execute on function public.sign_customer_document_by_link(text, text, text, text, jsonb, text, text) from public;
grant execute on function public.sign_customer_document_by_link(text, text, text, text, jsonb, text, text)
  to anon, authenticated, service_role;
