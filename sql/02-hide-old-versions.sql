-- Optional: let users see ONLY the current version of their own files.
-- The read policy from 01-policies.sql also matches old versions (they are rows
-- in storage.objects too). Adding "archived_at is null" hides old versions (and
-- older delete markers) from the user. Side effect: the user can no longer list,
-- download or restore old versions; only the dashboard or a trusted server can.
drop policy if exists "doc-box: read own files" on storage.objects;

create policy "doc-box: read own files" on storage.objects for select to authenticated
  using (
    bucket_id = 'doc-box'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and archived_at is null
  );

-- To go back to "users can see their old versions", run 01-policies.sql's
-- read policy again (drop this one first).
