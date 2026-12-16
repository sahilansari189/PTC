import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import assert from "node:assert/strict";
if (process.argv[2] !== "--temporary-live-test")
  throw Error("Live test flag required");
const url = process.env.SUPABASE_URL,
  origin = "http://127.0.0.1:3110/";
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
}).auth.admin;
const email = "ptc-qa-" + crypto.randomUUID() + "@example.com";
const password = () => crypto.randomUUID() + "Az4!";
let id,
  browser,
  stage = "create";
function verify(r) {
  if (r.error) throw Error(r.error.code || "supabase_error");
  return r.data;
}
try {
  const old = password(),
    fresh = password();
  const signup = verify(
    await admin.generateLink({
      type: "signup",
      email,
      password: old,
      options: { redirectTo: origin },
    }),
  );
  id = signup.user.id;
  assert.ok(signup.user.email === email && !signup.user.email_confirmed_at);
  console.log("Created unconfirmed temporary member");
  browser = await chromium.launch({ channel: "chrome" });
  const p = await browser.newPage();
  p.on("response", (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith("/auth/")) console.log(u.pathname, r.status());
  });
  p.setDefaultTimeout(7500);
  const button = (name, scope = p) =>
    scope.getByRole("button", { name, exact: true }).click();
  const d = p.getByRole("dialog");
  async function follow(link) {
    const action = new URL(link.properties.action_link);
    assert.ok(action.origin === new URL(url).origin);
    const res = await fetch(action, { redirect: "manual" });
    const target = new URL(res.headers.get("location"));
    console.log(
      "Callback destination",
      target.origin,
      "matches preview",
      target.origin === new URL(origin).origin,
    );
    assert.ok(target.hash.includes("access_token="));
    await p.goto("about:blank");
    await p.goto(target.href, { waitUntil: "networkidle" });
  }
  async function logout() {
    if (!(await d.isVisible())) await button("Account");
    await d.getByText(email).waitFor();
    await button("Sign out", d);
    await d.waitFor({ state: "hidden" });
    await p.getByRole("button", { name: "Log in" }).waitFor();
    await p.reload({ waitUntil: "networkidle" });
    assert.ok(await p.getByRole("button", { name: "Log in" }).isVisible());
  }
  async function login(pass) {
    console.log("opening login");
    await button("Log in");
    await d.getByLabel("Email").fill(email);
    await d.locator("input[name=password]").fill(pass);
    console.log("submitting");
    await button("Log in", d);
    await d.waitFor({ state: "hidden" });
    await p.getByRole("button", { name: "Account" }).waitFor();
  }
  stage = "confirm";
  await follow(signup);
  assert.ok(verify(await admin.getUserById(id)).user.email_confirmed_at);
  console.log("Confirmed via live verification link");
  stage = "logout";
  await logout();
  stage = "login";
  await login(old);
  await p.reload({ waitUntil: "networkidle" });
  await logout();
  console.log("Login, persistence and logout passed");
  stage = "recovery";
  const recovery = verify(
    await admin.generateLink({
      type: "recovery",
      email,
      options: { redirectTo: origin },
    }),
  );
  await follow(recovery);
  await d.locator("input[name=password]").fill(fresh);
  await button("Update password", d);
  await d.getByText("Password updated.").waitFor();
  await logout();
  await login(fresh);
  await logout();
  console.log(
    "Live recovery, password update, new password login and logout passed",
  );
} catch (error) {
  console.log(error.stack?.match(/auth-live.mjs:\d+:\d+/g));
  console.error(
    "Failure at",
    stage,
    /^[a-z_]+$/.test(error.message) ? error.message : error.name,
  );
  process.exitCode = 1;
} finally {
  if (id) {
    const record = verify(await admin.getUserById(id)).user;
    assert.ok(record.email === email && record.id === id);
    verify(await admin.deleteUser(id));
    const check = await admin.getUserById(id);
    assert.ok(
      check.error?.status === 404 || check.error?.code === "user_not_found",
    );
    console.log("Verified temporary user removed");
  }
  await browser?.close();
}
