-- Demo data for LOCAL development: two roofing companies with realistic jobs.
-- Runs automatically on `supabase db reset`. To (re)load it without wiping your own
-- account, run:  pnpm db:seed
-- Re-running is safe: it deletes and rebuilds only the two demo companies and their users.
--
-- Demo logins (password for all: password123)
--   Summit Roofing (Denver)        owner@summit.example  sales@summit.example
--                                  office@summit.example crew@summit.example  crew2@summit.example
--   Gulf Coast Exteriors (Houston) owner@gulfcoast.example sales@gulfcoast.example
--                                  office@gulfcoast.example crew@gulfcoast.example
-- Never run this against production.

-- ---------- Clean out a previous run ----------
delete from public.companies where id in ('00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b');
delete from auth.users where email like '%@summit.example' or email like '%@gulfcoast.example';

-- ---------- Helpers (session-only) ----------
create temp table seed_keys (key text primary key, id uuid not null);

create function pg_temp.seed_user(p_key text, p_id uuid, p_email text, p_name text) returns void language plpgsql as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('password123', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_name),
    now() - interval '120 days', now(),
    '', '', '', '', '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), p_id, p_id::text, 'email',
    jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true), now(), now(), now());
  insert into seed_keys values (p_key, p_id);
end $$;

create function pg_temp.k(p_key text) returns uuid language sql stable as $$
  select id from seed_keys where key = p_key
$$;

create function pg_temp.seed_member(p_company text, p_user text, p_role public.user_role, p_name text, p_phone text) returns void language sql as $$
  insert into public.memberships (company_id, user_id, role, full_name, phone, created_at)
  values (pg_temp.k(p_company), pg_temp.k(p_user), p_role, p_name, p_phone, now() - interval '120 days');
$$;

-- Contact with one or more addresses. p_props: [{"key","street","city","state","zip"}]
create function pg_temp.seed_contact(p_company text, p_key text, p_spec jsonb, p_props jsonb, p_days_ago int) returns void language plpgsql as $$
declare v_id uuid := gen_random_uuid(); p jsonb;
begin
  insert into public.contacts (id, company_id, kind, first_name, last_name, business_name, email, phone, source, notes, created_at, updated_at)
  values (v_id, pg_temp.k(p_company), coalesce(p_spec->>'kind', 'person'), p_spec->>'first', p_spec->>'last',
    p_spec->>'business', p_spec->>'email', p_spec->>'phone', p_spec->>'source', p_spec->>'notes',
    now() - make_interval(days => p_days_ago), now() - make_interval(days => p_days_ago));
  insert into seed_keys values (p_key, v_id);
  for p in select * from jsonb_array_elements(p_props) loop
    insert into seed_keys values (p->>'key', gen_random_uuid());
    insert into public.properties (id, company_id, contact_id, street, city, state, zip, created_at, updated_at)
    values (pg_temp.k(p->>'key'), pg_temp.k(p_company), v_id, p->>'street', p->>'city', p->>'state', p->>'zip',
      now() - make_interval(days => p_days_ago), now() - make_interval(days => p_days_ago));
  end loop;
end $$;

-- A job with a believable history. Spec keys:
--   company, contact, property, title, type, value (dollars), rep, office, days_ago, stage,
--   path (stage keys, default lead→…→stage), lost, ins {carrier, claim, adjuster, adjuster_phone,
--   deductible, loss_days_ago}, crew [user keys], notes [[user key, text, days_ago]]
create function pg_temp.seed_job(s jsonb) returns void language plpgsql as $$
declare
  v_company uuid := pg_temp.k(s->>'company');
  v_job uuid := gen_random_uuid();
  v_created timestamptz := now() - make_interval(days => (s->>'days_ago')::int);
  v_order text[] := array['lead','signed','scheduled','complete','invoiced','paid'];
  v_path text[];
  v_step interval;
  v_prev uuid;
  v_next uuid;
  v_at timestamptz;
  v_who uuid;
  v_last timestamptz;
  v_crew uuid := pg_temp.k(s->'crew'->>0);
  i int;
  n jsonb;
