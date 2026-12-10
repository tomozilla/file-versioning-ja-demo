// 後片付け: デモ用ファイルの全部の版（と削除マーカー）を完全に消す。
// 元に戻せません。
import { signedInClient, versionsOf, BUCKET } from './lib.mjs';

const { supabase, uid } = await signedInClient();
const path = `${uid}/checklist.txt`;
const { data } = await versionsOf(supabase, path);
const entries = data.objects.map((o) => ({ path, versionId: o.version }));
if (entries.length === 0) {
  console.log('nothing to delete');
} else {
  const { error } = await supabase.storage.from(BUCKET).remove(entries);
  console.log(`deleted ${entries.length} versions:`, error ? `ERROR ${error.message}` : 'ok');
}
const left = (await versionsOf(supabase, path)).data.objects.length;
console.log('versions left:', left);
