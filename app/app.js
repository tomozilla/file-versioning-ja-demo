// Document box: new hires upload paperwork, HR sees every version and restores old ones.
// Needs: bucket "doc-box" with object versioning ON, and sql/app/01-app-schema.sql.

// ---- UI text (the Japanese copy in ja/app/ only changes this block and the comments) ----
const T = {
  locale: 'en-US',
  slots: {
    'bank-account': 'Bank account form',
    'commute': 'Commute route form',
    'pension': 'Pension number (copy)',
  },
  signedInAs: (email, role) => `${email} (${role})`,
  roleNewHire: 'new hire',
  roleHr: 'HR',
  myDocs: 'My documents',
  myDocsHint: 'You can replace a file as often as you need. You only see the latest file; HR can see earlier ones.',
  notYet: 'Not submitted',
  submitted: (when, size) => `Submitted ${when}, ${size}`,
  choose: 'Upload / replace',
  open: 'Open',
  uploading: 'Uploading…',
  uploaded: (slot) => `${slot}: uploaded.`,
  people: 'Submissions',
  peopleHint: 'Old versions stay because the bucket keeps versions. "Restore this version" uploads a copy of it as the newest version, so nothing is lost.',
  colPerson: 'New hire',
  colDoc: 'Document',
  colCurrent: 'Current file',
  colHistory: 'History',
  replaced: 'replaced',
  versions: (n) => (n === 1 ? '1 version' : `${n} versions`),
  current: 'current',
  byPerson: 'by the new hire',
  byHr: 'by HR (restore)',
  download: 'Open',
  restore: 'Restore this version',
  confirmRestore: (doc, when) => `Make the version from ${when} the current "${doc}"?\nThe current file stays in the history.`,
  restoring: 'Restoring…',
  changedMeanwhile: (doc) => `${doc}: a newer file arrived while this page was open. The list is refreshed; check it and try again.`,
  restored: (doc, when) => `${doc}: the version from ${when} is current again.`,
  nobody: 'No new hires yet.',
  error: (msg) => `Error: ${msg}`,
};
// -----------------------------------------------------------------------------------------

const BUCKET = 'doc-box';
const SLOTS = Object.keys(T.slots);
const cfg = window.APP_CONFIG || {};
const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
const store = () => sb.storage.from(BUCKET);

let me = null; // { id, email, isHr }

