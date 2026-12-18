import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { builderId } from "../app/api/submissions/review.ts";

const application = "00000000-0000-4000-8000-000000000001";
const member = "00000000-0000-4000-8000-000000000002";
const profile = builderId(application);
const migrate = async (db, name) =>
  db.exec(
    await readFile(
      new URL("../supabase/migrations/" + name + ".sql", import.meta.url),
      "utf8",
    ),
  );

async function snapshot(db) {
  const result = {};
  for (const table of [
    "applications",
    "community_content",
    "content_admins",
    "auth.users",
  ]) {
    const { rows } = await db.query(
      `select to_jsonb(t) - 'starts_at' - 'ends_at' as record from ${table} t order by 1`,
    );
    result[table] = rows;
  }
  return result;
}

test("upgrade an existing installation and restore the pre-upgrade backup", async () => {
  const db = new PGlite();
  let backup, original;
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.jwt.claim.sub',true)::uuid $$;
      grant usage on schema auth to authenticated;
    `);
    for (const file of [
      "202612150001_ptc",
      "202612150002_admin",
      "202612160001_directory",
    ])
      await migrate(db, file);
    await db.exec(`
      insert into auth.users values ('${member}','Member@example.invalid',now());
      insert into content_admins values ('${member}');
      insert into applications(id,payload) values ('${application}','{"type":"join","email":"member@example.invalid","public":true,"phone":"private-fixture"}');
      insert into community_content(id,kind,slug,name,tag,body,links,published,profile_consent)
      values ('${profile}','builders','member','Member','Design','Edited bio','{"Image":"/api/media?key=builders/${profile}.webp"}',true,true);
      insert into community_content(kind,slug,name,tag,body,date,published) values
        ('events','meetup','Meetup','Local','Legacy event','2025-02-01',true),
        ('blog','post','Post','Guide','Published article',null,true),
        ('blog','draft','Draft','Draft only','Unpublished',null,false),
        ('organisers','team','Team','Organiser','',null,true),
        ('socials','network','Network','Social','',null,true);
    `);
    original = await snapshot(db);
    const preflight = await readFile(new URL("../supabase/release-check.sql", import.meta.url), "utf8");
    const before = await db.query(preflight);
    assert.equal(before.rows.length, 5);
    for (const row of before.rows) assert.equal(row.ready, false, row.requirement);
    backup = await db.dumpDataDir();
    for (const file of [
      "202612170001_readiness",
      "202612170002_blog_tags",
      "202612170003_boards",
    ]) {
      await migrate(db, file);
      assert.deepEqual(await snapshot(db), original, file);
    }
    assert.deepEqual(
      (
        await db.query(
          "select starts_at,ends_at from community_content where kind='events'",
        )
      ).rows,
      [{ starts_at: null, ends_at: null }],
    );
    await db.exec("set role service_role");
    for (let i = 0; i < 2; i++) {
      const { rows } = await db.query(
        "select resolve_registration($1) as registration",
        [member],
      );
      assert.equal(rows[0].registration, application);
    }
    assert.deepEqual(
      (
        await db.query(
          "select builder_id from builder_aliases where slug='member'",
        )
      ).rows,
      [{ builder_id: profile }],
    );
    for (const published of [true, false, true]) {
      await db.query("update community_content set published=$1 where id=$2", [
        published,
        profile,
      ]);
      await db.exec("set role anon");
      const home = (await db.query("select home_boards() as home")).rows[0]
        .home;
      assert.deepEqual(
        home.builders.items.map((item) => item.body),
        published ? ["Edited bio"] : [],
      );
      assert(!JSON.stringify(home).includes("private-fixture"));
      assert.deepEqual(
        home.explore.items.map((item) => item.path),
        ["/blog/post"],
      );
      assert.deepEqual((await db.query("select tag from blog_tags")).rows, [
        { tag: "Guide" },
      ]);
      await db.exec("set role service_role");
    }
    await db.exec("reset role");
    assert.deepEqual(await snapshot(db), original);
    assert.equal(
      (await db.query("select * from member_registrations")).rows.length,
      1,
    );
  } finally {
    await db.close();
  }
  const restored = new PGlite({ loadDataDir: backup });
  try {
    assert.deepEqual(await snapshot(restored), original);
    assert.equal(
      (
        await restored.query(
          "select to_regclass('public.member_registrations') as added",
        )
      ).rows[0].added,
      null,
    );
  } finally {
    await restored.close();
  }
});
