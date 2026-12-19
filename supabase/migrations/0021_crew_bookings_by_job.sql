-- 0021: double bookings also count crews that are on a job whose work dates have no crew picked.
-- p_job_id: the job being scheduled. Its own dates without a crew don't clash with each other.
-- Any staff can ask now (not only schedulers), because any staff can put a crew on a job.
-- Dropped and recreated to add the parameter; calls without it still work.
drop function public.crew_bookings(uuid, date, date, uuid);

create function public.crew_bookings(
  p_crew_id uuid, p_start date, p_end date, p_except_visit_id uuid default null, p_job_id uuid default null
)
returns table (start_date date, end_date date, job_title text)
language sql stable security definer set search_path = '' as $$
  select v.start_date, v.end_date, case when public.can_access_job(v.job_id) then j.title end
  from public.job_visits v
  join public.jobs j on j.id = v.job_id
  join public.job_stages s on s.id = j.stage_id
  where (v.crew_id = p_crew_id
      or (v.crew_id is null and v.job_id is distinct from p_job_id
          and exists (select 1 from public.job_crews jc where jc.job_id = v.job_id and jc.crew_id = p_crew_id)))
    and public.is_staff(v.company_id)
    and v.start_date <= p_end and v.end_date >= p_start
    and v.id is distinct from p_except_visit_id
    and s.system_key is distinct from 'lost'
  order by v.start_date, v.id
$$;

revoke execute on function public.crew_bookings(uuid, date, date, uuid, uuid) from public, anon;
grant execute on function public.crew_bookings(uuid, date, date, uuid, uuid) to authenticated, service_role;