begin
  if s ? 'path' then
    v_path := array(select jsonb_array_elements_text(s->'path'));
  else
    v_path := v_order[1:array_position(v_order, s->>'stage')];
  end if;
  v_step := (now() - interval '2 hours' - v_created) / greatest(array_length(v_path, 1), 1);
  v_last := v_created;

  insert into public.jobs (
    id, company_id, contact_id, property_id, title, job_type, stage_id, lost_reason, is_insurance,
    insurance_carrier, claim_number, adjuster_name, adjuster_phone, deductible_cents, date_of_loss,
    owner_user_id, created_by, created_at, updated_at
  ) values (
    v_job, v_company, pg_temp.k(s->>'contact'), pg_temp.k(s->>'property'), s->>'title', s->>'type',
    (select id from public.job_stages where company_id = v_company and system_key = s->>'stage'),
    s->>'lost', s ? 'ins',
    s->'ins'->>'carrier', s->'ins'->>'claim', s->'ins'->>'adjuster', s->'ins'->>'adjuster_phone',
    ((s->'ins'->>'deductible')::int * 100),
    (current_date - (s->'ins'->>'loss_days_ago')::int),
    pg_temp.k(s->>'rep'), pg_temp.k(s->>'rep'), v_created, v_created
  );
  -- The estimated value lives in job_values (migration 0029).
  if s->>'value' is not null then
    insert into public.job_values (job_id, company_id, estimated_value_cents) values (v_job, v_company, (s->>'value')::int * 100);
  end if;

  for i in 2 .. coalesce(array_length(v_path, 1), 1) loop
    v_prev := (select id from public.job_stages where company_id = v_company and system_key = v_path[i - 1]);
    v_next := (select id from public.job_stages where company_id = v_company and system_key = v_path[i]);
    v_at := v_created + v_step * (i - 1);
    v_who := case
      when v_path[i] in ('signed', 'lost') then pg_temp.k(s->>'rep')
      when v_path[i] = 'complete' and v_crew is not null then v_crew
      else pg_temp.k(s->>'office')
    end;
    if v_path[i] = 'complete' and v_crew is not null then
      insert into public.job_activity (company_id, job_id, user_id, kind, body, data, created_at)
      values (v_company, v_job, v_crew, 'note', 'Crew on site, tear-off started.', '{"event":"crew_started"}', v_at - interval '1 day');
    end if;
    insert into public.job_activity (company_id, job_id, user_id, kind, body, data, created_at)
    values (v_company, v_job, v_who, 'stage_change', v_path[i],
      jsonb_build_object('from_stage_id', v_prev, 'to_stage_id', v_next), v_at);
    v_last := v_at;
  end loop;
  -- Stage names in the timeline come from the stage row, as the app's trigger writes them.
  update public.job_activity a set body = st.name
  from public.job_stages st
  where a.job_id = v_job and a.kind = 'stage_change' and st.id = (a.data->>'to_stage_id')::uuid;

  for n in select * from jsonb_array_elements(coalesce(s->'notes', '[]')) loop
    v_at := now() - make_interval(days => (n->>2)::int, hours => 3);
    insert into public.job_activity (company_id, job_id, user_id, kind, body, created_at)
    values (v_company, v_job, pg_temp.k(n->>0), 'note', n->>1, greatest(v_at, v_created + interval '1 hour'));
    v_last := greatest(v_last, v_at);
  end loop;

  insert into public.job_assignments (job_id, user_id, company_id)
  select v_job, pg_temp.k(c), v_company from jsonb_array_elements_text(coalesce(s->'crew', '[]')) c;

  update public.jobs set updated_at = v_last where id = v_job;
end $$;

-- =====================================================================
-- Company A: Summit Roofing — Denver metro, hail country, mostly insurance work
-- =====================================================================
insert into seed_keys values ('A', '00000000-0000-4000-a000-00000000000a');
insert into public.companies (id, name, phone, email, created_at)
values (pg_temp.k('A'), 'Summit Roofing', '3035550100', 'office@summit.example', now() - interval '120 days');

