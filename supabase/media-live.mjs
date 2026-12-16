import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import assert from "node:assert/strict";
if (process.argv[2] !== "--temporary-live-test")
  throw Error(
    "Use --temporary-live-test to create and remove temporary records.",
  );
const server = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
);
const bucket = server.storage.from("ptc-media");
const site = "http://127.0.0.1:3110";
function ok(r) {
  if (r.error) throw Error(r.error.message);
  return r.data;
}
const table = () => server.from("community_content");
assert.equal(ok(await server.storage.getBucket("ptc-media")).public, false);
for (const method of ["POST", "DELETE"])
  assert.equal(
    (await fetch(site + "/api/media?kind=events", { method })).status,
    403,
  );
for (const kind of ["gallery", "events", "projects", "builders"]) {
  const id = crypto.randomUUID(),
    key = kind + "/" + id + ".webp",
    url = "/api/media?key=" + key;
  console.log("Testing", key);
  const image = await sharp({
    create: { width: 128, height: 96, channels: 3, background: "#c6ff00" },
  })
    .webp()
    .toBuffer();
  try {
    ok(await bucket.upload(key, image, { contentType: "image/webp" }));
    ok(
      await table().insert({
        id,
        kind,
        name: "Temporary Storage check " + kind,
        slug: "storage-check-" + id,
        body: "Temporary test only",
        tag: "Storage check",
        date: "2030-01-01",
        profile_consent: kind === "builders",
        links: { Image: url },
      }),
    );
    assert.equal((await fetch(site + url)).status, 404);
    assert.equal(
      (await fetch(bucket.getPublicUrl(key).data.publicUrl)).ok,
      false,
    );
    ok(
      await table()
        .update({ published: true })
        .eq("id", id)
        .select("id")
        .single(),
    );
    const res = await fetch(site + url);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/webp");
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), image);
    const html = await (await fetch(site + "/" + kind)).text();
    assert.ok(
      html.includes("background") &&
        html.includes(key) &&
        html.includes("Temporary Storage check " + kind),
    );
    console.log(
      kind,
      "draft privacy, private bucket, published response and listing passed",
    );
  } finally {
    const del = await table()
      .delete()
      .eq("id", id)
      .eq("slug", "storage-check-" + id);
    const removed = await bucket.remove([key]);
    ok(del);
    ok(removed);
    assert.equal(ok(await table().select("id").eq("id", id)).length, 0);
    assert.equal(ok(await bucket.list(kind, { search: id })).length, 0);
    assert.equal((await fetch(site + url)).status, 404);
    console.log(kind, "cleanup verified");
  }
}
