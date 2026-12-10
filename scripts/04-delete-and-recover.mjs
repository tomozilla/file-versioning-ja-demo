// Step 4: delete the file by mistake, then get it back.
// remove(path) on a versioned bucket only adds a "delete marker".
// Removing that marker (an exact versionId) makes the previous version current again.
import { signedInClient, versionsOf, printVersions, text, BUCKET } from './lib.mjs';

const { supabase, uid } = await signedInClient();
const path = `${uid}/checklist.txt`;
const store = supabase.storage.from(BUCKET);

const del = await store.remove([path]);
console.log('remove:', del.error ? `ERROR ${del.error.message}` : 'ok');

const { data: gone, error: dlErr } = await store.download(path);
console.log('download after delete:', dlErr ? `ERROR ${dlErr.message}` : await text(gone));

const mid = (await versionsOf(supabase, path)).data;
printVersions('after delete', mid);

const marker = mid.objects.find((o) => o.is_delete_marker && !o.archived_at);
const undo = await store.remove([{ path, versionId: marker.version }]);
console.log('remove the delete marker:', undo.error ? `ERROR ${undo.error.message}` : 'ok');

const after = (await versionsOf(supabase, path)).data;
printVersions('after recover', after);
const { data: cur } = await store.download(path);
console.log('current content now:', await text(cur));
