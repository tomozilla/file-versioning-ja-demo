// 手順1: ファイルをアップロードして上書きし、1回目の中身が残っているかを確かめる。
// バージョニングOFFで1回、ONで1回動かして比べる。
import { signedInClient, versionsOf, printVersions, text, BUCKET } from './lib.mjs';

const { supabase, uid } = await signedInClient();
const path = `${uid}/checklist.txt`;
const store = supabase.storage.from(BUCKET);

for (const [i, body] of ['v1: 銀行口座の届け = 未提出', 'v2: 銀行口座の届け = 提出済み'].entries()) {
  const { error } = await store.upload(path, new Blob([body], { type: 'text/plain' }), { upsert: true });
  console.log(`upload #${i + 1}:`, error ? `ERROR ${error.message}` : 'ok');
}

const { data: cur } = await store.download(path);
console.log('current content:', await text(cur));

const { data } = await versionsOf(supabase, path);
printVersions('versions of ' + path.split('/').pop(), data);
