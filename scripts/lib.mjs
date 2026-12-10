// Shared helper: sign in as a demo user with the publishable key.
// Config comes from environment variables (never commit real values):
//   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DEMO_EMAIL, DEMO_PASSWORD
import { createClient } from '@supabase/supabase-js';

export const BUCKET = process.env.BUCKET || 'doc-box';

export async function signedInClient(email = process.env.DEMO_EMAIL, password = process.env.DEMO_PASSWORD) {
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false },
  });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`sign-in failed: ${error.message}`);
  return { supabase, uid: data.user.id };
}

// List every version of one path (current, old versions, delete markers).
export async function versionsOf(supabase, path) {
  const folder = path.split('/').slice(0, -1).join('/');
  const { data, error } = await supabase.storage.from(BUCKET).listV2({
    prefix: path,
    exactMatch: true,
    noncurrentVersions: 'include',
    deleteMarkers: 'include',
  });
  if (error) throw new Error(`listV2 failed: ${error.message}`);
  return { folder, data };
}

export async function text(blob) {
  return blob ? (await blob.text()).trim() : null;
}

// One line per version: short id, size or "delete marker", current or old.
export function printVersions(label, data) {
  console.log(`-- ${label}`);
  for (const o of data.objects) {
    const kind = o.is_delete_marker ? 'delete marker' : `${o.metadata?.size} bytes`;
    const state = o.archived_at ? 'old' : 'CURRENT';
    console.log(`   ${o.version.slice(0, 8)}  ${kind.padEnd(13)}  ${state.padEnd(7)}  ${o.created_at}`);
  }
}
