// 提出書類ボックス: 新入社員が書類を出し、人事が全部の版を見て古い版に戻せる。
// 前提: バケット "doc-box"（オブジェクトのバージョニングON）と sql/app/01-app-schema.sql。

// ---- 画面の文言（英語版 app/ との違いはこのブロックとコメントだけ） ----
const T = {
  locale: 'ja-JP',
  slots: {
    'bank-account': '給与振込口座の届け',
    'commute': '通勤経路の届け',
    'pension': '基礎年金番号（写し）',
  },
  signedInAs: (email, role) => `${email}（${role}）`,
  roleNewHire: '新入社員',
  roleHr: '人事',
  myDocs: '提出する書類',
  myDocsHint: '何度でも差し替えできます。あなたに見えるのは最新のファイルだけです（前のファイルは人事が確認できます）。',
  notYet: '未提出',
  submitted: (when, size) => `提出済み ${when}・${size}`,
  choose: '提出 / 差し替え',
  open: '開く',
  uploading: 'アップロード中…',
  uploaded: (slot) => `「${slot}」をアップロードしました。`,
  people: '提出状況',
  peopleHint: 'バケットで版を残しているので、差し替え前のファイルも消えていません。「この版に戻す」はその版のコピーを最新版として置き直すので、今のファイルも履歴に残ります。',
  colPerson: '新入社員',
  colDoc: '書類',
  colCurrent: '今のファイル',
  colHistory: '履歴',
  replaced: '差し替えあり',
  versions: (n) => `${n}件の版`,
  current: '最新',
  byPerson: '本人',
  byHr: '人事（戻した版）',
  download: '開く',
  restore: 'この版に戻す',
  confirmRestore: (doc, when) => `「${doc}」を ${when} の版に戻しますか？
今のファイルも履歴に残ります。`,
  restoring: '戻しています…',
  changedMeanwhile: (doc) => `「${doc}」に、この画面を開いた後で新しいファイルが届いていました。一覧を更新したので、確認してからもう一度どうぞ。`,
  restored: (doc, when) => `「${doc}」を ${when} の版に戻しました。`,
  nobody: 'まだ新入社員が登録されていません。',
  error: (msg) => `エラー: ${msg}`,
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

// 1ファイルの全部の版（新しい順）。新入社員には最新の1件しか返らない:
// 新入社員の読み取りポリシーに "archived_at is null" が入っているため。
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

// 指定した版を、60秒だけ有効な署名付きURLで新しいタブに開く。
async function openVersion(path, versionId) {
  const { data, error } = await store().createSignedUrl(path, 60, versionId ? { versionId } : undefined);
  if (error) return status(T.error(error.message), true);
  window.open(data.signedUrl, '_blank', 'noopener');
}

// ---------------- ログイン ----------------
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

// ---------------- 新入社員 ----------------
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
  // upsert: true = 上書き。バージョニングONなら、前のファイルは古い版として残る。
  const { error } = await store().upload(`${me.id}/${slot}`, file, { upsert: true, contentType: file.type || 'application/octet-stream' });
  if (error) {
    input.disabled = false;
    return status(T.error(error.message), true);
  }
  status(T.uploaded(T.slots[slot]));
  await renderNewHire();
}

// ---------------- 人事 ----------------
async function renderHr() {
  const box = $('hr');
  box.hidden = false;
  const { data: people, error } = await sb.from('doc_box_people').select('user_id, display_name').order('display_name');
  if (error) return status(T.error(error.message), true);
  // listV2 は「誰がアップロードした版か」を返さないので、人事専用のSQL関数に聞く。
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

// 戻す = 古い版をダウンロードして、最新版としてアップロードし直す。
// （move(path, path, { sourceVersionId }) でも戻せるが、戻した古い版が履歴から消える。
// 人事の書類では経緯を全部残したいので、こちらにした。）
async function restore(button) {
  const { restore: path, version, doc, when: at, current } = button.dataset;
  if (!confirm(T.confirmRestore(doc, at))) return;
  document.querySelectorAll('#hr button').forEach((b) => (b.disabled = true));
  status(T.restoring);
  try {
    // 画面を描いた後に誰かがアップロードしたかもしれない。人事が見ていないファイルを
    // 上書きしないよう、先に確かめる（ごく短い競合の窓は残る）。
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
