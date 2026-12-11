# file-versioning-ja-demo

English | [日本語](README.ja.md)

A small learning demo of **Supabase Storage object versioning** (public alpha, December 2026): overwrite a file and keep the old version, read old versions, restore them two ways, delete by mistake and recover, hide old versions with RLS, and check how much space old versions use. Plus a tiny **"document box"** web app: new hires upload their paperwork, HR sees every replaced version and restores an old one.

> **A personal learning project.** Not an official tool of any company. Object versioning is a **public alpha**: the dashboard itself says it is not recommended for production use, and behavior may change. Everything here was run on 2026-12-10.

This is the code for two Japanese articles on Qiita: a how-to (versioning, restore, RLS, lifecycle, size) and a web-app article about the document box.

Page/UI texts and code comments are English. Japanese copies (Japanese comments and UI) are in [`ja/`](ja/). Sample names and file contents are fictional (some are Japanese).

## Files

| File | What it is |
|---|---|
| `sql/01-policies.sql` | Demo policies for the private bucket `doc-box`: each signed-in user reads/writes only `doc-box/<user id>/...` |
| `sql/02-hide-old-versions.sql` | Optional: the read policy with `archived_at is null` (users see only the current version) |
| `sql/03-size-by-version-state.sql` | Bytes used by current files vs old versions, and the last lifecycle run |
| `scripts/lib.mjs` | Sign in as a demo user (publishable key), list versions, print them |
| `scripts/01-overwrite.mjs` | Upload, overwrite, list versions |
| `scripts/02-read-old-version.mjs` | Download each version and open one through a signed URL |
| `scripts/03-restore.mjs` | Restore with `move(path, path, { sourceVersionId })` (the restored version leaves the history) |
| `scripts/03b-restore-keep-history.mjs` | Restore by download + upload (every version stays) |
| `scripts/04-delete-and-recover.mjs` | `remove()` adds a delete marker; removing the marker brings the file back |
| `scripts/99-purge.mjs` | Cleanup: permanently delete every version of the demo file |
| `sql/app/01-app-schema.sql`, `sql/app/02-demo-users.sql` | The app: HR staff list, display names, storage policies, `doc_box_uploaders()` |
| `app/index.html`, `app/app.js`, `app/style.css`, `app/config.example.js` | The document box page (plain HTML + supabase-js from a CDN) |
| `ja/` | The same with Japanese comments and UI |

## Prerequisites

