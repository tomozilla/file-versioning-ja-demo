-- Document box app: who is HR staff, display names, and storage policies.
-- Run AFTER the how-to (bucket "doc-box" exists, object versioning is ON).
-- This replaces the four how-to policies from ../01-policies.sql.

-- 1) HR staff list. RLS on, no policies: clients can neither read nor change it.
create table if not exists public.doc_box_staff (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.doc_box_staff enable row level security;

-- 2) Display names of new hires (fake sample names only).
create table if not exists public.doc_box_people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
);
alter table public.doc_box_people enable row level security;

-- 3) "Is the signed-in user HR staff?" Runs with the owner's rights so it can
--    read doc_box_staff, but only answers yes/no for the caller.
create or replace function public.is_doc_box_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.doc_box_staff where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_doc_box_staff() from public, anon;
grant execute on function public.is_doc_box_staff() to authenticated;

drop policy if exists "people: read self or staff" on public.doc_box_people;
create policy "people: read self or staff" on public.doc_box_people
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_doc_box_staff()));

-- 4) Storage policies on bucket doc-box.
drop policy if exists "doc-box: read own files" on storage.objects;
drop policy if exists "doc-box: upload own files" on storage.objects;
drop policy if exists "doc-box: overwrite own files" on storage.objects;
drop policy if exists "doc-box: delete own files" on storage.objects;
drop policy if exists "doc-box: new hire reads own current files" on storage.objects;
drop policy if exists "doc-box: new hire uploads own files" on storage.objects;
drop policy if exists "doc-box: new hire replaces own files" on storage.objects;
drop policy if exists "doc-box: staff reads every version" on storage.objects;
drop policy if exists "doc-box: staff uploads" on storage.objects;
drop policy if exists "doc-box: staff replaces" on storage.objects;

-- New hire: own folder only, and only the CURRENT version (archived_at is null).
create policy "doc-box: new hire reads own current files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'doc-box'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and archived_at is null
  );
create policy "doc-box: new hire uploads own files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'doc-box'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "doc-box: new hire replaces own files" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'doc-box'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'doc-box'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- HR staff: every file and every old version in doc-box; may upload (restore).
create policy "doc-box: staff reads every version" on storage.objects
  for select to authenticated
  using (bucket_id = 'doc-box' and (select public.is_doc_box_staff()));
create policy "doc-box: staff uploads" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'doc-box' and (select public.is_doc_box_staff()));
create policy "doc-box: staff replaces" on storage.objects
  for update to authenticated
  using (bucket_id = 'doc-box' and (select public.is_doc_box_staff()))
  with check (bucket_id = 'doc-box' and (select public.is_doc_box_staff()));

-- No delete policy on purpose: nobody can delete or archive from the app.

-- 5) Who uploaded each version? listV2 / info do not return the uploader, so HR
--    reads owner_id here. owner_id is set by Storage from the caller's login,
--    so a client cannot fake it (unlike custom metadata sent with the upload).
create or replace function public.doc_box_uploaders()
returns table (name text, version text, owner_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, o.version, o.owner_id
  from storage.objects o
  where o.bucket_id = 'doc-box'
    and public.is_doc_box_staff();
$$;
revoke execute on function public.doc_box_uploaders() from public, anon;
grant execute on function public.doc_box_uploaders() to authenticated;
