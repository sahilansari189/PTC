import { exercisePages, syntheticCatalog } from "../tests/local-browser.mjs";
import sharp from "sharp";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { builderId, review } from "../app/api/submissions/review.ts";
import { createClient } from "@supabase/supabase-js";
const origin = "http://127.0.0.1:3227",
  url = "http://127.0.0.1:3228";
const verifiedMember = crypto.randomUUID();
const joinEmail = "join@example.org";
const fixtureSession = "local-verified-fixture";
let payload, image, profile, recovery, uncertain, budgetDenied, submissionCode;
let storageDeletes = 0;
let legacyPublicationSchema = false;
const catalog = await syntheticCatalog();
const mock = createServer(async (req, res) => {
  const parts = [];
  for await (const part of req) parts.push(part);
  const body = Buffer.concat(parts);
  const path = req.url.split("?")[0];
  res.setHeader("Content-Type", "application/json");
  if(path.endsWith("/rpc/home_boards") || path.endsWith("/rpc/board_page")){
    return res.end(JSON.stringify(await catalog.rpc(path,JSON.parse(body.toString()||"{}"))));
  }
  if (path === "/auth/v1/user") {
    if (req.headers.authorization !== "Bearer " + fixtureSession) {
      res.statusCode = 401;
      return res.end(JSON.stringify({ message: "Fixture requires a session" }));
    }
    return res.end(JSON.stringify({ id: verifiedMember, email: joinEmail, email_confirmed_at: "2026-12-18T00:00:00Z" }));
  }
  if (path.endsWith("/rpc/reserve_form_source")) return res.end("true");
  if (path.endsWith("/rpc/reserve_write_budget")) return res.end(budgetDenied ? "false" : "true");
  if (path.endsWith("/rpc/review_membership")) {
    const input = JSON.parse(body);
    assert.equal(input.actor, process.env.INBOX_ADMIN_ID);
    profile = { ...input.candidate, id: builderId(input.registration), kind: "builders",
      name: payload.name, tag: payload.role, body: payload.interests, published: true, profile_consent: true };
    return res.end(JSON.stringify(profile));
  }
  if (path.endsWith("/media_reconciliation")) {
    recovery = JSON.parse(body);
    return res.end("");
  }
  if (path.startsWith("/storage/")) {
    if (req.method === "DELETE") storageDeletes++;
    if (req.method === "POST") {
      image = body;
      return res.end("{}");
    }
    res.setHeader("Content-Type", "image/webp");
    return res.end(image);
  }
  if (path.endsWith("/applications")) {
    if (req.method === "POST") {
      if (submissionCode) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ code: submissionCode, message: "Fixture rejection" }));
      }
      if (uncertain) {
        res.statusCode = 503;
        return res.end(JSON.stringify({ message: "fixture unavailable" }));
      }
      payload = JSON.parse(body).payload;
      return res.end("");
    }
    if (uncertain) return res.end("[]");
    return res.end(JSON.stringify([{ payload }]));
  }
  if (path.endsWith("/blog_tags")) {
    if (catalog.respond(req,res)) return;
    return res.end("[]");
  }
  if (path.endsWith("/community_content")) {
    const params = new URL(req.url, url).searchParams;
    const fields = params.get("select")?.split(",");
    if (legacyPublicationSchema && fields?.includes("author_id")) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ code: "42703", message: "column community_content.author_id does not exist" }));
    }
    if (legacyPublicationSchema && params.get("kind") === "eq.blog") {
      assert.equal(params.get("published"), "eq.true");
      return res.end(JSON.stringify([{ kind: "blog", slug: "old-post", name: "Legacy public post",
        tag: "Article", date: "2026-12-01", author: "Unverified legacy byline", body: "A public legacy article.", links: {} }]));
    }
    if (req.method === "POST") {
      profile = JSON.parse(body);
      return res.end(JSON.stringify(profile));
    }
    if (catalog.respond(req, res)) return;
    return res.end(JSON.stringify(profile ? [profile] : []));
  }
  res.writeHead(404);
  res.end();
});
await new Promise((resolve) => mock.listen(3228, "127.0.0.1", resolve));
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3227"],
  {
    windowsHide: true,
    env: {
      ...process.env,
      SITE_URL: origin,
      SITEMAP_CACHE_SECONDS: "3",
      SUPABASE_URL: url,
      SUPABASE_SECRET_KEY: "local-only",
      SUPABASE_PUBLISHABLE_KEY: "local-only",
    },
  },
);
let browser;
async function verifyListings() {
  legacyPublicationSchema = true;
  for (const path of ["/", "/events", "/builders"]) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200, path);
    assert.doesNotMatch(await response.text(), /Community listings are temporarily unavailable/, path);
  }
  for (const path of ["/blog", "/blog/old-post"]) {
    const response = await fetch(origin + path);
    const html = await response.text();
    assert.equal(response.status, 200, path);
    assert.match(html, /Legacy public post/, path);
    assert.match(html, /Community member/, path);
    assert.doesNotMatch(html, /Unverified legacy byline|Community (listings are|content is) temporarily unavailable/, path);
  }
  legacyPublicationSchema = false;
  console.log("Guest boards and public blog stay available without the publication author column");
}

