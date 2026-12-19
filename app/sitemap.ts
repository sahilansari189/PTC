import type { MetadataRoute } from "next";
import { siteUrl } from "./site-url";
import { sitemapPaths } from "./database";
export const dynamic = "force-dynamic";
import { pages } from "./data";
// Share in-flight catalogue reads within a warm worker. Never cache builder URLs.
const ttl =
  Math.min(60, Math.max(1, Number(process.env.SITEMAP_CACHE_SECONDS) || 60)) *
  1000;
let cached: { paths: string[]; expires: number } | undefined;
let pending: ReturnType<typeof sitemapPaths> | undefined;

async function catalogue() {
  if (cached && cached.expires > Date.now()) return cached.paths;
  if (!pending) {
    pending = sitemapPaths(false)
      .then((paths) => {
        if (paths) cached = { paths, expires: Date.now() + ttl };
        return paths;
      })
      .finally(() => {
        pending = undefined;
      });
  }
  return pending;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (process.env.VERCEL_ENV === "preview") return [];
  const [detail, builders] = await Promise.all([
    catalogue(),
    sitemapPaths(true),
  ]);
  if (!detail || !builders) throw Error("Sitemap unavailable");
  const origin = siteUrl();
  return Array.from(new Set([...pages.map((p) => "/" + p), ...detail, ...builders]),
    (path) => ({ url: origin + path }),
  );
}
