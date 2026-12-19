-- 0015: crew people without a login. They have a name and a way to reach them, and can be on
-- crews and lead them. They aren't users, so nothing here affects who can see what.

create table crew_workers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 100),
  phone text check (length(phone) between 1 and 30),
  email text check (length(email) between 1 and 254),
  created_at timestamptz not null default now(),
  unique (id, company_id),
  constraint crew_workers_reachable check (phone is not null or email is not null)
);
create index on crew_workers (company_id);

create table crew_worker_members (
  crew_id uuid not null,
  worker_id uuid not null,
  company_id uuid not null references companies(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (crew_id, worker_id),
  foreign key (crew_id, company_id) references crews (id, company_id) on delete cascade,
  foreign key (worker_id, company_id) references crew_workers (id, company_id) on delete cascade
);
create index on crew_worker_members (worker_id);
create index on crew_worker_members (company_id);

-- The leader is a teammate (leader_user_id) or a worker, never both, and always on the crew.
alter table crews add column leader_worker_id uuid;
alter table crews add constraint crews_leader_worker_fkey
  foreign key (id, leader_worker_id) references crew_worker_members (crew_id, worker_id)
  on delete set null (leader_worker_id);
alter table crews add constraint crews_one_leader check (leader_user_id is null or leader_worker_id is null);

alter table crew_workers enable row level security;
alter table crew_worker_members enable row level security;

-- Like crews: the whole team sees them, crew managers change them.
create policy crew_workers_select on crew_workers for select to authenticated
  using (company_id in (select public.my_company_ids()));
create policy crew_workers_insert on crew_workers for insert to authenticated
  with check (public.can_manage_crews(company_id));
create policy crew_workers_update on crew_workers for update to authenticated
  using (public.can_manage_crews(company_id)) with check (public.can_manage_crews(company_id));
create policy crew_workers_delete on crew_workers for delete to authenticated
  using (public.can_manage_crews(company_id));

create policy crew_worker_members_select on crew_worker_members for select to authenticated
  using (company_id in (select public.my_company_ids()));
create policy crew_worker_members_insert on crew_worker_members for insert to authenticated
  with check (public.can_manage_crews(company_id));
create policy crew_worker_members_delete on crew_worker_members for delete to authenticated
  using (public.can_manage_crews(company_id));

-- Explicit grants (see 0007).
revoke all on crew_workers, crew_worker_members from anon, authenticated;
grant select, insert, update, delete on crew_workers, crew_worker_members to authenticated;
grant all on crew_workers, crew_worker_members to service_role;