select pg_temp.seed_user('a_owner',  'a0000000-0000-4000-a000-000000000001', 'owner@summit.example',  'Dana Whitfield');
select pg_temp.seed_user('a_sales',  'a0000000-0000-4000-a000-000000000002', 'sales@summit.example',  'Marcus Lee');
select pg_temp.seed_user('a_office', 'a0000000-0000-4000-a000-000000000003', 'office@summit.example', 'Priya Shah');
select pg_temp.seed_user('a_crew',   'a0000000-0000-4000-a000-000000000004', 'crew@summit.example',   'Tomas Rivera');
select pg_temp.seed_user('a_crew2',  'a0000000-0000-4000-a000-000000000005', 'crew2@summit.example',  'Jake Miller');
select pg_temp.seed_member('A', 'a_owner',  'owner',  'Dana Whitfield', '3035550101');
select pg_temp.seed_member('A', 'a_sales',  'sales',  'Marcus Lee',     '3035550102');
select pg_temp.seed_member('A', 'a_office', 'office', 'Priya Shah',     '3035550103');
select pg_temp.seed_member('A', 'a_crew',   'crew',   'Tomas Rivera',   '3035550104');
select pg_temp.seed_member('A', 'a_crew2',  'crew',   'Jake Miller',    '3035550105');

select pg_temp.seed_contact('A', 'a_kowalski', '{"first":"Linda","last":"Kowalski","email":"linda.kowalski@example.com","phone":"3035550142","source":"Storm","notes":"Prefers texts. Two dogs in the backyard — call before going through the gate."}',
  '[{"key":"a_kowalski_p","street":"4821 S Yampa St","city":"Aurora","state":"CO","zip":"80015"}]', 34);
select pg_temp.seed_contact('A', 'a_okafor', '{"first":"Greg","last":"Okafor","email":"gokafor@example.com","phone":"7205550117","source":"Door knock"}',
  '[{"key":"a_okafor_p","street":"7712 W Ottawa Ave","city":"Littleton","state":"CO","zip":"80128"}]', 21);
select pg_temp.seed_contact('A', 'a_tran', '{"first":"Brian","last":"Tran","email":"brian.tran@example.com","phone":"3035550163","source":"Website"}',
  '[{"key":"a_tran_p","street":"1290 Garrison St","city":"Lakewood","state":"CO","zip":"80215"}]', 3);
select pg_temp.seed_contact('A', 'a_hillside', '{"kind":"business","business":"Hillside Commons HOA","first":"Carol","last":"Benton","email":"board@hillsidecommons.example","phone":"3035550188","source":"Referral","notes":"Carol Benton is the board contact. Invoices go to the management company."}',
  '[{"key":"a_hillside_a","street":"6400 W 64th Ave, Bldg A","city":"Arvada","state":"CO","zip":"80003"},{"key":"a_hillside_c","street":"6400 W 64th Ave, Bldg C","city":"Arvada","state":"CO","zip":"80003"}]', 75);
select pg_temp.seed_contact('A', 'a_nguyen', '{"first":"Rachel","last":"Nguyen","email":"rnguyen@example.com","phone":"7205550129","source":"Referral"}',
  '[{"key":"a_nguyen_p","street":"9183 E Mineral Cir","city":"Centennial","state":"CO","zip":"80112"}]', 48);
select pg_temp.seed_contact('A', 'a_hollister', '{"first":"Dave","last":"Hollister","email":"dhollister@example.com","phone":"3035550171","source":"Yard sign"}',
  '[{"key":"a_hollister_p","street":"11520 Pine Canyon Dr","city":"Parker","state":"CO","zip":"80138"}]', 40);
select pg_temp.seed_contact('A', 'a_ramirez', '{"first":"Sofia","last":"Ramirez","email":"sofia.ramirez@example.com","phone":"7205550194","source":"Storm"}',
  '[{"key":"a_ramirez_p","street":"3367 Cottonwood Pl","city":"Highlands Ranch","state":"CO","zip":"80126"}]', 95);
select pg_temp.seed_contact('A', 'a_obrien', '{"first":"Kevin","last":"O''Brien","email":"kobrien@example.com","phone":"3035550126","source":"Repeat customer","notes":"We replaced his roof in 2023."}',
  '[{"key":"a_obrien_p","street":"5540 Newland St","city":"Arvada","state":"CO","zip":"80002"}]', 12);
select pg_temp.seed_contact('A', 'a_pierce', '{"first":"Amanda","last":"Pierce","email":"apierce@example.com","phone":"3035550159","source":"Website"}',
  '[{"key":"a_pierce_p","street":"2045 S Clayton St","city":"Denver","state":"CO","zip":"80210"}]', 9);
