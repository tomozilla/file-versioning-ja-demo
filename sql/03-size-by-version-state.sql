-- How much space do current files vs old versions use in this bucket?
-- Old versions are rows with archived_at set; delete markers have no size.
-- Run in the SQL editor (it reads storage.objects directly, so RLS does not apply there).
select
  case
    when is_delete_marker then 'delete marker'
    when archived_at is null then 'current'
    else 'old version'
  end as state,
  count(*) as files,
  coalesce(sum((metadata->>'size')::bigint), 0) as bytes
from storage.objects
where bucket_id = 'doc-box'
group by 1
order by 1;

-- When did the lifecycle rules last run, and what did they delete?
select bucket_id, last_completed_at, next_run_at, last_result->'counters' as counters
from storage.bucket_lifecycle_states
where bucket_id = 'doc-box';
