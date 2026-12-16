import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  const email = "test@example.invalid",
    user = { id: crypto.randomUUID(), email };
  const calls = [];
  let google = false;
  await p.route("https://**/auth/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.split("/").pop();

    if (path === "settings")
      return route.fulfill({
        json: { external: { google } },
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    if (path === "authorize") {
      const q = new URL(route.request().url()).searchParams;
      assert.equal(q.get("provider"), "google");
      assert.equal(q.get("redirect_to"), "http://127.0.0.1:3110/dashboard");
      return route.fulfill({
        status: 302,
        headers: {
          Location:
            q.get("redirect_to") +
            "#access_token=local-test&refresh_token=local-test&expires_in=3600&token_type=bearer",
        },
      });
    }
    const limited =
      ["signup", "recover"].includes(path) && !calls.includes(path);
    calls.push(path);
    if (limited)
      return route.fulfill({
        status: 429,
        json: {
          code: "over_email_send_rate_limit",
          msg: "email rate limit exceeded",
        },
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    await route.fulfill({
      json:
        path === "token"
          ? {
              access_token: "local-test",
              refresh_token: "local-test",
              expires_in: 3600,
              token_type: "bearer",
              user,
            }
          : path === "signup" || path === "user"
            ? user
            : {},
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await p.goto("http://127.0.0.1:3110/", { waitUntil: "networkidle" });
  const b = (scope, name) =>
    scope.getByRole("button", { name, exact: true }).click();
  const d = p.getByRole("dialog");
  for (const width of [360, 390, 768, 1024, 1121, 1251, 1440, 1920]) {
    await p.setViewportSize({ width, height: 820 });
    await b(p, "Log in");
    await d.waitFor();
    assert.ok(
      await d.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.keyboard.press("Escape");
  }
  await b(p, "Log in");

  await b(d, "Continue with Google");
  await d.getByText(/not enabled yet/).waitFor();
  google = true;
  await p.route("**/api/member", (route) =>
    route.fulfill({ json: { status: "unregistered" } }),
  );
  await b(d, "Continue with Google");
  await p.waitForURL("**/dashboard**");
  await p.getByText(/No registration matches/).waitFor();
  await b(p, "Account");
  await b(d, "Sign out");
  await p.goto("http://127.0.0.1:3110/", { waitUntil: "networkidle" });
  await b(p, "Log in");
  console.log(
    "Google fallback, OAuth redirect, dashboard callback and sign-out passed",
  );
  const fill = async () => {
    await d.getByLabel("Email").fill(email);
    await d.locator("input[name=password]").fill("local-only-123");
  };
  await b(d, "Create account");
  await fill();
  await b(d, "Create account");
  await d.getByText(/site reached its sending limit/).waitFor();
  await b(d, "Create account");
  await d.getByText(/Check your inbox/).waitFor();
  await b(d, "Forgot password?");
  await d.getByLabel("Email").fill(email);
  await b(d, "Send reset link");
  await d.getByText(/site reached its sending limit/).waitFor();
  await b(d, "Send reset link");
  await d.getByText(/If an account exists/).waitFor();
  await fill();
  await b(d, "Log in");
  await p.getByRole("button", { name: "Account" }).waitFor();
  await p.reload();
  await b(p, "Account");
  await d.getByText(email).waitFor();
  await b(d, "Sign out");
  await p.getByRole("button", { name: "Log in" }).waitFor();
  for (const action of ["token", "signup", "recover", "logout"])
    assert.ok(calls.includes(action));
  console.log(
    "Responsive login, signup, reset request, session persistence and logout passed",
  );
} finally {
  await browser.close();
}