select pg_temp.seed_contact('A', 'a_milehigh', '{"kind":"business","business":"Mile High Property Management","first":"Jordan","last":"Ellis","email":"maintenance@milehighpm.example","phone":"3035550110","source":"Referral","notes":"Manages ~40 rentals. Needs a W-9 and certificate of insurance on file."}',
  '[{"key":"a_milehigh_ivy","street":"880 Ivy St","city":"Denver","state":"CO","zip":"80220"},{"key":"a_milehigh_ten","street":"4415 Tennyson St","city":"Denver","state":"CO","zip":"80212"}]', 70);

select pg_temp.seed_job('{"company":"A","contact":"a_kowalski","property":"a_kowalski_p","title":"Hail replacement – 4821 S Yampa St","type":"replacement","value":18400,"rep":"a_sales","office":"a_office","days_ago":33,"stage":"scheduled",
  "ins":{"carrier":"State Farm","claim":"SF-06-2291847","adjuster":"Mike Danforth","adjuster_phone":"8005550133","deductible":1500,"loss_days_ago":41},
  "crew":["a_crew","a_crew2"],
  "notes":[["a_sales","Inspected: hail bruising on every slope, 3 cracked vents, gutters dented on the north side.",31],["a_sales","Adjuster meeting went well — full replacement approved. Waiting on the scope of loss PDF.",20],["a_office","Materials ordered: Owens Corning Duration, Driftwood. Delivery the day before install.",6]]}');
select pg_temp.seed_job('{"company":"A","contact":"a_okafor","property":"a_okafor_p","title":"Replacement – 7712 W Ottawa Ave","type":"replacement","value":22750,"rep":"a_sales","office":"a_office","days_ago":20,"stage":"signed",
  "ins":{"carrier":"Allstate","claim":"0687412953","adjuster":"Sarah Kim","adjuster_phone":"8005550178","deductible":2000,"loss_days_ago":41},
  "notes":[["a_sales","Homeowner wants to upgrade to impact-resistant (Class 4) shingles; will pay the difference.",12]]}');
select pg_temp.seed_job('{"company":"A","contact":"a_tran","property":"a_tran_p","title":"Chimney flashing leak – 1290 Garrison St","type":"repair","value":1850,"rep":"a_sales","office":"a_office","days_ago":3,"stage":"lead",
  "notes":[["a_office","Called in: water stain on the living room ceiling after the last storm. Inspection booked Thursday 9am.",2]]}');
select pg_temp.seed_job('{"company":"A","contact":"a_hillside","property":"a_hillside_a","title":"Seamless gutters – Bldg A","type":"gutters","value":6200,"rep":"a_owner","office":"a_office","days_ago":60,"stage":"invoiced",
  "crew":["a_crew2"],
  "notes":[["a_owner","Board approved the bid at their monthly meeting.",52]]}');
select pg_temp.seed_job('{"company":"A","contact":"a_hillside","property":"a_hillside_c","title":"Annual inspection – Bldg C","type":"inspection","value":350,"rep":"a_owner","office":"a_office","days_ago":5,"stage":"lead"}');
select pg_temp.seed_job('{"company":"A","contact":"a_nguyen","property":"a_nguyen_p","title":"Hail replacement – 9183 E Mineral Cir","type":"replacement","value":15900,"rep":"a_sales","office":"a_office","days_ago":47,"stage":"complete",
  "ins":{"carrier":"USAA","claim":"USAA-7730-1182","adjuster":"Tom Becker","adjuster_phone":"8005550152","deductible":1000,"loss_days_ago":55},
  "crew":["a_crew"],
  "notes":[["a_crew","Found two sheets of rotted decking over the garage — replaced. Supplement needed for the extra decking.",4],["a_office","Supplement for decking sent to USAA.",2]]}');
select pg_temp.seed_job('{"company":"A","contact":"a_hollister","property":"a_hollister_p","title":"Replacement – 11520 Pine Canyon Dr","type":"replacement","value":24000,"rep":"a_sales","office":"a_office","days_ago":39,"stage":"lost","path":["lead","lost"],
  "lost":"Went with a cheaper bid ($19k).",
  "notes":[["a_sales","Sent the estimate; he is getting two more bids.",30]]}');
