// Step 3: make an old version the current one again ("restore").
// Restore = move the old version onto the same path with sourceVersionId.
import { signedInClient, versionsOf, printVersions, text, BUCKET } from './lib.mjs';

const { supabase, uid } = await signedInClient();
const path = `${uid}/checklist.txt`;
const store = supabase.storage.from(BUCKET);

const before = (await versionsOf(supabase, path)).data;
printVersions('before', before);

// Pick the oldest real version (not a delete marker).
const target = before.objects.filter((o) => !o.is_delete_marker).at(-1);
console.log(`restoring ${target.version.slice(0, 8)} ...`);
const { error } = await store.move(path, path, { sourceVersionId: target.version });
console.log('move:', error ? `ERROR ${error.message}` : 'ok');

const after = (await versionsOf(supabase, path)).data;
printVersions('after', after);
const { data: cur } = await store.download(path);
console.log('current content now:', await text(cur));
