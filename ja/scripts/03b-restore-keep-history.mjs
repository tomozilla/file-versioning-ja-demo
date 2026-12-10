// 手順3b: 古い版を、履歴から消さずに戻す。
// move()（手順3、ダッシュボードの「Restore as current」も同じ）は、戻した古い版を
// 一覧から消してしまう。ここでは代わりに、古い版をダウンロードしてアップロードし直す:
// 全部の版が残り、戻した中身には新しいバージョンIDが付く。
// 注意: 中身をもう一度保存するので、そのぶんStorageの容量に数えられる。
import { signedInClient, versionsOf, printVersions, text, BUCKET } from './lib.mjs';

const { supabase, uid } = await signedInClient();
const path = `${uid}/checklist.txt`;
const store = supabase.storage.from(BUCKET);

const before = (await versionsOf(supabase, path)).data;
printVersions('before', before);

const target = before.objects.filter((o) => !o.is_delete_marker).at(-1);
console.log(`restoring a copy of ${target.version.slice(0, 8)} ...`);
const { data: blob, error: dlErr } = await store.download(path, { versionId: target.version });
if (dlErr) throw new Error(`download failed: ${dlErr.message}`);
const { error } = await store.upload(path, blob, { upsert: true, contentType: blob.type });
console.log('upload:', error ? `ERROR ${error.message}` : 'ok');

printVersions('after', (await versionsOf(supabase, path)).data);
const { data: cur } = await store.download(path);
console.log('current content now:', await text(cur));
