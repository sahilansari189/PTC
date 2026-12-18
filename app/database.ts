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
      fetch: async (url, init) => {
        const started = Date.now();
        const timeout = AbortSignal.timeout(10000);
        try {
          const response = await fetch(url, {
            ...init,
            cache: "no-store",
            signal: init?.signal
              ? AbortSignal.any([init.signal, timeout])
              : timeout,
          });
          if (response.status >= 500 || response.status === 429) {
            console.warn(
              JSON.stringify({
                event: "backend.response",
                requestId: crypto.randomUUID(),
                status: response.status,
                durationMs: Date.now() - started,
                access,
              }),
            );
          }
          return response;
        } catch (error) {
          if (!init?.signal?.aborted)
            console.error(
              JSON.stringify({
                event: timeout.aborted
                  ? "backend.timeout"
                  : "backend.unavailable",
                requestId: crypto.randomUUID(),
                durationMs: Date.now() - started,
                access,
              }),
            );
          throw error;
        }
      },
    },
  });
}
const link = z.union([
  z.url({ protocol: /^https?$/ }),
  z.string().regex(mediaPath),
  z.string().regex(/^mailto:[^\s@?&#%]+@[^\s@?&#%]+$/),
]);
export function cleanLinks(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, candidate]) => {
      const parsed = link.safeParse(candidate);
      return parsed.success ? [[key, parsed.data]] : [];
    }),
  );
}
const catalogFields =
  "kind,slug,name,tag,body,date,starts_at,ends_at,author,venue,online,featured,open,links";
const publicationFields = `${catalogFields},author_id` as const;

type CatalogRow = Omit<
  Item,
  "index" | "path" | "date" | "links" | "authorProfile"
> & {
  slug: string;
  date: string | null;
  links: unknown;
  author_id?: string | null;
};

type BlogQuery = { offset: number; term: string; tag: string };
export async function blogTags(): Promise<string[]> {
  const db = database("read");
  if (!db)
    return [
      ...new Set(local.filter((x) => x.kind === "blog").map((x) => x.tag)),
    ];
  const tags: string[] = [];
  for (;;) {
    const { data, error } = await db
      .from("blog_tags")
      .select("tag")
      .order("latest", { ascending: false })
      .order("tag")
      .range(tags.length, tags.length + 499);
    if (error) throw Error("Blog tags unavailable");
    tags.push(...data.map((row) => row.tag));
    if (data.length < 500) return tags;
  }
}

export async function blogPage(
  options: BlogQuery = { offset: 0, term: "", tag: "" },
) {
  const result = await catalog("blog", undefined, options);
  if (result.failed) throw Error("Blog unavailable");
  return { items: result.items.slice(0, 24), more: result.items.length > 24 };
}