select pg_temp.seed_job('{"company":"A","contact":"a_ramirez","property":"a_ramirez_p","title":"Hail replacement – 3367 Cottonwood Pl","type":"replacement","value":19300,"rep":"a_sales","office":"a_office","days_ago":94,"stage":"paid",
  "ins":{"carrier":"Farmers","claim":"FRM-5512093","adjuster":"Luis Ortiz","adjuster_phone":"8005550166","deductible":1000,"loss_days_ago":101},
  "crew":["a_crew","a_crew2"],
  "notes":[["a_office","Final depreciation check received from Farmers.",10]]}');
select pg_temp.seed_job('{"company":"A","contact":"a_obrien","property":"a_obrien_p","title":"Pipe boot + ridge cap repair","type":"repair","value":950,"rep":"a_sales","office":"a_office","days_ago":11,"stage":"scheduled",
  "crew":["a_crew2"]}');
select pg_temp.seed_job('{"company":"A","contact":"a_pierce","property":"a_pierce_p","title":"Hail claim – 2045 S Clayton St","type":"replacement","value":16800,"rep":"a_sales","office":"a_office","days_ago":8,"stage":"lead",
  "ins":{"carrier":"Liberty Mutual","claim":"LM-221-884-03","adjuster":"Pending","deductible":2500,"loss_days_ago":41},
  "notes":[["a_sales","Damage confirmed on the inspection. Claim filed; adjuster not assigned yet.",6]]}');
select pg_temp.seed_job('{"company":"A","contact":"a_milehigh","property":"a_milehigh_ivy","title":"Rental replacement – 880 Ivy St","type":"replacement","value":13200,"rep":"a_owner","office":"a_office","days_ago":26,"stage":"signed",
  "notes":[["a_owner","Tenant must get 48 hours notice before we start. Jordan will coordinate.",14]]}');
select pg_temp.seed_job('{"company":"A","contact":"a_milehigh","property":"a_milehigh_ten","title":"Skylight leak – 4415 Tennyson St","type":"repair","value":1200,"rep":"a_owner","office":"a_office","days_ago":68,"stage":"paid",
  "crew":["a_crew"]}');

-- =====================================================================
-- Company B: Gulf Coast Exteriors — Houston area, wind and hurricane work
-- =====================================================================
insert into seed_keys values ('B', '00000000-0000-4000-a000-00000000000b');
insert into public.companies (id, name, phone, email, created_at)
values (pg_temp.k('B'), 'Gulf Coast Exteriors', '7135550100', 'office@gulfcoast.example', now() - interval '120 days');

select pg_temp.seed_user('b_owner',  'b0000000-0000-4000-a000-000000000001', 'owner@gulfcoast.example',  'Renee Boudreaux');
select pg_temp.seed_user('b_sales',  'b0000000-0000-4000-a000-000000000002', 'sales@gulfcoast.example',  'Carlos Mendez');
select pg_temp.seed_user('b_office', 'b0000000-0000-4000-a000-000000000003', 'office@gulfcoast.example', 'Tasha Green');
select pg_temp.seed_user('b_crew',   'b0000000-0000-4000-a000-000000000004', 'crew@gulfcoast.example',   'Luis Ortega');
select pg_temp.seed_member('B', 'b_owner',  'owner',  'Renee Boudreaux', '7135550101');
select pg_temp.seed_member('B', 'b_sales',  'sales',  'Carlos Mendez',   '7135550102');
select pg_temp.seed_member('B', 'b_office', 'office', 'Tasha Green',     '7135550103');
select pg_temp.seed_member('B', 'b_crew',   'crew',   'Luis Ortega',     '7135550104');

select pg_temp.seed_contact('B', 'b_thibodeaux', '{"first":"Marcus","last":"Thibodeaux","email":"mthibodeaux@example.com","phone":"2815550147","source":"Storm"}',
  '[{"key":"b_thibodeaux_p","street":"2214 Briar Hollow Ln","city":"Katy","state":"TX","zip":"77450"}]', 30);
select pg_temp.seed_contact('B', 'b_cho', '{"first":"Jennifer","last":"Cho","email":"jcho@example.com","phone":"2815550121","source":"Referral"}',
  '[{"key":"b_cho_p","street":"4610 Sweetwater Blvd","city":"Sugar Land","state":"TX","zip":"77479"}]', 18);
