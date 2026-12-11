-- 任意: ユーザーには、自分のファイルの「今の版」だけを見せる。
-- 01-policies.sql の読み取りポリシーは古い版にも効く（古い版も storage.objects の
-- 行だから）。"archived_at is null" を足すと、古い版（と古い削除マーカー）が
-- ユーザーから見えなくなる。副作用: ユーザーは古い版の一覧・ダウンロード・
-- 戻すができなくなる。できるのはダッシュボードか、信頼できるサーバーだけ。
drop policy if exists "doc-box: read own files" on storage.objects;

create policy "doc-box: read own files" on storage.objects for select to authenticated
  using (
    bucket_id = 'doc-box'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and archived_at is null
  );

-- 「ユーザーが自分の古い版を見られる」に戻すには、これを drop してから
-- 01-policies.sql の読み取りポリシーをもう一度作る。
