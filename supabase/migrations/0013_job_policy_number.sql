-- 0013: insurance policy number on jobs. Existing RLS, grants and the crew update guard cover it.
alter table jobs add column policy_number text check (length(policy_number) <= 100);
