-- このバケットで、今のファイルと古い版はそれぞれどれだけ場所を使っている？
-- 古い版は archived_at に日時が入った行。削除マーカーにはサイズがない。
-- SQLエディタで実行する（storage.objects を直接読むので、RLSはかからない）。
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

-- ライフサイクルのルールが最後に動いたのはいつで、何を消した？
select bucket_id, last_completed_at, next_run_at, last_result->'counters' as counters
from storage.bucket_lifecycle_states
where bucket_id = 'doc-box';