async function verifyBrowser() {
  browser = await chromium.launch(process.env.PTC_TEST_CHROMIUM
    ? { executablePath: process.env.PTC_TEST_CHROMIUM }
    : { channel: "chrome" });
  const p = await browser.newPage({ viewport: { width: 390, height: 840 } });
  p.setDefaultTimeout(6000);
  await p.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort(),
  );
  for (const [path, method, status] of [
    ["member", "GET", 401], ["member", "POST", 401],
    ["articles", "GET", 401], ["articles", "PATCH", 401],
    ["submissions", "GET", 403], ["submissions", "POST", 403],
    ["media", "POST", 403], ["media", "DELETE", 403],
    ["blog?offset=-1", "GET", 400], ["search?q=" + "a".repeat(101), "GET", 400],
    ["apply", "POST", 415], ["boards", "POST", 415],
  ]) {
    const response = await fetch(origin + "/api/" + path, { method });
    assert.equal(response.status, status, method + " " + path);
  }
  console.log("Local signed-out states and API input contracts passed");
  await catalog.run(origin, p);
  await exercisePages(p, origin);
  await p.goto(origin + "/", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Search", exact: true }).click();
  await p
    .getByRole("dialog", { name: "Search community" })
    .getByRole("link", { name: /events/i })
    .first()
    .waitFor();
  await p.keyboard.press("Escape");
  await p.goto(origin + "/contact", { waitUntil: "networkidle" });
  await p.locator('[name="name"]').fill("Local Test");
  await p.locator('[name="email"]').fill("contact@example.invalid");
  await p.locator('[name="interests"]').fill("Privacy request");
  assert.equal(await p.locator('[name="consent"],[name="role"]').count(), 0);
  await p.getByRole("button", { name: /Send/ }).click();
  await p.getByText("Thank you. Eligible submissions will be reviewed.").waitFor();
  assert.deepEqual(Object.keys(payload).sort(), [
    "email",
    "interests",
    "name",
    "type",
  ]);
  for (const width of [320, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 840 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
      "Contact overflow at " + width,
    );
  }
  await p.setViewportSize({ width: 390, height: 840 });
  await p.goto(origin + "/join", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Sign in or create an account" }).waitFor();
  assert.equal(await p.locator('input[type=file]').count(), 0);
  await verifyFormApi(p);
}

async function verifyFormApi(p) {
  const contactRequest = (data) => fetch(origin + "/api/apply", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const contact = { type:"contact", name:"Local Test", email:"contact@example.invalid", interests:"Privacy request" };
  assert.equal((await contactRequest(contact)).status,201);
  assert.equal((await contactRequest({...contact, unexpected:true})).status,400);
  budgetDenied = true;
  assert.equal((await contactRequest(contact)).status,429);
  budgetDenied = false;
  for (const code of ["PT409","PT429"]) {
    submissionCode = code;
    const response = await contactRequest(contact);
    assert.equal(response.status,201);
    assert.equal(await response.text(),"");
  }
  submissionCode = undefined;
  const fixtureImage = await sharp({
    create: { width: 360, height: 360, channels: 3, background: "#345" },
  }).jpeg().toBuffer();
  const fields = {
    name: "Local Test",
    role: "Designer",
    email: joinEmail,
    phone: "9876543210",
    interests: "Art",
    github: "https://github.com/example",
    linkedin: "https://www.linkedin.com/in/example",
  };
  const form = new FormData();
  form.set("payload", JSON.stringify({ ...fields, type:"join", consent:true, public:true,
    volunteer:false, speaker:false, showEmail:true }));
  form.set("photo", new Blob([fixtureImage], { type:"image/jpeg" }), "local.jpg");
  const joined = await fetch(origin + "/api/apply", {
    method:"POST", headers:{ Authorization:"Bearer " + fixtureSession }, body:form,
  });
  assert.equal(joined.status, 201);
  assert.equal(payload.verified_member, verifiedMember);
  assert.equal(payload.email, joinEmail);
  assert.equal(image.subarray(8, 12).toString(), "WEBP");
  assert.equal((await fetch(origin + payload.photo)).status, 404);
  process.env.INBOX_ADMIN_ID = crypto.randomUUID();
  const client = createClient(url, "local-only");
  const id = crypto.randomUUID();
  await review(client, id, "approve");
  assert.equal(profile.links.Image, payload.photo);
  assert.equal(profile.links.GitHub, fields.github);
  assert.equal(profile.links.LinkedIn, fields.linkedin);
  assert.equal(profile.links.Email, "mailto:" + fields.email);
  assert.ok(!JSON.stringify(profile).includes(fields.phone));
  const index = await (await fetch(origin + "/api/search?q=@" + profile.slug)).json();
  assert.deepEqual(Object.keys(index[0]).sort(), ["name", "path", "tag"]);
  assert.ok(
    (await (await fetch(origin + "/sitemap.xml")).text()).includes(
      origin + "/builders/" + profile.slug,
    ),
  );
  if (p) {
    await p.goto(origin + "/builders/" + profile.slug, {
      waitUntil: "networkidle",
    });
    for (const href of [fields.github, fields.linkedin, "mailto:" + fields.email])
      await p.locator('a[href="' + href + '"]').waitFor();
    assert.ok(!(await p.content()).includes(fields.phone));
  }
  assert.equal((await fetch(origin + payload.photo)).status, 200);
  profile = null;
  payload.showEmail = false;
  await review(client, id, "approve");
  assert.ok(!JSON.stringify(profile).includes(fields.email));
  uncertain = true;
  const upload = new FormData();
  upload.set(
    "payload",
    JSON.stringify({
      ...fields,
      type: "join",
      consent: true,
      public: true,
      volunteer: false,
      speaker: false,
    }),
  );
  upload.set("photo", new Blob([image], { type: "image/webp" }), "local.webp");
  const failed = await fetch(origin + "/api/apply", {
    method: "POST",
    headers: { Authorization: "Bearer " + fixtureSession },
    body: upload,
  });
  assert.equal(failed.status, 503);
  assert.ok(recovery.application_id);
  assert.equal(recovery.object_keys.length, 1);
  assert.equal(storageDeletes, 0);
  console.log("Uncertain submission retained for reconciliation");
  console.log(
    "Photo, draft access, approval, public links, private phone and hidden email passed",
  );
}

try {
  for (let n = 0; n < 20; n++) {
    try {
      await fetch(origin + "/join");
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  await verifyListings();
  if (process.argv.includes("--forms-api-only")) await verifyFormApi();
  else if (!process.argv.includes("--listings-only")) await verifyBrowser();
} finally {
  await browser?.close();
  child.kill();
  mock.closeAllConnections();
  mock.close();
  await catalog.close();
}
