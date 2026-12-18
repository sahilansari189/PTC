import type { SupabaseClient } from "@supabase/supabase-js";

export async function reserveWriteBudget(
  db: SupabaseClient,
  category: "form" | "article" | "media" | "review",
  actor: string | null,
  units = 1,
): Promise<Response | null> {
  const { data, error } = await db.rpc("reserve_write_budget", {
    category, actor, units,
  });
  if (!error && data === true) return null;
  return Response.json(
    { error: error ? "Temporarily unavailable. Please retry." : "Please wait before trying again." },
    { status: error ? 503 : 429, headers: { "Cache-Control": "private, no-store" } },
  );
}
