import { createClient, type SupabaseClient } from "@supabase/supabase-js";
export type Config = { url: string; key: string };
let client: SupabaseClient | undefined;
export function memberClient(config?: Config) {
  if (!config || typeof window === "undefined") return null;
  return (client ??= createClient(config.url, config.key, {
    auth: {
      storageKey: "ptc-member-session",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }));
}

export function currentMemberClient() { return client; }
