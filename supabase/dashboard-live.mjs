import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { builderId, review } from "../app/api/submissions/review.ts";
if (process.argv[2] !== "--temporary-live-test")
  throw Error("Live test flag required");
const url = process.env.SUPABASE_URL,
  db = createClient(url, process.env.SUPABASE_SECRET_KEY),
  admin = db.auth.admin;
const origin = "http://127.0.0.1:3110",
  id = crypto.randomUUID(),
  bid = builderId(id),
  email = "dashboard-" + id + "@example.com",
  password = crypto.randomUUID() + "Ab1!",
  phone = "0000001234";
const accounts = [];
const ok = (r) => {
  if (r.error) throw Error(r.error.code || "Database error");
  return r.data;
};
async function account(address) {
  const { user } = ok(
    await admin.createUser({ email: address, password, email_confirm: true }),
  );
  accounts.push(user);
}
const get = async () =>
  ok(
    await db.from("community_content").select("*").eq("id", bid).maybeSingle(),
  );
const browser = await chromium.launch({ channel: "chrome" });
let stage = "setup";
try {
  assert.equal((await fetch(origin + "/api/member")).status, 401);
  ok(
    await db
      .from("applications")
      .insert({
        id,
        payload: {
          type: "join",
          public: true,
          name: "Temporary dashboard check",
          role: "Test",
          interests: "Temporary verification only",
          phone,
          email: email.toUpperCase(),
          consent: true,
        },
      }),
  );
  await account(email);
  await account("other-" + email);
  stage = "isolation";
  const anon = createClient(url, process.env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { session } = ok(
    await anon.auth.signInWithPassword({ email: "other-" + email, password }),
  );
  const headers = { Authorization: "Bearer " + session.access_token };
  const profile = await review(db, id, "approve");
  const other = await fetch(origin + "/api/member", { headers });
  assert.equal((await other.json()).status, "unregistered");
  assert.equal(
    (
      await fetch(origin + "/api/member", {
        method: "POST",
        headers,
        body: new FormData(),
      })
    ).status,
    403,
  );
  console.log("Anonymous and unrelated member blocked");
  stage = "login";
  const p = await browser.newPage({ viewport: { width: 390, height: 860 } });
  p.setDefaultTimeout(12000);
  await p.goto(origin + "/", { waitUntil: "networkidle" });
  const click = async (name) =>
    p.getByRole("button", { name, exact: true }).click();
  await click("Log in");
  const d = p.getByRole("dialog");
  await d.getByLabel("Email").fill(email);
  await d.locator("input[name=password]").fill(password);
  await d.getByRole("button", { name: "Log in", exact: true }).click();
  await d.waitFor({ state: "hidden" });
  await click("Account");
  await d.getByText("My dashboard").click();
  stage = "dashboard";
  await p.getByLabel("Display name").waitFor();
  assert.ok(!(await p.content()).includes(phone));
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  stage = "photo and profile save";
  await p.locator("input[type=file]").setInputFiles("360.jpg");
  await p.getByLabel("Display name").fill("Temporary dashboard verification");
  await p.getByLabel("GitHub").fill("https://github.com/ptc-check");
  await p.getByLabel("LinkedIn").fill("https://www.linkedin.com/in/ptc-check");
  await p.getByLabel("Open to collaboration").check();
  const response = p.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/api/member"),
  );
  await click("Save changes");
  assert.equal((await response).status(), 200);
  await p.getByText("Your public profile has been updated.").waitFor();
  const saved = await get();
  assert.ok(
    saved.open &&
      saved.links.Image &&
      saved.links.GitHub &&
      saved.links.LinkedIn,
  );
  assert.ok(
    !JSON.stringify(saved).includes(phone) &&
      !JSON.stringify(saved).includes(email),
  );
  const html = await (await fetch(origin + "/builders/" + profile.slug)).text();
  assert.ok(
    html.includes(saved.links.Image) &&
      html.includes(saved.links.GitHub) &&
      html.includes(saved.links.LinkedIn) &&
      !html.includes(phone),
  );
  assert.equal((await fetch(origin + saved.links.Image)).status, 200);
  console.log(
    "Mobile verified email match, edits, upload, public links and privacy passed",
  );
} catch (e) {
  console.error(stage, e.name, e.stack?.match(/dashboard-live.mjs:\d+/g));
  process.exitCode = 1;
} finally {
  await browser.close();
  const current = await get();
  ok(
    await db
      .from("community_content")
      .delete()
      .eq("id", bid)
      .eq("kind", "builders"),
  );
  if (current?.links.Image) {
    const key = current.links.Image.split("=")[1];
    assert.match(key, /^builders\/[a-f0-9-]{36}\.webp$/);
    const storage = db.storage.from("ptc-media");
    ok(await storage.remove([key]));
    assert.equal(
      ok(await storage.list("builders", { search: key.split("/")[1] })).length,
      0,
    );
  }
  ok(
    await db
      .from("applications")
      .delete()
      .eq("id", id)
      .eq("payload->>email", email.toUpperCase()),
  );
  for (const u of accounts) {
    assert.ok([email, "other-" + email].includes(u.email));
    ok(await admin.deleteUser(u.id));
    assert.equal((await admin.getUserById(u.id)).error?.status, 404);
  }
  assert.equal(await get(), null);
  assert.equal(
    ok(await db.from("applications").select("id").eq("id", id)).length,
    0,
  );
  console.log(
    "Verified cleanup of test accounts, registration, profile and any attached photo",
  );
}
