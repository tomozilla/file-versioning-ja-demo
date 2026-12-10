-- Demo policies for the private bucket "doc-box".
-- Each signed-in user may read and write only inside a folder named after their user id:
--   doc-box/<user id>/<file name>
-- Overwriting with upsert needs select + insert + update.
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
