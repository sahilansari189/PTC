import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite();
try {
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  await db.exec(
    await readFile(
      new URL("./migrations/202612150001_ptc.sql", import.meta.url),
      "utf8",
    ),
  );
  await db.exec(`insert into community_content(kind,slug,name,tag,body,published,profile_consent)
 values ('builders','a','','','',true,false),('blog','b','','','',false,false),('builders','c','','','',true,true);
 set role service_role; insert into applications(payload) values ('{}'); reset role;`);
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    assert.deepEqual(
      (await db.query("select slug from community_content")).rows,
      [{ slug: "c" }],
    );
    for (const sql of [
      "select * from applications",
      "insert into applications(payload) values ('{}')",
      "update community_content set published=true",
    ])
      await assert.rejects(db.exec(sql), /permission denied/);
    await db.exec("reset role");
  }

  await db.exec(
    "create schema auth;create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.jwt.claim.sub',true)::uuid $$; grant usage on schema auth to authenticated;",
  );
  await db.exec(
    await readFile(
      new URL("./migrations/202612150002_admin.sql", import.meta.url),
      "utf8",
    ),
  );
  const id = "00000000-0000-4000-8000-000000000001";
  await db.exec(
    "insert into auth.users values ('" +
      id +
      "');set request.jwt.claim.sub='" +
      id +
      "';set role authenticated",
  );
  const insert =
    "insert into community_content(kind,slug,name,tag,body) values ('blog','d','test','test','test')";
  await assert.rejects(db.exec(insert), /row-level security/);
  await assert.rejects(
    db.exec("insert into content_admins values ('" + id + "')"),
    /permission denied/,
  );
  assert.equal(
    (await db.query("delete from community_content returning id")).rows.length,
    0,
  );
  assert.equal(
    (
      await db.query(
        "update community_content set published=false returning id",
      )
    ).rows.length,
    0,
  );
  await db.exec(
    "reset role;insert into content_admins values ('" +
      id +
      "');set role authenticated",
  );
  await db.exec(insert);
  assert.equal(
    (
      await db.query(
        "update community_content set published=true where slug='d' returning id",
      )
    ).rows.length,
    1,
  );
  await assert.rejects(
    db.exec("update community_content set published=true where slug='a'"),
    /row-level security/,
  );
  assert.equal(
    (
      await db.query(
        "delete from community_content where slug='d' returning id",
      )
    ).rows.length,
    1,
  );
  await assert.rejects(
    db.exec("select * from applications"),
    /permission denied/,
  );
  await db.exec("reset role;delete from content_admins;set role authenticated");
  await assert.rejects(db.exec(insert), /row-level security/);
  assert.deepEqual(
    (await db.query("select slug from community_content")).rows,
    [{ slug: "c" }],
  );
  console.log("Migration and access policies passed");
} finally {
  await db.close();
}

