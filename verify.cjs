const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ channel: "chrome" }),
    p = await b.newPage();
  try {
    p.on("pageerror", console.error);
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 120));
    });
    for (const width of [1440, 360, 390, 768, 1024, 1920]) {
      await p.setViewportSize({ width, height: width > 1200 ? 900 : 820 });
      await p.goto("http://127.0.0.1:3110", { waitUntil: "networkidle" });
      console.log(
        width,
        await p.evaluate(() => document.documentElement.scrollWidth),
      );
      if ([1440, 360].includes(width))
        await p.screenshot({ path: width + ".jpg", quality: 75 });
    }
    await p.keyboard.press("Control+k");
    await p.locator("dialog[open] input").fill("Events");
    await p.locator("dialog[open] a").first().click();
    await p.waitForURL("**/events");
    await p.getByText("No events announced yet.").waitFor();
    await p.goto("http://127.0.0.1:3110/join");
    for (const [k, v] of Object.entries({
      name: "Test User",
      email: "test@example.org",
      role: "Student",
      interests: "AI",
    }))
      await p.locator("[name=" + k + "]").fill(v);
    await p.locator("[name=consent]").check();
    await p.locator("form button").click();
    await p.getByText(/Nothing was saved/).waitFor({ timeout: 5000 });
    console.log("Offline OK");
  } finally {
    await b.close();
  }
})();




