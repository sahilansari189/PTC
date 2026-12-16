import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { review } from "../app/api/submissions/review.ts";
import { createClient } from "@supabase/supabase-js";
const origin = "http://127.0.0.1:3227",
  url = "http://127.0.0.1:3228";
let payload, image, profile;
const mock = createServer(async (req, res) => {
  const parts = [];
  for await (const part of req) parts.push(part);
  const body = Buffer.concat(parts);
  const path = req.url.split("?")[0];
  res.setHeader("Content-Type", "application/json");
  if (path.startsWith("/storage/")) {
    if (req.method === "POST") {
      image = body;
      return res.end("{}");
    }
    res.setHeader("Content-Type", "image/webp");
    return res.end(image);
  }
  if (path.endsWith("/applications")) {
    if (req.method === "POST") {
      payload = JSON.parse(body).payload;
      return res.end("");
    }
    return res.end(JSON.stringify([{ payload }]));
  }
  if (path.endsWith("/community_content")) {
    if (req.method === "POST") {
      profile = JSON.parse(body);
      return res.end(JSON.stringify(profile));
    }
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
      SUPABASE_URL: url,
      SUPABASE_SECRET_KEY: "local-only",
      SUPABASE_PUBLISHABLE_KEY: "local-only",
    },
  },
);
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const p = await browser.newPage({ viewport: { width: 390, height: 840 } });
  p.setDefaultTimeout(6000);
  for (let n = 0; n < 20; n++) {
    try {
      await fetch(origin + "/join");
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  await p.goto(origin + "/join", { waitUntil: "networkidle" });
  await p.locator("input[type=file]").setInputFiles("360.jpg");
  await p.getByRole("img", { name: "Profile picture preview" }).waitFor();
  const fields = {
    name: "Local Test",
    role: "Designer",
    email: "join@example.org",
    phone: "9876543210",
    interests: "Art",
    github: "https://github.com/example",
    linkedin: "https://www.linkedin.com/in/example",
  };
  for (const [k, v] of Object.entries(fields))
    await p.locator("[name=" + k + "]").fill(v);
  for (const k of ["consent", "public", "showEmail"])
    await p.locator("[name=" + k + "]").check();
  await p.getByRole("button", { name: /Count Me In/ }).click();
  await p.getByText(/Registration saved/).waitFor();
  assert.equal(image.subarray(8, 12).toString(), "WEBP");
  assert.equal((await fetch(origin + payload.photo)).status, 404);
  const client = createClient(url, "local-only");
  const id = crypto.randomUUID();
  await review(client, id, "approve");
  assert.equal(profile.links.Image, payload.photo);
  assert.equal(profile.links.GitHub, fields.github);
  assert.equal(profile.links.LinkedIn, fields.linkedin);
  assert.equal(profile.links.Email, "mailto:" + fields.email);
  assert.ok(!JSON.stringify(profile).includes(fields.phone));
  await p.goto(origin + "/builders/" + profile.slug, {
    waitUntil: "networkidle",
  });
  for (const href of [fields.github, fields.linkedin, "mailto:" + fields.email])
    await p.locator('a[href="' + href + '"]').waitFor();
  assert.ok(!(await p.content()).includes(fields.phone));
  assert.equal((await fetch(origin + payload.photo)).status, 200);
  profile = null;
  payload.showEmail = false;
  await review(client, id, "approve");
  assert.ok(!JSON.stringify(profile).includes(fields.email));
  console.log(
    "Photo, draft access, approval, public links, private phone and hidden email passed",
  );
} finally {
  await browser?.close();
  child.kill();
  mock.closeAllConnections();
  mock.close();
}
