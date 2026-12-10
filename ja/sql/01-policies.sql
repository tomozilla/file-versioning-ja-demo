-- 非公開バケット "doc-box" のデモ用ポリシー。
-- ログインしたユーザーは、自分のユーザーIDの名前のフォルダの中だけ読み書きできる:
--   doc-box/<ユーザーID>/<ファイル名>
-- upsert での上書きには select + insert + update が必要。
create policy "doc-box: read own files"
  on storage.objects for select to authenticated
  using (bucket_id = 'doc-box' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "doc-box: upload own files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'doc-box' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "doc-box: overwrite own files"
  on storage.objects for update to authenticated
  using (bucket_id = 'doc-box' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'doc-box' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "doc-box: delete own files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'doc-box' and (storage.foldername(name))[1] = (select auth.uid())::text);
