// 手順2: ファイルの全部の版を一覧にして、それぞれの中身を読む。
import { signedInClient, versionsOf, printVersions, text, BUCKET } from './lib.mjs';

const { supabase, uid } = await signedInClient();
const path = `${uid}/checklist.txt`;
const store = supabase.storage.from(BUCKET);

const { data } = await versionsOf(supabase, path);
printVersions('versions', data);

for (const o of data.objects.filter((o) => !o.is_delete_marker)) {
  const { data: blob, error } = await store.download(path, { versionId: o.version });
  console.log(`${o.version.slice(0, 8)}:`, error ? `ERROR ${error.message}` : await text(blob));
}

// 署名付きURLも古い版を指せる（ここでは60秒だけ有効）。
const oldest = data.objects.filter((o) => !o.is_delete_marker).at(-1);
const { data: signed, error } = await store.createSignedUrl(path, 60, { versionId: oldest.version });
console.log('signed URL for the oldest version:', error ? `ERROR ${error.message}` : 'created');
if (signed) {
  const res = await fetch(signed.signedUrl);
  console.log('fetch via signed URL:', res.status, (await res.text()).trim());
}