select pg_temp.seed_contact('B', 'b_church', '{"kind":"business","business":"Bayou City Community Church","first":"Pastor James","last":"Whitley","email":"facilities@bayoucitychurch.example","phone":"7135550180","source":"Referral","notes":"Facilities committee meets 2nd Tuesday. Decision needs committee vote."}',
  '[{"key":"b_church_p","street":"7300 Almeda Rd","city":"Houston","state":"TX","zip":"77054"}]', 6);
select pg_temp.seed_contact('B', 'b_fontenot', '{"first":"Robert","last":"Fontenot","email":"rfontenot@example.com","phone":"2815550136","source":"Door knock"}',
  '[{"key":"b_fontenot_p","street":"1902 Shady Oaks Dr","city":"Pearland","state":"TX","zip":"77581"}]', 52);
select pg_temp.seed_contact('B', 'b_ruiz', '{"first":"Angela","last":"Ruiz","email":"angela.ruiz@example.com","phone":"8325550112","source":"Website"}',
  '[{"key":"b_ruiz_p","street":"15 Lakeridge Way","city":"The Woodlands","state":"TX","zip":"77381"}]', 64);
select pg_temp.seed_contact('B', 'b_jackson', '{"first":"Tyrone","last":"Jackson","email":"tjackson@example.com","phone":"7135550158","source":"Storm"}',
  '[{"key":"b_jackson_p","street":"3318 Strawberry Rd","city":"Pasadena","state":"TX","zip":"77504"}]', 44);
select pg_temp.seed_contact('B', 'b_weiss', '{"first":"Hannah","last":"Weiss","email":"hweiss@example.com","phone":"2815550190","source":"Website"}',
  '[{"key":"b_weiss_p","street":"2707 Marina Bay Dr","city":"League City","state":"TX","zip":"77573"}]', 2);
select pg_temp.seed_contact('B', 'b_delgado', '{"first":"Oscar","last":"Delgado","email":"odelgado@example.com","phone":"7135550124","source":"Yard sign"}',
  '[{"key":"b_delgado_p","street":"9120 Bellaire Blvd","city":"Houston","state":"TX","zip":"77036"}]', 38);
select pg_temp.seed_contact('B', 'b_larson', '{"first":"Kim","last":"Larson","email":"klarson@example.com","phone":"7135550169","source":"Referral","notes":"Buying this house — needs an inspection report for the lender by the 20th."}',
  '[{"key":"b_larson_p","street":"6025 Sugar Hill Dr","city":"Houston","state":"TX","zip":"77057"}]', 4);
select pg_temp.seed_contact('B', 'b_pelican', '{"kind":"business","business":"Pelican Bay Apartments","first":"Mia","last":"Robichaux","email":"manager@pelicanbay.example","phone":"4095550131","source":"Repeat customer"}',
  '[{"key":"b_pelican_1","street":"1100 Bayport Blvd, Bldg 1","city":"Seabrook","state":"TX","zip":"77586"},{"key":"b_pelican_4","street":"1100 Bayport Blvd, Bldg 4","city":"Seabrook","state":"TX","zip":"77586"}]', 90);

select pg_temp.seed_job('{"company":"B","contact":"b_thibodeaux","property":"b_thibodeaux_p","title":"Wind damage replacement – 2214 Briar Hollow Ln","type":"replacement","value":21500,"rep":"b_sales","office":"b_office","days_ago":29,"stage":"scheduled",
  "ins":{"carrier":"Allstate","claim":"0702291184","adjuster":"Denise Tran","adjuster_phone":"8005550141","deductible":2150,"loss_days_ago":36},
  "crew":["b_crew"],
  "notes":[["b_sales","Lost about 30 shingles on the back slope; tarped the same day.",28],["b_office","Install set for Monday — HOA approved the color (Weathered Wood).",3]]}');
select pg_temp.seed_job('{"company":"B","contact":"b_cho","property":"b_cho_p","title":"Replacement – 4610 Sweetwater Blvd","type":"replacement","value":17250,"rep":"b_sales","office":"b_office","days_ago":17,"stage":"signed",
  "ins":{"carrier":"State Farm","claim":"SF-43-7781205","adjuster":"Kyle Morrison","adjuster_phone":"8005550127","deductible":1725,"loss_days_ago":36}}');