export const catalog = cache(
  async (
    scope: string,
    slug?: string,
    page?: BlogQuery,
  ): Promise<{ items: Item[]; failed: boolean }> => {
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
    let usePublicationAuthors = scope === "blog";
    const fetchBatch = (start: number, includeAuthorId: boolean) => {
      let query = db
        .from("community_content")
        .select(includeAuthorId ? publicationFields : catalogFields)
        .eq("published", true)
        .or("kind.neq.builders,profile_consent.eq.true")
        .eq("kind", scope);
      if (slug) query = query.eq("slug", slug);
      if (page?.tag) query = query.eq("tag", page.tag);
      if (page?.term) {
        const value = pattern(page.term);
        const fields = includeAuthorId
          ? ["name", "body", "tag", "author"]
          : ["name", "body", "tag"];
        query = query.or(
          fields.map((field) => field + ".ilike." + value).join(","),
        );
      }
      return query
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, start + (page ? 24 : 499))
        .overrideTypes<CatalogRow[], { merge: false }>();
    };
    for (;;) {
      const start = page?.offset ?? items.length;
      let { data, error } = await fetchBatch(start, usePublicationAuthors);
      // During a partial rollout, keep public posts readable without asserting
      // an unverified byline. Do not mask authorization or availability errors.
      if (
        usePublicationAuthors &&
        start === (page?.offset ?? 0) &&
        error?.code === "42703" &&
        /\bauthor_id\b/i.test(error.message)
      ) {
        console.warn("Publication author migration missing");
        usePublicationAuthors = false;
        ({ data, error } = await fetchBatch(start, false));
      }
      if (error || !data) {
        console.error("Community content unavailable", error?.code);
        return { items: [], failed: true };
      }
      const authorIds = [
        ...new Set(
          data.flatMap((row) => (row.author_id ? [row.author_id] : [])),
        ),
      ];
      const authorProfiles = new Map<
        string,
        NonNullable<Item["authorProfile"]>
      >();
      if (authorIds.length) {
        const authors = await db
          .from("community_content")
          .select("id,name,slug,links")
          .in("id", authorIds)
          .eq("kind", "builders")
          .eq("published", true)
          .eq("profile_consent", true);
        if (authors.error) return { items: [], failed: true };
        for (const profile of authors.data)
          authorProfiles.set(profile.id, {
            name: profile.name,
            username: profile.slug,
            image: cleanLinks(profile.links).Image || "",
          });
      }
      for (const { slug, author_id, ...row } of data) {
        const profile = author_id ? authorProfiles.get(author_id) : undefined;
        const index = counts.get(row.kind) ?? 0;
        counts.set(row.kind, index + 1);
        items.push({
          ...row,
          author:
            scope === "blog" &&
            (!usePublicationAuthors || (author_id && !profile))
              ? "Community member"
              : row.author,
          authorProfile: profile ?? null,
          index: index + (page?.offset ?? 0),
          date: row.date ?? "",
          links: cleanLinks(row.links),
          path: "/" + row.kind + "/" + slug,
        });
      }
      if (page || data.length < 500) break;
    }
    return { items, failed: false };
  },
);

export const lookupDetail = cache(async (path: string) => {
  const [kind, slug, ...rest] = path.split("/");
  if (
    rest.length ||
    !slug ||
    !["builders", "events", "projects", "blog"].includes(kind)
  )
    return { items: [], failed: false };
  const result = await catalog(kind, slug);
  if (kind !== "builders" || result.failed || result.items.length)
    return result;
  const server = database("submit"),
    db = database("read");
  if (!server || !db) return result;
  const alias = await server
    .from("builder_aliases")
    .select("builder_id")
    .eq("slug", slug)
    .maybeSingle();
  if (alias.error) return { items: [], failed: true };
  if (!alias.data) return result;
  const target = await db
    .from("community_content")
    .select("slug")
    .eq("kind", "builders")
    .eq("id", alias.data.builder_id)
    .eq("published", true)
    .eq("profile_consent", true)
    .maybeSingle();
  if (target.error) return { items: [], failed: true };
  return target.data ? catalog("builders", target.data.slug) : result;
});

export async function sitemapPaths(builders: boolean) {
  const db = database("read");
  if (!db) return process.env.SUPABASE_URL ? null : [];
  const paths: string[] = [];
  for (;;) {
    let query = db
      .from("community_content")
      .select("kind,slug")
      .eq("published", true)
      .order("id");
    query = builders
      ? query.eq("kind", "builders").eq("profile_consent", true)
      : query.in("kind", ["events", "blog", "projects"]);
    const { data, error } = await query.range(paths.length, paths.length + 499);
    if (error) return null;
    for (const row of data) paths.push("/" + row.kind + "/" + row.slug);
    if (data.length < 500) return paths;
  }
}

function pattern(text: string) {
  return JSON.stringify("%" + text.replace(/[\\%_*]/g, "\\$&") + "%");
}
export async function publicIndex(term: string) {
  const db = database("read");
  if (!db) return process.env.SUPABASE_URL ? null : [];
  const query = db
    .from("community_content")
    .select("kind,name,slug,tag")
    .in("kind", ["events", "blog", "projects", "builders"])
    .eq("published", true)
    .or("kind.neq.builders,profile_consent.eq.true")
    .order("id");
  // Quote PostgREST values separately from SQL LIKE pattern escaping.
  const value = pattern(term);
  const handle = pattern(term.replace(/^@/, ""));
  const { data, error } = await query
    .or(
      `name.ilike.${value},tag.ilike.${value},and(kind.eq.builders,slug.ilike.${handle})`,
    )
    .limit(25);
  if (error) return null;
  return data.map(({ kind, name, slug, tag }) => ({
    name,
    tag,
    path: "/" + kind + "/" + slug,
  }));
}
