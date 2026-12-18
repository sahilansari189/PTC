import { createClient } from "@supabase/supabase-js";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import sharp from "sharp";
import { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { builderId } from "../app/api/submissions/review.ts";
import { chromium } from "playwright";
export async function smoke(db, url, pub, secret) {
  if (url !== "https://pkdlsozakcaaxamyadwe.supabase.co")
    throw Error("Staging only");
  const run = crypto.randomUUID(),
    email = "member-" + run + "@example.com",
    phone = "0000012345",
    accounts = [],
    origin = "http://127.0.0.1:3110";
  let child, memberPassword,
    step = "setup";
  function check(v, msg) {
    if (!v) throw Error(step + " " + msg);
  }
  function ok(r) {
    check(!r.error, r.error?.code || r.error?.status || "request failed");
    return r.data;
  }
  async function login(address) {
    const password = crypto.randomUUID() + "aA5!";
    if (address===email) memberPassword=password;
    const { user } = ok(
      await db.auth.admin.createUser({
        email: address,
        password,
        email_confirm: true,
      }),
    );
    accounts.push(user.id);
    const client = createClient(url, pub, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { session } = ok(
      await client.auth.signInWithPassword({ email: address, password }),
    );
    return { Authorization: "Bearer " + session.access_token };
  }
  async function call(path, headers = {}, body, method = body ? "POST" : "GET") {
    const r = await fetch(origin + path, {
      headers,
      method,
      body,
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    check(r.ok, path.split("?")[0] + " HTTP " + r.status);
    return r;
  }
  const rows = async () =>
    ok(
      await db
        .from("applications")
        .select("id,payload")
        .eq("payload->>email", email),
    );
  try {
    const admin = await login("admin-" + run + "@example.com");
    ok(await db.from("content_admins").insert({ user_id: accounts[0] }));
    const member = await login(email);
    child = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        "3110",
      ],
      {
        windowsHide: true,
        stdio: "ignore",
        env: {
          ...process.env,
          NODE_ENV: "production",
          NEXT_TELEMETRY_DISABLED: "1",
          SUPABASE_URL: url,
          SUPABASE_PUBLISHABLE_KEY: pub,
          SUPABASE_SECRET_KEY: secret,
          SUPABASE_KEY: "",
          INBOX_ADMIN_ID: accounts[0],
          SITE_URL: origin,
          SUPABASE_JWKS_URL: url + "/auth/v1/.well-known/jwks.json",
          VERCEL_OIDC_TOKEN: "",
        },
      },
    );
    for (let i = 0; i < 40; i++) {
      await wait(250);
      check(child.exitCode === null, "server exited");
      if (
        await fetch(origin + "/api/search")
          .then((r) => r.ok)
          .catch(() => false)
      )
        break;
    }
    check(
      (await (await call("/admin")).text()).includes("pkdlsozakcaaxamyadwe") &&
        child.exitCode === null,
      "wrong target",
    );
    await call("/api/submissions", admin);
    console.log("Temporary admin and member login passed");
    step = "registration";
    const form = new FormData(),
      details = {
        name: "Staging Member",
        role: "Designer",
        interests: "Testing",
        github: "https://github.com/ptc-check",
        linkedin: "https://www.linkedin.com/in/ptc-check",
        showEmail: false,
      };
    form.set(
      "payload",
      JSON.stringify({
        ...details,
        type: "join",
        email,
        phone,
        public: true,
        consent: true,
        speaker: false,
        volunteer: false,
      }),
    );
    const photo = await sharp({
      create: { width: 200, height: 200, channels: 3, background: "#345" },
    })
      .jpeg()
      .toBuffer();
    form.set("photo", new Blob([photo], { type: "image/jpeg" }), "fixture.jpg");
    await call("/api/apply", {}, form);
    const inbox = await (await call("/api/submissions", admin)).json();
    const entry = inbox.rows.find((x) => x.payload.email === email);
    check(entry?.status === "Pending", "missing submission");
    // Export only this run's synthetic registration and its private object.
    step = "sample recovery";
    const [sample] = await rows();
    const key = sample.payload.photo?.split("?key=")[1];
    check(sample.id === entry.id && /^builders\/[a-f0-9-]+\.webp$/.test(key), "reference");
    const object = ok(await db.storage.from("ptc-media").download(key));
    const bytes = Buffer.from(await object.arrayBuffer());
    const digest = (data) => createHash("sha256").update(data).digest("hex");
    const archive = JSON.stringify({ sample, files: { [key]: bytes.toString("base64") } });
    const point = new Date().toISOString();
    const start = performance.now();
    const restored = new PGlite();
    try {
      const { sample: saved, files } = JSON.parse(archive);
      await restored.exec("create table applications(id uuid primary key, payload jsonb not null)");
      await restored.query("insert into applications values ($1,$2)", [saved.id, JSON.stringify(saved.payload)]);
      const result = await restored.query("select payload from applications where id=$1", [entry.id]);
      const payload = result.rows[0].payload;
      const recovered = Buffer.from(files[payload.photo.split("?key=")[1]], "base64");
      check(payload.email === email && payload.phone === phone, "registration mismatch");
      check(digest(recovered) === digest(bytes), "object mismatch");
      check((await sharp(recovered).metadata()).format === "webp", "format");
      await sharp(recovered).raw().toBuffer();
      console.log("Sample recovery", point, Math.round(performance.now() - start), "ms");
    } finally {
      await restored.close();
    }
    step = "member lookup";
    const profile = async () => (await call("/api/member", member)).json();
    const review = async (decision) => {
      step = decision;
      await call(
        "/api/submissions",
        { ...admin, "Content-Type": "application/json" },
        JSON.stringify({ id: entry.id, decision }),
      );
    };
    check((await profile()).status === "pending", "member link");
    await review("approve");
    const before = await profile();
    check(before.status === "published" && before.image, "profile");
    check(
      (await call(before.image)).headers.get("content-type")?.includes("webp"),
      "WebP",
    );
    console.log("Registration, approval and WebP upload passed");
    step = "edit";
    const edit = new FormData();
    edit.set(
      "profile",
      JSON.stringify({
        ...details,
        name: "Edited Staging Member",
        previousSlug: before.slug,
        open: true,
        removeImage: false,
      }),
    );
    await call("/api/member", member, edit);
    const visible = async (expected) => {
      const html = await (await call("/builders")).text();
      check(
        html.includes("Edited Staging Member") === expected,
        "builder visibility",
      );
      check(!html.includes(phone) && !html.includes(email), "contact privacy");
    };
    await visible(true);
    const detail = await (await call("/builders/" + before.slug)).text();
    check(
      detail.includes(details.github) &&
        detail.includes(details.linkedin) &&
        !detail.includes(phone) &&
        !detail.includes(email),
      "public links",
    );
    await review("revoke");
    check((await profile()).status === "unpublished", "member status");
    await visible(false);
    await review("restore");
    await visible(true);
    const after = await profile();
    check(
      after.image === before.image &&
        after.name === "Edited Staging Member" &&
        after.slug === before.slug,
      "preservation",
    );
    check((await rows()).length === 1, "duplicate");
    console.log("Edits, privacy, links, revocation and restoration passed");
    step = "article submission";
    const author = (await (await call("/api/articles?author=1", member)).json()).profile;
    check(author?.name===after.name && author?.username===after.slug && author?.image===after.image, "publishing identity");
    const browser=await chromium.launch({channel:"chrome"});
    try {
      const page=await browser.newPage();
      await page.goto(origin+"/dashboard?write=article",{waitUntil:"networkidle"});
      await page.locator(".myProfile").getByRole("button",{name:"Log in",exact:true}).click();
      const dialog=page.getByRole("dialog");
      await dialog.locator('[name="email"]').fill(email);
      await dialog.locator('[name="password"]').fill(memberPassword);
      await dialog.getByRole("button",{name:"Log in",exact:true}).click();
      await page.locator(".publishingAs").getByRole("link",{name:after.name}).waitFor({timeout:20000});
      for (const tag of ["Article","Recap","Ship log"]) {
        await page.getByRole("button",{name:tag,exact:true}).click();
        check(await page.locator('input[name="author"]').count()===0,"editable byline");
        check(await page.locator(".publishingAs").getByRole("link",{name:after.name}).count()===1,"missing publishing identity");
      }
      console.log("All writing forms display the verified read-only publishing identity");
    } finally { await browser.close(); }
    const title = "Staging article " + run;
    const article = new FormData();
    article.set("payload", JSON.stringify({
      title, tag: "Article",
      body: "Synthetic staging article. [image:1]",
    }));
    article.set("image", new Blob([photo], { type:"image/jpeg" }), "fixture.jpg");
    await call("/api/articles", member, article);
    const own = await (await call("/api/articles", member)).json();
    const submitted = own.find(item => item.title === title);
    check(submitted?.review === "pending", "article missing");
    const queue = await (await call("/api/articles?review=1", admin)).json();
    const waiting = queue.find(item => item.id === submitted.id);
    check(waiting?.images?.length === 1, "attachment missing");
    const result = await (await call("/api/articles", {
      ...admin, "Content-Type": "application/json",
    }, JSON.stringify({ id:submitted.id, decision:"approve" }), "PATCH")).json();
    check(result.review === "approved" && result.entry?.published, "publication missing");
    const articlePage=await (await call("/blog/" + result.entry.slug)).text();
    check(articlePage.includes(title) && articlePage.includes('/builders/'+after.slug) && !articlePage.includes(email), "article attribution");
    check((await call(waiting.images[0])).headers.get("content-type")?.includes("webp"), "article image");
    step = "article revision";
    const revisedTitle="Revised staging article "+run;
    await call("/api/articles", {...member,"Content-Type":"application/json"},JSON.stringify({
      id:submitted.id,title:revisedTitle,body:"Updated synthetic article. [image:1]",
    }),"PUT");
    const hidden=(await (await fetch(origin+"/blog/"+result.entry.slug)).text());
    check(!hidden.includes(title) && !hidden.includes(revisedTitle),"revision must await moderation");
    const reapproved=await (await call("/api/articles",{...admin,"Content-Type":"application/json"},JSON.stringify({id:submitted.id,decision:"approve"}),"PATCH")).json();
    check(reapproved.entry.slug===result.entry.slug && reapproved.entry.name===revisedTitle &&
      reapproved.entry.author_id===result.entry.author_id,"revision identity and URL");
    await call("/api/articles",{...member,"Content-Type":"application/json"},JSON.stringify({id:submitted.id}),"DELETE");
    check(!(await (await fetch(origin+"/blog/"+result.entry.slug)).text()).includes(revisedTitle),"withdrawn article must be hidden");
    for (const [tag,page] of [["Recap","/recaps"],["Ship log","/ship-log"]]) {
      step=tag;
      const postTitle="Staging "+tag+" "+run;
      await call("/api/articles",{...member,"Content-Type":"application/json"},JSON.stringify({
        title:postTitle,tag,body:"Synthetic community publication for verification.",
      }));
      const ownPosts=await (await call("/api/articles",member)).json();
      const post=ownPosts.find(row=>row.title===postTitle);
      check(post?.review==="pending","post missing");
      const publication=await (await call("/api/articles",{...admin,"Content-Type":"application/json"},JSON.stringify({id:post.id,decision:"approve"}),"PATCH")).json();
      const detailHtml=await (await call("/blog/"+publication.entry.slug)).text();
      const listing=await (await call(page)).text();
      check(detailHtml.includes('/builders/'+after.slug) && listing.includes('/builders/'+after.slug)&&listing.includes(postTitle),"linked author");
    }
    console.log("Article, Recap and Ship log attribution, moderation, revision and withdrawal passed");
  } finally {
    if (child && child.exitCode === null) child.kill();
    const failed = [];
    async function clean(label, fn) {
      try {
        await fn();
      } catch {
        failed.push(label);
      }
    }
    await clean("records", async () => {
      for (const row of await rows()) {
        const id = builderId(row.id);
        ok(await db.from("community_content").delete().eq("id", id));
        const key = row.payload.photo?.split("?key=")[1];
        if (key && /^builders\/[a-f0-9-]+\.webp$/.test(key)) {
          ok(await db.storage.from("ptc-media").remove([key]));
          check(
            !ok(
              await db.storage
                .from("ptc-media")
                .list("builders", { search: key.split("/")[1] }),
            ).length,
            "photo remains",
          );
        }
        ok(await db.from("applications").delete().eq("id", row.id));
        check(
          !ok(await db.from("community_content").select("id").eq("id", id))
            .length,
          "profile remains",
        );
      }
      check(!(await rows()).length, "registration remains");
    });
    if (accounts[1]) await clean("articles", async () => {
      const articleRows = () => db.from("applications").select("id,payload")
        .eq("payload->>type", "article").eq("payload->>owner", accounts[1]);
      for (const row of ok(await articleRows())) {
        ok(await db.from("community_content").delete().eq("id", row.id));
        for (const image of row.payload.images || []) {
          const key = image.split("?key=")[1];
          check(/^blog\/[a-f0-9-]+\.webp$/.test(key), "article image reference");
          ok(await db.storage.from("ptc-media").remove([key]));
          check(!ok(await db.storage.from("ptc-media").list("blog", { search:key.split("/")[1] })).length, "article image remains");
        }
        ok(await db.from("applications").delete().eq("id", row.id));
        check(!ok(await db.from("community_content").select("id").eq("id", row.id)).length, "article remains");
      }
      check(!ok(await articleRows()).length, "article submissions remain");
    });
    for (const id of accounts)
      await clean("account", async () => {
        ok(await db.auth.admin.deleteUser(id));
        check(
          (await db.auth.admin.getUserById(id)).error?.status === 404,
          "account remains",
        );
      });
    if (failed.length)
      throw Error("Cleanup needs checking " + run + " " + failed.join(","));
    console.log("Temporary account and record cleanup passed");
  }
}
