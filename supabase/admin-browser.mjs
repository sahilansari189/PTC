import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(7000);
  const user = {
    id: "00000000-0000-4000-8000-000000000001",
    email: "test@example.invalid",
  };
  let row,
    allowed = false;
  await p.route("https://**/*", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    let json = {};
    if (path.endsWith("/token"))
      json = {
        access_token: "local-test",
        refresh_token: "local-test",
        token_type: "bearer",
        expires_in: 3600,
        user,
      };
    else if (path.endsWith("/content_admins"))
      json = allowed ? [{ user_id: user.id }] : [];
    else if (path.endsWith("/community_content")) {
      assert.ok(allowed);
      if (req.method() === "GET") json = [];
      else if (req.method() === "DELETE") {
        json = row;
        row = null;
      } else {
        row = { ...req.postDataJSON(), id: "1" };
        json = row;
      }
    }
    await route.fulfill({
      json,
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });

  let imagePath = "/api/media?key=events/" + crypto.randomUUID() + ".webp";
  let uploaded = false,
    cleaned = false;
  await p.route("**/api/media?**", async (route) => {
    const req = route.request();
    assert.equal(req.headers().authorization, "Bearer local-test");
    if (req.method() === "POST") {
      uploaded = true;
      return route.fulfill({ json: { image: imagePath } });
    }
    if (req.method() === "DELETE") {
      cleaned = true;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ path: "360.jpg", contentType: "image/jpeg" });
  });
  await p.goto("http://127.0.0.1:3110/admin");
  const button = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.getByLabel("Email").fill(user.email);
  await p.getByLabel("Password").fill("local-test");
  await button("Sign in →");
  await p.getByText("This account does not have content access.").waitFor();
  allowed = true;
  await button("Sign in →");
  await button("New entry");
  for (const [name, value] of Object.entries({
    name: "Test",
    tag: "test",
    body: "Testing",
    date: "2030-01-01",
  }))
    await p.locator("[name=" + name + "]").fill(value);

  await p.locator("input[type=file]").setInputFiles("360.jpg");
  await p.getByRole("img", { name: "Image preview" }).waitFor();
  await button("Save changes");
  await p.getByText("Draft saved.").first().waitFor();
  assert.equal(row.published, false);
  assert.ok(uploaded);
  assert.equal(row.links.Image, imagePath);
  await p.setViewportSize({ width: 360, height: 800 });
  await button("Edit");
  await p.getByRole("img", { name: "Image preview" }).waitFor();
  imagePath = "/api/media?key=events/" + crypto.randomUUID() + ".webp";
  await p.locator("input[type=file]").setInputFiles("1440.jpg");
  await p.getByLabel("Publish on the website").check();
  await button("Save changes");
  await p.getByText("Published.", { exact: true }).first().waitFor();
  assert.equal(row.published, true);
  assert.equal(row.links.Image, imagePath);
  assert.ok(cleaned);
  cleaned = false;
  p.once("dialog", (d) => d.accept());
  await button("Delete");
  await p.getByText("Entry deleted.").first().waitFor();
  assert.equal(row, null);
  assert.ok(cleaned);

  let approved = false;
  await p.route("**/api/submissions**", async (route) => {
    const req = route.request();
    assert.equal(req.headers().authorization, "Bearer local-test");
    if (req.method() === "POST") {
      assert.deepEqual(req.postDataJSON(), {
        id: user.id,
        decision: "approve",
      });
      approved = true;
      return route.fulfill({
        json: {
          profile: {
            id: user.id,
            kind: "builders",
            published: true,
            name: "Review test",
            tag: "Designer",
            slug: "review-test",
            body: "Design",
            links: {},
          },
        },
      });
    }
    return route.fulfill({
      json: {
        count: 1,
        rows: [
          {
            id: user.id,
            created_at: new Date().toISOString(),
            status: approved ? "Published" : "Pending",
            payload: {
              name: "Review test",
              role: "Designer",
              interests: "Design",
              public: true,
            },
          },
        ],
      },
    });
  });
  await button("Submissions");
  await p.locator("summary").click();
  p.once("dialog", (d) => d.accept());
  await button("Approve & publish");
  await p
    .locator("summary")
    .getByText(/Published/)
    .waitFor();
  await button("Builders 1");
  await p.getByRole("heading", { name: "Review test" }).waitFor();
  console.log("Approval interface passed");
  await button("Sign out");
  await p.getByLabel("Email").waitFor();
  console.log(
    "Access denial, create, edit, publish, delete and sign out passed",
  );
} finally {
  await browser.close();
}
