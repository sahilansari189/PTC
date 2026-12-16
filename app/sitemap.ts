import { catalog } from "./database";
export const dynamic = "force-dynamic";
import { pages, hasDetail } from "./data";
export default async function sitemap() {
  const detail = (await catalog()).items.filter(hasDetail);
  return [...pages.map((p) => "/" + p), ...detail.map((x) => x.path)].map(
    (p) => ({ url: (process.env.SITE_URL || "http://localhost:3000") + p }),
  );
}
