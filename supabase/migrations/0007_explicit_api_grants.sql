-- Explicit privileges for the API roles.
--
-- Earlier migrations relied on Supabase's default privileges, which grant every new public
-- table (and function) to anon/authenticated/service_role. The local stack still does that;
-- newer hosted projects do not. On production every query from the app was refused
-- ("permission denied"), and the RLS helper functions couldn't be executed.
--
-- This makes the grants explicit, and the same on every environment:
--   authenticated: select/insert/update/delete on every table — RLS decides which rows.
--                  No TRUNCATE (RLS doesn't apply to it), REFERENCES or TRIGGER.
--   anon:          nothing on public tables. Signed-out pages only use Supabase Auth.
--   service_role:  everything (bypasses RLS; server/test tooling only, never in the app).
-- New tables get the same through default privileges, but say it in the migration anyway.

revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

revoke all on all sequences in schema public from anon, authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant all on all sequences in schema public to service_role;

-- RLS helpers used inside policies: policies run as the calling user, so they need EXECUTE.
-- (0002 revoked these from public/anon; on the hosted project nothing granted them back.)
grant execute on function
  public.my_company_ids(), public.has_role(uuid, public.user_role[]), public.is_staff(uuid),
  public.is_admin(uuid), public.is_assigned_to_job(uuid),
  public.my_assigned_contact_ids(), public.my_assigned_property_ids()
to authenticated, service_role;
grant execute on function public.create_company(text, text) to authenticated, service_role;
grant execute on function public.job_file_object_access(text, text, boolean) to authenticated, service_role;

-- Future objects created by migrations (which run as postgres).
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges for role postgres in schema public grant all on tables to service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public grant usage, select on sequences to authenticated;
alter default privileges for role postgres in schema public grant all on sequences to service_role;
