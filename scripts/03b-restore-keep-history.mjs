// Step 3b: restore an old version WITHOUT losing it from the history.
// move() (step 3, and the dashboard's "Restore as current") takes the old version
// out of the list. Here we download the old version and upload it again instead:
// every version stays, and the restored content gets a new version id.
// Note: the content is stored once more, so it counts toward Storage size again.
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