- A Supabase project (versioning also worked on a **Free** project; the app itself was run on a Pro project only).
- Node.js 20.6+ for `--env-file` (I used Node 24). `@supabase/supabase-js` **2.120.0** (the version I used; the announcement says 2.116.0 or later; pinned in `package.json` and in the page's CDN URL).
- A demo user created in the dashboard (Authentication → Users → Add user → Create new user, **Auto confirm user** on). Use `example.com` addresses and a password you keep only locally.

## Steps (how-to)

1. Storage → **New bucket** `doc-box` (private).
2. Bucket → **Edit bucket → Bucket settings → Object versioning** on → Save → **Enable versioning**. The lifecycle section comes **pre-filled with 30 days / 10 versions** ("Both"): change or keep it on purpose.
3. SQL editor: run `sql/01-policies.sql`.
4. `npm install`, copy `.env.example` to `.env` and fill it in (publishable key only).
5. Run the scripts in order:

```bash
node --env-file=.env scripts/01-overwrite.mjs
node --env-file=.env scripts/02-read-old-version.mjs
node --env-file=.env scripts/03-restore.mjs
node --env-file=.env scripts/03b-restore-keep-history.mjs
node --env-file=.env scripts/04-delete-and-recover.mjs
node --env-file=.env scripts/99-purge.mjs        # cleanup, cannot be undone
```

What I saw (2026-12-10):

- Restoring with the dashboard's **Restore as current** or with `move(path, path, { sourceVersionId })` gives the content a **new version id** and the restored version **leaves the history** (the count stays the same).
- `copy(path, path, { sourceVersionId })` fails with "The resource already exists". Download + upload keeps every version.
- `remove([path])` only adds a delete marker; `remove([{ path, versionId: <marker id> }])` brings the file back. `remove([{ path, versionId: <file version id> }])` deletes that version **permanently**.
- A file uploaded **before** versioning was turned on was kept as an old version when overwritten afterwards. Changes made before turning it on cannot be recovered.
- With `sql/02-hide-old-versions.sql`, the user cannot list, download, sign or restore an old version even with its id ("Object not found").
- Choosing **Either** (for example 7 days / 3 versions) saves **two rules**: `{noncurrentDays: 7}` and `{noncurrentDays: 1, newerNoncurrentVersions: 3}` (read from `storage.buckets.lifecycle_configuration`). A lifecycle run started right after saving; the next was about 24 h later (`storage.bucket_lifecycle_states`).

## The app (`app/`)

1. Do steps 1–2 above. Create three demo users: `demo-newhire@example.com`, `demo-newhire2@example.com`, `demo-hr@example.com`.
2. SQL editor: run `sql/app/01-app-schema.sql`, then `sql/app/02-demo-users.sql`. (`01-app-schema.sql` replaces the four how-to policies.)
3. Copy `app/config.example.js` to `app/config.js` (git-ignored) and fill in the project URL and the **publishable** key.
4. `cd app && python3 -m http.server 8724`, open `http://127.0.0.1:8724/`.

- New hires see only the current version of their own files (`archived_at is null` in their read policy). HR (listed in `doc_box_staff`) sees every version and restores by download + upload, so the history keeps every step.
- `listV2` and `info` do not return who uploaded a version. The page reads `owner_id` through `doc_box_uploaders()` (staff only). `owner_id` is set by Storage from the caller's login; custom metadata sent with the upload could be faked.
- Before restoring, the page re-reads the current version id and stops if a newer file arrived after the page was drawn. A tiny race window remains (doing the restore on the server would close it; not built).
- There is **no delete policy**: nobody can delete from the app. Note that `remove()` without a delete policy returns **no error and `data: []`** (nothing deleted): check `data.length` if you add a delete button.

Verified on 2026-12-10 from a clean copy: all scripts (English and `ja/`), both SQL files of the app run twice, the Japanese page (upload, replace, HR restore, stale-page check, double click) and the English page (HR view, restore).

## Cost

- Object versioning and lifecycle rules have **no price of their own**. **Old versions count toward Storage size** (the confirm dialog says so too). Docs on 2026-12-10: Free includes 1 GB of storage; Pro/Team include 100 GB, then **$0.0213 per GB-month**. Not checked against an invoice.
- The app uses no Edge Functions. Each HR page load makes about 4 + (people × 3) requests; there is no polling. "Restore" stores the content again, so it adds another version's worth of space.
- Estimate (mine): 100 new hires × 3 documents × 1 MB × 3 versions on average ≈ 0.9 GB, close to the Free 1 GB.
- My run used a few hundred bytes (scripts) plus a few dozen KB of images (app).

## Security notes

- The page uses the **publishable key** only. Access is decided by the Storage RLS policies; keep a secret/service_role key out of the page and out of this repo.
- Old versions contain the same personal data as the current file (wrong account numbers, old addresses). Decide who may read old versions, and plan how to delete every version of a person when needed.
- No file size or MIME type limits are set on the bucket in this demo. For real use, set them on the bucket (Edit bucket → Restrict file size / Restrict MIME types); the page's file picker filter is not a control.

## Not verified

- Old versions actually being deleted by a lifecycle rule (rules run about once a day; the project was deleted the same day).
- Suspending versioning, the S3-compatible endpoint, self-hosting.
- Lifecycle via supabase-js (`updateBucketLifecycle`): a signed-in user got "Bucket not found" even for `getBucket`; I did not use a secret key.

## Cleanup

Run `scripts/99-purge.mjs`, drop the demo policies, tables and functions, delete the demo users. Per the docs, a versioned bucket cannot be deleted while any version remains, and emptying a bucket runs in the background (up to about an hour). In my run, **Edit bucket → Empty bucket** on a tiny bucket (3 rows) left 0 rows when I counted about 20 s later; **Delete bucket** then worked.

## License

MIT (see [LICENSE](LICENSE)).
