-- 提出書類ボックス: 人事の名簿、表示名、Storageのポリシー。
-- 手順編のあとに実行する（バケット "doc-box" があり、バージョニングがON）。
-- 手順編の ../01-policies.sql の4つのポリシーを置き換える。

-- 1) 人事の名簿。RLSはオン、ポリシーなし: ページからは読めも書けもしない。
create table if not exists public.doc_box_staff (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.doc_box_staff enable row level security;

-- 2) 新入社員の表示名（架空の名前だけ）。
create table if not exists public.doc_box_people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
);
alter table public.doc_box_people enable row level security;

-- 3) 「ログイン中の人は人事か？」。作成者の権限で動くので doc_box_staff を
--    読めるが、呼んだ本人について はい/いいえ を返すだけ。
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

-- 4) バケット doc-box のStorageポリシー。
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

-- 新入社員: 自分のフォルダだけ、しかも「今の版」だけ（archived_at is null）。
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

-- 人事: doc-box の全部のファイルと全部の古い版。アップロード（戻す）もできる。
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

-- 削除のポリシーはわざと作らない: アプリからは誰も削除・アーカイブできない。

-- 5) 各版を誰がアップロードした？ listV2 / info はアップロードした人を返さないので、
--    人事はここで owner_id を読む。owner_id はStorageがログイン情報から入れるので、
--    ページ側からは偽れない（アップロード時に付けるメタデータとは違う）。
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