select pg_temp.seed_job('{"company":"B","contact":"b_church","property":"b_church_p","title":"Sanctuary re-roof – 7300 Almeda Rd","type":"replacement","value":48000,"rep":"b_owner","office":"b_office","days_ago":6,"stage":"lead",
  "notes":[["b_owner","Low-slope TPO over the fellowship hall, architectural shingles on the sanctuary. Bid due next Friday.",4]]}');
select pg_temp.seed_job('{"company":"B","contact":"b_fontenot","property":"b_fontenot_p","title":"Hurricane replacement – 1902 Shady Oaks Dr","type":"replacement","value":19800,"rep":"b_sales","office":"b_office","days_ago":51,"stage":"complete",
  "ins":{"carrier":"USAA","claim":"USAA-9921-4410","adjuster":"Grace Patel","adjuster_phone":"8005550193","deductible":1980,"loss_days_ago":60},
  "crew":["b_crew"]}');
select pg_temp.seed_job('{"company":"B","contact":"b_ruiz","property":"b_ruiz_p","title":"Gutters + guards – 15 Lakeridge Way","type":"gutters","value":3400,"rep":"b_sales","office":"b_office","days_ago":63,"stage":"paid",
  "crew":["b_crew"]}');
select pg_temp.seed_job('{"company":"B","contact":"b_jackson","property":"b_jackson_p","title":"Wind claim – 3318 Strawberry Rd","type":"replacement","value":16000,"rep":"b_sales","office":"b_office","days_ago":43,"stage":"lost","path":["lead","signed","lost"],
  "ins":{"carrier":"TWIA","claim":"TW-2026-118402","adjuster":"Ron Halstead","adjuster_phone":"8005550115","deductible":3200,"loss_days_ago":50},
  "lost":"Claim denied by carrier; homeowner can''t pay out of pocket."}');
select pg_temp.seed_job('{"company":"B","contact":"b_weiss","property":"b_weiss_p","title":"Leak repair – 2707 Marina Bay Dr","type":"repair","value":1200,"rep":"b_sales","office":"b_office","days_ago":2,"stage":"lead"}');
select pg_temp.seed_job('{"company":"B","contact":"b_delgado","property":"b_delgado_p","title":"Replacement – 9120 Bellaire Blvd","type":"replacement","value":14600,"rep":"b_sales","office":"b_office","days_ago":37,"stage":"invoiced",
  "crew":["b_crew"],
  "notes":[["b_office","Final invoice sent; customer paying by check on Friday.",1]]}');
select pg_temp.seed_job('{"company":"B","contact":"b_larson","property":"b_larson_p","title":"Pre-purchase inspection – 6025 Sugar Hill Dr","type":"inspection","value":250,"rep":"b_office","office":"b_office","days_ago":4,"stage":"lead"}');
select pg_temp.seed_job('{"company":"B","contact":"b_pelican","property":"b_pelican_1","title":"Hurricane replacement – Bldg 1","type":"replacement","value":62000,"rep":"b_owner","office":"b_office","days_ago":40,"stage":"signed",
  "ins":{"carrier":"Liberty Mutual","claim":"LM-COM-55120","adjuster":"Andre Fields","adjuster_phone":"8005550199","deductible":10000,"loss_days_ago":60},
  "notes":[["b_owner","Commercial policy — 2% wind deductible. Need the building permit before scheduling.",15]]}');
select pg_temp.seed_job('{"company":"B","contact":"b_pelican","property":"b_pelican_4","title":"Flashing repair – Bldg 4","type":"repair","value":2800,"rep":"b_owner","office":"b_office","days_ago":9,"stage":"scheduled",
  "crew":["b_crew"]}');

-- Quick summary when run by hand
select c.name as company, count(distinct m.id) as users, count(distinct ct.id) as contacts, count(distinct j.id) as jobs
from public.companies c
left join public.memberships m on m.company_id = c.id
left join public.contacts ct on ct.company_id = c.id
left join public.jobs j on j.company_id = c.id
where c.id in (pg_temp.k('A'), pg_temp.k('B'))
group by c.name order by c.name;
