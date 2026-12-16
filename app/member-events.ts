import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// Never put a registration ID, address or profile state on a broadcast channel.
export function memberTopic(email: string) {
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_KEY;
  if (!key) throw Error("Member notifications unavailable.");
  return "member-" + createHmac("sha256", key)
    .update("ptc:member:" + email.toLowerCase())
    .digest("hex");
}

export function inboxTopic() {
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_KEY;
  if (!key) throw Error("Inbox notifications unavailable.");
  return "inbox-" + createHmac("sha256", key)
    .update("ptc:inbox:" + process.env.INBOX_ADMIN_ID)
    .digest("hex");
}

export async function notifyInbox(db: SupabaseClient, type: string) {
  try {
    const result = await db.channel(inboxTopic()).httpSend("changed", { type }, { timeout: 2500 });
    if (!result.success) console.warn("Inbox notification failed", result.status);
  } catch {
    console.warn("Inbox notification unavailable");
  }
}

export async function notifyMember(db: SupabaseClient, email: string) {
  // The write has already committed. Missed events are recovered by revalidation.
  try {
    const channel = db.channel(memberTopic(email));
    const result = await channel.httpSend("changed", {}, { timeout: 2500 });
    if (!result.success) console.warn("Member notification failed", result.status);
  } catch {
    console.warn("Member notification unavailable");
  }
}
