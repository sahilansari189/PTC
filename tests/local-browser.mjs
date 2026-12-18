import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { pages } from "../app/data.ts";

export async function exercisePages(p, origin) {
  const failures = [];
  p.on("pageerror", (error) => failures.push(error.name));
  await p.emulateMedia({ reducedMotion: "reduce" });
  for (const page of [...pages, "dashboard"]) {
    const response = await p.goto(origin + "/" + page, { waitUntil: "load" });
    assert.equal(response.status(), 200, page);
    await p.locator("main").waitFor();
    assert.ok((await p.locator("main").innerText()).trim(), page);
    for (const width of [320, 390, 768, 1440]) {
      await p.setViewportSize({ width, height: 840 });
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (overflow > 1)
        failures.push(page + " overflow " + overflow + "px at " + width);
    }
  }
  await p.goto(origin + "/projects", { waitUntil: "networkidle" });
  const events = p.locator("summary").filter({ hasText: "Events" });
  await events.focus();
  await p.keyboard.press("Enter");
  await p.keyboard.press("Tab");
  assert.equal(
    await p.evaluate(() => document.activeElement.getAttribute("href")),
    "/events",
  );
  await p.keyboard.press("Escape");
  assert(
    await events.evaluate(
      (el) => document.activeElement === el && !el.parentElement.open,
    ),
  );
  await p.keyboard.press("Control+k");
  const dialog = p.getByRole("dialog", { name: "Search community" });
  await dialog.waitFor();
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert(await events.evaluate((el) => document.activeElement === el));
  assert.equal(
    await p.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) =>
            ["sketchPop", "cardRise", "headingRise"].includes(a.animationName),
          ).length,
    ),
    0,
  );
  await p.setViewportSize({ width: 390, height: 840 });
  await p.emulateMedia({ reducedMotion: "no-preference" });
  assert.deepEqual(failures, []);
  console.log(
    pages.length + 1,
    "routes at four widths, keyboard navigation and reduced motion passed",
  );
}

