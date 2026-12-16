-- 0004: remove 'Inspection scheduled', 'Estimate sent' and 'In progress' from the
-- built-in stages. Default pipeline is now:
--   Lead → Signed → Scheduled → Complete → Invoiced → Paid  (+ Lost)
-- Companies can still add stages with those names as their own custom stages.

-- Existing jobs on removed stages move to the nearest remaining stage.
update jobs j set stage_id = target.id
from job_stages old_s, job_stages target
where j.stage_id = old_s.id
  and target.company_id = old_s.company_id
  and target.system_key = case old_s.system_key
        when 'inspection_scheduled' then 'lead'
        when 'estimate_sent'        then 'lead'
        when 'in_progress'          then 'scheduled'
      end
  and old_s.system_key in ('inspection_scheduled','estimate_sent','in_progress');

-- The guard normally blocks deleting system stages; bypass it for this one-time change.
alter table job_stages disable trigger job_stages_guard;
delete from job_stages where system_key in ('inspection_scheduled','estimate_sent','in_progress');
alter table job_stages enable trigger job_stages_guard;

alter table job_stages drop constraint job_stages_system_key_check;
alter table job_stages add constraint job_stages_system_key_check check (system_key in (
  'lead','signed','scheduled','complete','invoiced','paid','lost'
));

create or replace function public.seed_default_job_stages(p_company_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.job_stages (company_id, name, position, system_key) values
    (p_company_id, 'Lead',      10,  'lead'),
    (p_company_id, 'Signed',    40,  'signed'),
    (p_company_id, 'Scheduled', 50,  'scheduled'),
    (p_company_id, 'Complete',  70,  'complete'),
    (p_company_id, 'Invoiced',  80,  'invoiced'),
    (p_company_id, 'Paid',      90,  'paid'),
    (p_company_id, 'Lost',      100, 'lost')
$$;
revoke execute on function public.seed_default_job_stages(uuid) from public, anon, authenticated;
