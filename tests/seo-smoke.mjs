import assert from "node:assert/strict";

const base = new URL(process.argv[2] || "http://localhost:3000");
const canonical = new URL(process.env.SEO_CANONICAL_ORIGIN || base.origin);
const preview = process.argv.includes("--preview");
async function get(path) {
  const res = await fetch(new URL(path, base), { redirect: "manual" });
  const body = await res.text();
  assert.equal(res.status, 200, path);
  return { res, body };
}

const robots = await get("/robots.txt");
assert.match(robots.res.headers.get("content-type") || "", /^text\/plain\b/i);
if (preview) {
  assert.match(robots.body, /^Disallow: \/\s*$/m);
  assert.doesNotMatch(robots.body, /^Sitemap:/m);
} else {
  assert.match(robots.body, /^Allow: \/\s*$/m);
  assert.ok(robots.body.includes("Sitemap: " + new URL("/sitemap.xml", canonical)));
}
const sitemap = await get("/sitemap.xml");
const urls = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]);
if (preview) assert.deepEqual(urls, []);
else {
  assert.equal(new Set(urls).size, urls.length);
  assert.ok(urls.includes(new URL("/terms", canonical).href));
  assert.ok(urls.every((url) => new URL(url).origin === canonical.origin));
  assert.ok(!urls.some((url) => /^\/(dashboard|admin|terms-and-conditions)(\/|$)/.test(new URL(url).pathname)));
}

const terms = await get("/terms");
assert.match(terms.body, /<h1[^>]*>Terms and Conditions<\/h1>/);
assert.match(terms.body, /href="\/privacy"/);
assert.match(terms.body, /href="\/contact"/);
assert.ok(terms.body.includes('rel="canonical" href="' + new URL("/terms", canonical) + '"'));
const alias = await fetch(new URL("/terms-and-conditions", base), { redirect: "manual" });
assert.equal(alias.status, 308);
assert.equal(new URL(alias.headers.get("location"), base).pathname, "/terms");

for (const path of ["/", "/blog", "/events", "/builders", "/join", "/privacy", "/terms"]) {
  const { res, body } = await get(path);
  const title = body.match(/<title>([^<]+)<\/title>/)?.[1];
  assert.ok(title, path);
  assert.ok(body.includes('property="og:title" content="' + title + '"'), path + " share title");
  if (path === "/") assert.match(body, /href="\/terms"/, "footer Terms link");
  assert.match(body, /<meta name="description" content="[^"]+"/, path);
  assert.equal((body.match(/rel="canonical"/g) || []).length, 1, path);
  if (preview) assert.match(res.headers.get("x-robots-tag") || "", /noindex/i, path);
  else assert.doesNotMatch(res.headers.get("x-robots-tag") || "", /noindex/i, path);
}
for (const path of ["/dashboard", "/admin"]) {
  const { body } = await get(path);
  assert.match(body, /<meta name="robots" content="noindex, nofollow"/, path);
}
console.log("SEO smoke passed:", preview ? "preview" : "production-mode");
