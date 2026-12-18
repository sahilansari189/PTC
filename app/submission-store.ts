import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { storageKey } from "./media";

export async function discardDraftFiles(db: SupabaseClient, keys: string[]) {
  if (!keys.length) return true;
  if (!keys.every((key) => storageKey(key))) return false;
  const { error } = await db.storage.from("ptc-media").remove(keys);
  if (!error) return true;
  await recordRecovery(db, keys);
  return false;
}
async function recordRecovery(
  db: SupabaseClient,
  keys: string[],
  applicationId?: string,
) {
  const incident = crypto.randomUUID();
  const result = await db
    .from("media_reconciliation")
    .insert({ id: incident, object_keys: keys, application_id: applicationId });
  console.error(
    JSON.stringify({
      event: "media.reconciliation",
      incident,
      recorded: !result.error,
    }),
  );
}

// A lost HTTP response need not mean that the transaction rolled back.
export async function storeSubmission(
  db: SupabaseClient,
  payload: object,
  keys: string[],
) {
  const id = crypto.randomUUID();
  const result = await db.from("applications").insert({ id, payload });
  if (!result.error) return null;
  if (result.status >= 400 && result.status < 500 && result.status !== 408) {
    await discardDraftFiles(db, keys);
    return result.error;
  }
  const check = await db
    .from("applications")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (check.data) return null;
  // Never remove an upload while the write outcome is uncertain.
  await recordRecovery(db, keys, id);
  return result.error;
}