function status(msg, isError = false) {
  const el = $('status');
  el.textContent = msg || '';
  el.className = isError ? 'error' : '';
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function when(iso) {
  return new Date(iso).toLocaleString(T.locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
function size(n) {
  if (n == null) return '';
  return n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`;
}

// Every version of one file (newest first). New hires get only the current one back:
// their read policy has "archived_at is null".
async function versionsOf(path) {
  const { data, error } = await store().listV2({
    prefix: path,
    exactMatch: true,
    noncurrentVersions: 'include',
    deleteMarkers: 'include',
  });
  if (error) throw error;
  return data.objects
    .filter((o) => !o.is_delete_marker)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

// Open one version in a new tab through a short-lived signed URL (60 s).
async function openVersion(path, versionId) {
  const { data, error } = await store().createSignedUrl(path, 60, versionId ? { versionId } : undefined);
  if (error) return status(T.error(error.message), true);
  window.open(data.signedUrl, '_blank', 'noopener');
}

// ---------------- sign-in ----------------
$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  status('');
  const { error } = await sb.auth.signInWithPassword({ email: $('email').value, password: $('password').value });
  if (error) return status(T.error(error.message), true);
  $('password').value = '';
  await start();
});
$('logout').addEventListener('click', async () => {
  await sb.auth.signOut();
  location.reload();
});

async function start() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return;
  const { data: isHr, error } = await sb.rpc('is_doc_box_staff');
  if (error) return status(T.error(error.message), true);
  me = { id: user.id, email: user.email, isHr: !!isHr };
  $('login').hidden = true;
  $('who').hidden = false;
  $('who-text').textContent = T.signedInAs(me.email, me.isHr ? T.roleHr : T.roleNewHire);
  if (me.isHr) await renderHr();
  else await renderNewHire();
}

// ---------------- new hire ----------------
async function renderNewHire() {
  const box = $('newhire');
  box.hidden = false;
  const rows = [];
  for (const slot of SLOTS) {
    const path = `${me.id}/${slot}`;
    const [cur] = await versionsOf(path);
    rows.push(`
      <li class="slot">
        <div>
          <strong>${esc(T.slots[slot])}</strong>
          <div class="muted">${cur ? esc(T.submitted(when(cur.created_at), size(cur.metadata?.size))) : esc(T.notYet)}</div>
        </div>
        <div class="actions">
          ${cur ? `<button class="secondary" data-open="${esc(path)}">${esc(T.open)}</button>` : ''}
          <label class="button">${esc(T.choose)}<input type="file" data-slot="${slot}" accept=".pdf,.png,.jpg,.jpeg,.txt" hidden></label>
        </div>
      </li>`);
  }
  box.innerHTML = `<div class="card"><h2>${esc(T.myDocs)}</h2><p class="hint">${esc(T.myDocsHint)}</p><ul class="slots">${rows.join('')}</ul></div>`;
  box.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => openVersion(b.dataset.open)));
  box.querySelectorAll('input[type=file]').forEach((input) => input.addEventListener('change', () => uploadSlot(input)));
}

async function uploadSlot(input) {
  const file = input.files[0];
  if (!file) return;
  const slot = input.dataset.slot;
  input.disabled = true;
  status(T.uploading);
  // upsert: true = overwrite. With versioning ON, the previous file becomes an old version.
  const { error } = await store().upload(`${me.id}/${slot}`, file, { upsert: true, contentType: file.type || 'application/octet-stream' });
  if (error) {
    input.disabled = false;
    return status(T.error(error.message), true);
  }
  status(T.uploaded(T.slots[slot]));
  await renderNewHire();
}

// ---------------- HR ----------------
async function renderHr() {
  const box = $('hr');
  box.hidden = false;
  const { data: people, error } = await sb.from('doc_box_people').select('user_id, display_name').order('display_name');
  if (error) return status(T.error(error.message), true);
  // listV2 does not say who uploaded a version; ask the staff-only SQL function.
  const { data: ups, error: upErr } = await sb.rpc('doc_box_uploaders');
  if (upErr) return status(T.error(upErr.message), true);
  const uploader = new Map(ups.map((u) => [u.version, u.owner_id]));
  if (!people.length) {
    box.innerHTML = `<div class="card"><p>${esc(T.nobody)}</p></div>`;
    return;
  }
  const rows = [];
  for (const p of people) {
    for (const slot of SLOTS) {
      const path = `${p.user_id}/${slot}`;
      const versions = await versionsOf(path);
      const cur = versions[0];
      const history = versions.map((v, i) => `
        <li>
          <span>${esc(when(v.created_at))}</span>
          <span class="muted">${esc(size(v.metadata?.size))}</span>
          <span class="muted">${esc(uploader.get(v.version) === p.user_id ? T.byPerson : T.byHr)}</span>
          ${i === 0 ? `<span class="badge">${esc(T.current)}</span>` : ''}
          <button class="secondary small" data-open="${esc(path)}" data-version="${esc(v.version)}">${esc(T.download)}</button>
          ${i === 0 ? '' : `<button class="small" data-restore="${esc(path)}" data-version="${esc(v.version)}" data-doc="${esc(T.slots[slot])}" data-when="${esc(when(v.created_at))}" data-current="${esc(cur.version)}">${esc(T.restore)}</button>`}
        </li>`).join('');
      rows.push(`
        <tr>
          <td>${esc(p.display_name)}</td>
          <td>${esc(T.slots[slot])}</td>
          <td>${cur ? `${esc(when(cur.created_at))} ${versions.length > 1 ? `<span class="badge warn">${esc(T.replaced)}</span>` : ''}` : `<span class="muted">${esc(T.notYet)}</span>`}</td>
          <td>${versions.length ? `<details><summary>${esc(T.versions(versions.length))}</summary><ul class="history">${history}</ul></details>` : ''}</td>
        </tr>`);
    }
  }
  box.innerHTML = `
    <div class="card">
      <h2>${esc(T.people)}</h2>
      <p class="hint">${esc(T.peopleHint)}</p>
      <table>
        <thead><tr><th>${esc(T.colPerson)}</th><th>${esc(T.colDoc)}</th><th>${esc(T.colCurrent)}</th><th>${esc(T.colHistory)}</th></tr></thead>
        <tbody>${rows.join('')}</tbody>
      </table>
    </div>`;
  box.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => openVersion(b.dataset.open, b.dataset.version)));
  box.querySelectorAll('[data-restore]').forEach((b) => b.addEventListener('click', () => restore(b)));
}

// Restore = download the old version and upload it again as the newest version.
// (move(path, path, { sourceVersionId }) would also work, but it removes the old
// version from the history. For HR paperwork we want to keep every step.)
async function restore(button) {
  const { restore: path, version, doc, when: at, current } = button.dataset;
  if (!confirm(T.confirmRestore(doc, at))) return;
  document.querySelectorAll('#hr button').forEach((b) => (b.disabled = true));
  status(T.restoring);
  try {
    // Someone may have uploaded since this page was drawn. Re-check first, so HR
    // never replaces a file they have not seen. (Small race window remains.)
    const [now] = await versionsOf(path);
    if (now && now.version !== current) {
      status(T.changedMeanwhile(doc), true);
      return await renderHr();
    }
    const { data: blob, error: dlErr } = await store().download(path, { versionId: version });
    if (dlErr) throw dlErr;
    const { error: upErr } = await store().upload(path, blob, { upsert: true, contentType: blob.type || 'application/octet-stream' });
    if (upErr) throw upErr;
    status(T.restored(doc, at));
  } catch (err) {
    status(T.error(err.message), true);
  }
  await renderHr();
}

start();