export async function syntheticCatalog() {
  const db = new PGlite();
  const migrate = async (file) =>
    db.exec(
      await readFile(
        new URL("../supabase/migrations/" + file, import.meta.url),
        "utf8",
      ),
    );
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;",
  );
  for (const file of ["202612150001_ptc.sql","202612150002_admin.sql","202612160001_directory.sql","202612170001_readiness.sql","202612170002_blog_tags.sql","202612170003_boards.sql","202612180001_membership.sql","202612180002_write_budgets.sql","202612180003_publication_authors.sql","202612180004_author_boards.sql","202612180005_owned_publications.sql","202612180006_verified_publication_review.sql"]) await migrate(file);
  let visibleBuilder = false;
  let size = 0,
    reads = 0;
  return {
    close: () => db.close(),
    async rpc(path, args) {
      if (!size)
        return path.endsWith("/home_boards") ? {} : { items: [], tags: [] };
      reads++;
      const result = path.endsWith("/home_boards")
        ? await db.query("select home_boards() as data")
        : await db.query("select board_page($1,$2,$3,$4,$5,$6) as data", [
            args.section,
            args.search_text,
            args.category,
            args.skip_rows,
            args.preview,
            args.device_paths,
          ]);
      return result.rows[0].data;
    },
    respond(req, res) {
      if (!size) return false;
      reads++;
      const params = new URL(req.url, "http://localhost").searchParams;
      const fields = params.get("select").split(",");
      if (fields.join() === "tag") {
        res.end(JSON.stringify([{ tag: "Article" }, { tag: "Special" }]));
        return true;
      }
      const filter = params.get("kind") || "";
      if (
        filter === "eq.builders" &&
        visibleBuilder &&
        params.get("profile_consent") === "eq.true" &&
        params.get("published") === "eq.true"
      ) {
        res.end(
          JSON.stringify([{ kind: "builders", slug: "temporary-member" }]),
        );
        return true;
      }
      const slug = params.get("slug");
      const start = Number(params.get("offset") || 0);
      const count = Number(params.get("limit") || 500);
      const matches = filter.includes("blog") ? size : 0;
      const rows = [];
      const term = params
        .getAll("or")
        .join("")
        .match(/name\.ilike\."%([^"]*)%"/)?.[1]
        ?.toLowerCase();
      let skipped = 0;
      for (let i = 0; i < matches && rows.length < count; i++) {
        if (slug && slug !== "eq.local-" + i) continue;
        const row = {
          kind: "blog",
          slug: "local-" + i,
          name: "Fixture " + i,
          tag: i === 99 ? "Special" : "Article",
          author: "Local",
          date: "2026-01-01",
          links: {},
          body: "Local article body. ".repeat(25),
        };
        if (params.has("tag") && params.get("tag") !== "eq." + row.tag)
          continue;
        if (term && !row.name.toLowerCase().includes(term)) continue;
        if (skipped++ < start) continue;
        rows.push(
          Object.fromEntries(fields.map((field) => [field, row[field]])),
        );
      }
      res.end(JSON.stringify(rows));
      return true;
    },
    async run(origin, page) {
      for (size of [100, 1000, 10000]) {
        await db.exec(`reset role;
          insert into community_content(kind,slug,name,tag,body,date,author,published,created_at)
          select 'blog','local-'||i,'Fixture '||i,case when i=99 then 'Special' else 'Article' end,
          repeat('Local article body. ',25),'2026-01-01','Local',true,'2026-01-01'::timestamp-i*interval '1 minute'
          from generate_series((select count(*)::integer from community_content),${size - 1}) i;
          set role anon;`);
        if (size > 100)
          await new Promise((resolve) => setTimeout(resolve, 3100));
        reads = 0;
        assert.deepEqual(
          await (await fetch(origin + "/api/search")).json(),
          [],
        );
        assert.equal(
          (await fetch(origin + "/api/search?q=" + "x".repeat(101))).status,
          400,
        );
        assert.equal(reads, 0);
        for (const path of [
          "/",
          "/blog",
          "/blog/local-0",
          "/api/search?q=Fixture",
          "/sitemap.xml",
        ]) {
          reads = 0;
          const start = performance.now();
          const response = await fetch(origin + path);
          const body = await response.text();
          assert.equal(response.status, 200);
          const elapsed = Math.round(performance.now() - start);
          if (path === "/" || path === "/blog") {
            assert(body.includes("Fixture 0"));
            assert((body.match(/<article\b/g)?.length ?? 0) <= 24);
            if (path === "/blog" || path === "/") {
              assert(reads <= 3);
              assert(!body.includes("Fixture 99"));
            }
          } else if (path.startsWith("/api/search")) {
            assert.equal(JSON.parse(body).length, 25);
            assert.equal(reads, 1);
          } else if (path === "/sitemap.xml")
            assert.equal(body.match(/\/blog\/local-/g)?.length, size);
          else {
            assert(body.includes("Fixture 0"));
            assert(!body.includes("Fixture 1"));
            assert(reads <= 3);
          }
          console.log(
            size,
            path,
            reads,
            "mock reads",
            Buffer.byteLength(body),
            "bytes",
            elapsed,
            "ms",
          );
          if (path === "/sitemap.xml") {
            reads = 0;
            const warm = await fetch(origin + path);
            assert.equal(await warm.text(), body);
            assert.equal(reads, 1);
            console.log(size, "warm sitemap", reads, "mock read");
            visibleBuilder = true;
            assert.match(
              await (await fetch(origin + path)).text(),
              /builders\/temporary-member/,
            );
            visibleBuilder = false;
            assert.equal(await (await fetch(origin + path)).text(), body);
            assert.equal(reads, 3);
          }
        }
        if (size === 100) {
          await page.goto(origin + "/", { waitUntil: "networkidle" });
          const feed = page.locator('[data-board="explore"]');
          assert.equal(await feed.locator("article").count(), 6);
          await feed.getByRole("button", { name: "Show more" }).click();
          await feed.locator("article").nth(11).waitFor({ state: "attached" });
          await feed.getByLabel("Search explore").fill("Fixture 99");
          await feed
            .getByText("Fixture 99", { exact: false })
            .first()
            .waitFor({ state: "attached" });
          await page.goto(origin + "/blog", { waitUntil: "networkidle" });
          const cards = page.locator('[data-board="blog"] article');
          assert.equal(await cards.count(), 24);
          await page.getByRole("button", { name: /Show more/ }).click();
          await cards.nth(47).waitFor();
          assert.equal(await cards.count(), 48);
          const input = page.getByLabel("Search blog", { exact: true });
          await input.fill("Fixture 99");
          await cards.first().waitFor();
          assert.equal(await cards.count(), 1);
          assert.match(await cards.innerText(), /Fixture 99/);
          await input.fill("");
          await cards.nth(23).waitFor();
          assert.equal(await cards.count(), 24);
          await page
            .getByRole("button", { name: "Special", exact: true })
            .click();
          await cards.first().waitFor();
          assert.match(await cards.innerText(), /Fixture 99/);
        }
      }
      await db.exec(`reset role;
        insert into community_content(kind,slug,name,tag,body,published,created_at,links)
        select 'gallery','photo-'||i,'Photo '||i,'Local','',true,now()-i*interval '1 minute',
        jsonb_build_object('Image','/api/media?key=gallery/00000000-0000-4000-8000-'||lpad(i::text,12,'0')||'.webp')
        from generate_series(1,25) i; set role anon;`);
      await page.route("**/api/media?key=gallery/**", (route) =>
        route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>',
        }),
      );
      await page.goto(origin + "/gallery", { waitUntil: "networkidle" });
      const photos = page.locator('[data-board="gallery"] article');
      assert.equal(await photos.count(), 24);
      await photos.last().locator("button").first().click();
      const dialog = page.getByRole("dialog", { name: "Gallery" });
      await dialog.getByRole("button", { name: "Next photo" }).click();
      await dialog.getByAltText("Photo 25").waitFor();
      await page.keyboard.press("Escape");
      console.log("Gallery navigation across pages passed");
      await db.exec(`reset role;
        insert into community_content(kind,slug,name,tag,body,published,profile_consent,open,links) values
        ('builders','pictured-builder','Asha Kumar','Full Stack Developer','Builds open source software.',true,true,true,
          '{"Image":"/api/media?key=builders/00000000-0000-4000-8000-000000000001.webp","GitHub":"https://github.com/example"}'),
        ('builders','missing-builder','A Rather Long Multi Word Name',repeat('Long engineering role ',12),repeat('Long builder description ',25),true,true,false,'{}'),
        ('builders','failed-builder','Neha Singh','','',true,true,false,
          '{"Image":"/api/media?key=builders/00000000-0000-4000-8000-000000000002.webp"}');
        set role anon;`);
      await page.route("**/api/media?key=builders/**", route => route.request().url().includes("000000000002")
        ? route.abort()
        : route.fulfill({status:200,contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'}));
      for (const width of [1440,768,390,320]) {
        await page.setViewportSize({width,height:840});
        await page.goto(origin+"/builders",{waitUntil:"networkidle"});
        const cards=page.locator('[data-board="builders"] .builderCard');
        assert.equal(await cards.count(),3);
        const avatars=cards.locator(".builderAvatar");
        for (const avatar of await avatars.all()) {
          const bounds=await avatar.evaluate(node=>({width:getComputedStyle(node).width,height:getComputedStyle(node).height}));
          assert.equal(bounds.width,"120px");
          assert.equal(bounds.height,"120px");
        }
        const fallback=cards.filter({hasText:"A Rather Long Multi Word Name"}).locator(".builderAvatar");
        assert.equal((await fallback.textContent()).trim(),"AR");
        const failed=cards.filter({hasText:"Neha Singh"}).locator(".builderAvatar");
        await failed.scrollIntoViewIfNeeded();
        await failed.getByText("NS").waitFor();
        assert.equal(await cards.filter({hasText:"Asha Kumar"}).getByRole("link",{name:"GitHub ↗"}).count(),1);
        assert.equal(await cards.filter({hasText:"A Rather Long Multi Word Name"}).locator(".builderSocials").count(),0);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
      }
      await db.exec("reset role; delete from community_content where kind='builders' and slug in ('pictured-builder','missing-builder','failed-builder'); set role anon");
      console.log("Builder cards, initial fallbacks, failed images and responsive layouts passed");
      size = 0;
    },
  };
}
