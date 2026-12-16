import { mediaPath } from "./media";
import "server-only";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { items as local, type Item } from "./data";

export function database(access: "read" | "submit") {
  const url = process.env.SUPABASE_URL;
  const key =
    access === "read"
      ? process.env.SUPABASE_PUBLISHABLE_KEY
      : process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (url, init) =>
        fetch(url, {
          ...init,
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        }),
    },
  });
}
const links = z.record(
  z.string(),
  z.union([
    z.url({ protocol: /^https?$/ }),
    z.string().regex(mediaPath),
    z.string().regex(/^mailto:[^\s@?&#%]+@[^\s@?&#%]+$/),
  ]),
);
export const catalog = cache(
  async (): Promise<{ items: Item[]; failed: boolean }> => {
    const db = database("read");
    if (!db)
      return {
        items: local,
        failed: Boolean(
          process.env.SUPABASE_URL || process.env.SUPABASE_PUBLISHABLE_KEY,
        ),
      };
    const items: Item[] = [];
    const counts = new Map<string, number>();
    for (;;) {
      const { data, error } = await db
        .from("community_content")
        .select(
          "kind,slug,name,tag,body,date,author,venue,online,featured,open,links",
        )
        .eq("published", true)
        .or("kind.neq.builders,profile_consent.eq.true")
        .order("created_at", { ascending: false })
        .order("id")
        .range(items.length, items.length + 499);
      if (error) {
        console.error("Community content unavailable", error.code);
        return { items: [], failed: true };
      }
      for (const { slug, ...row } of data) {
        const index = counts.get(row.kind) ?? 0;
        counts.set(row.kind, index + 1);
        items.push({
          ...row,
          index,
          date: row.date ?? "",
          links: links.safeParse(row.links).data ?? {},
          path: "/" + row.kind + "/" + slug,
        });
      }
      if (data.length < 500) break;
    }
    return { items, failed: false };
  },
);
