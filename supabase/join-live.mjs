import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { builderId, review } from "../app/api/submissions/review.ts";
import assert from "node:assert/strict";
import sharp from "sharp";
if (process.argv[2] !== "--temporary-live-test")
  throw Error("Explicit live test flag required");
const origin = "http://127.0.0.1:3110",
  url = process.env.SUPABASE_URL;
const db = createClient(url, process.env.SUPABASE_SECRET_KEY),
  anon = createClient(url, process.env.SUPABASE_PUBLISHABLE_KEY);
const token = crypto
  .randomUUID()
  .slice(0, 6)
  .replace(/[0-9]/g, (n) => String.fromCharCode(97 + Number(n)));
const fields = {
  name: "Temporary PTC check " + token,
  role: "Upload verification",
  interests: "Test only",
  email: "ptc-" + token + "@example.invalid",
  phone: "0000001234",
  github: "https://github.com/ptc-check-" + token,
  linkedin: "https://www.linkedin.com/in/ptc-check-" + token,
};
console.log("Temporary marker", token);
function ok(r) {
  if (r.error) throw Error(r.error.message);
  return r.data;
}
const find = async () =>
  ok(
    await db
      .from("applications")
      .select("id,payload")
      .eq("payload->>email", fields.email)
      .eq("payload->>name", fields.name)
      .maybeSingle(),
  );
assert.equal(await find(), null);
const browser = await chromium.launch({ channel: "chrome" });
let app, profile;
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(15000);
  await p.goto(origin + "/join", { waitUntil: "networkidle" });
  await p.locator("input[type=file]").setInputFiles("360.jpg");
  await p.getByRole("img", { name: "Profile picture preview" }).waitFor();
  for (const [key, value] of Object.entries(fields))
    await p.locator("[name=" + key + "]").fill(value);
  for (const k of ["consent", "public", "showEmail"])
    await p.locator("[name=" + k + "]").check();
  const sent = p.waitForResponse((r) => r.url() === origin + "/api/apply");
  await p.getByRole("button", { name: /Count Me In/ }).click();
  assert.equal((await sent).status(), 201);
  await p.getByText(/Registration saved/).waitFor();
  app = await find();
  assert.equal(app.payload.phone, fields.phone);
  assert.equal(app.payload.showEmail, true);
  const photo = origin + app.payload.photo;
  assert.equal((await fetch(photo)).status, 404);
  assert.equal(
    ok(
      await anon
        .from("community_content")
        .select("id")
        .eq("id", builderId(app.id)),
    ).length,
    0,
  );
  console.log(
    "Live form, private registration and hidden pending photo passed",
  );
  profile = await review(db, app.id, "approve");
  const publicRow = ok(
    await anon
      .from("community_content")
      .select("*")
      .eq("id", profile.id)
      .single(),
  );
  assert.ok(!JSON.stringify(publicRow).includes(fields.phone));
  assert.equal(publicRow.links.Image, app.payload.photo);
  const visitor = await browser.newPage();
  for (const path of ["/builders", "/builders/" + profile.slug]) {
    const response = await visitor.goto(origin + path, {
      waitUntil: "networkidle",
    });
    assert.equal(response.status(), 200);
    assert.ok(!(await response.text()).includes(fields.phone));
    assert.ok(!(await visitor.content()).includes(fields.phone));
    const card = visitor.locator("article").filter({ hasText: fields.name });
    for (const href of [
      "mailto:" + fields.email,
      fields.github,
      fields.linkedin,
    ])
      assert.ok(await card.locator('a[href="' + href + '"]').isVisible());
    assert.ok((await card.innerText()).includes(fields.email));
    const avatar = card.getByRole("img", { name: fields.name });
    assert.ok(await avatar.isVisible());
    assert.ok(
      await avatar.evaluate((el) =>
        getComputedStyle(el).backgroundImage.includes(
          "/api/media?key=builders/",
        ),
      ),
    );
    const stats = await sharp(await avatar.screenshot()).stats();
    assert.ok(stats.channels[0].stdev > 15);
    console.log(
      path,
      "rendered avatar, email, GitHub, LinkedIn and private WhatsApp passed",
    );
  }
  const image = await fetch(photo);
  assert.equal(image.status, 200);
  assert.equal(
    (await sharp(Buffer.from(await image.arrayBuffer())).metadata()).format,
    "webp",
  );
} finally {
  await browser.close();
  app ??= await find();
  if (app) {
    const id = builderId(app.id),
      key = app.payload.photo.split("key=")[1];
    assert.match(key, /^builders\/[a-f0-9-]{36}\.webp$/);
    console.log("Removing", key);
    ok(
      await db
        .from("community_content")
        .delete()
        .eq("id", id)
        .eq("name", fields.name),
    );
    assert.equal(
      ok(await db.from("community_content").select("id").eq("id", id)).length,
      0,
    );
    ok(await db.storage.from("ptc-media").remove([key]));
    assert.equal(
      ok(
        await db.storage
          .from("ptc-media")
          .list("builders", { search: key.split("/")[1] }),
      ).length,
      0,
    );
    ok(
      await db
        .from("applications")
        .delete()
        .eq("id", app.id)
        .eq("payload->>email", fields.email),
    );
    assert.equal(await find(), null);
    const response = await fetch(origin + "/builders");
    assert.equal(response.status, 200);
    assert.ok(!(await response.text()).includes(fields.email));
    assert.equal((await fetch(origin + app.payload.photo)).status, 404);
    console.log(
      "Verified removal of profile, photo, registration and public listing",
    );
  }
}
