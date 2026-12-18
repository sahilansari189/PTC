import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { builderId } from "../app/api/submissions/review.ts";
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
    "create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.jwt.claim.sub',true)::uuid $$; grant usage on schema auth to authenticated;",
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
  await db.exec("reset role");
  await db.exec(
    `insert into applications(payload) values ('{"type":"join","email":"double@example.invalid"}'),('{"type":"join","email":"DOUBLE@example.invalid"}')`,
  );
  const dir = new URL("./migrations/", import.meta.url);
  for (const file of (await readdir(dir))
    .filter((f) => f.endsWith(".sql") && f > "202612150002_admin.sql")
    .sort()) {
    await db.exec(await readFile(new URL(file, dir), "utf8"));
  }
  await db.exec(`update auth.users set email='Owner@example.invalid',email_confirmed_at=now();
    set role service_role;
    insert into applications(payload) values ('{"type":"join","email":"owner@example.invalid","verified_member":"${id}"}');
  `);
  const resolve = async () =>
    (await db.query("select resolve_registration($1) as id", [id])).rows[0].id;
  const first = await resolve();
  assert.ok(first);
  await db.exec(
    "reset role; update auth.users set email='different@example.invalid'; set role service_role;",
  );
  assert.equal(await resolve(), first);
  const submit =
    'insert into applications(payload) values (\'{"type":"contact","email":"a@example.invalid"}\')';
  for (let i = 0; i < 5; i++) await db.exec(submit);
  await assert.rejects(db.exec(submit), /Hourly submission limit/);
  await db.exec(
    "update community_content set slug='renamed' where kind='builders' and slug='c'",
  );
  assert.equal(
    (
      await db.query(
        "select count(distinct builder_id)::int as n from builder_aliases where slug in ('c','renamed')",
      )
    ).rows[0].n,
    1,
  );
  await assert.rejects(
    db.exec("update community_content set slug='c' where slug='a'"),
    /Username unavailable/,
  );
  await db.exec(
    "reset role;insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-4000-8000-000000000002','double@example.invalid',now());set role service_role;",
  );
  const legacyOwner = "00000000-0000-4000-8000-000000000002";
  const resolveLegacy = async () =>
    (await db.query("select resolve_registration($1) as id", [legacyOwner])).rows[0].id;
  assert.equal(await resolveLegacy(), null);
  const fresh = (await db.query("insert into applications(payload) values ($1) returning id", [
    JSON.stringify({ type:"join", email:"double@example.invalid", verified_member:legacyOwner }),
  ])).rows[0].id;
  assert.equal(await resolveLegacy(), fresh);
  const reserveSource = async (source) =>
    (await db.query("select reserve_form_source($1) as ok", [source])).rows[0].ok;
  for (let i=0; i<21; i++) assert.equal(await reserveSource("a".repeat(64)), i<20);
  assert.equal(await reserveSource("b".repeat(64)), true);
  await db.exec("reset role; set role authenticated");
  await assert.rejects(reserveSource("b".repeat(64)), /permission denied/);
  await db.exec("reset role; set role service_role");
  await db.query("insert into community_content(id,kind,slug,name,tag,body,published,profile_consent) values ($1,'builders','writer-fixture','Fixture','Designer','Local',true,true)",[builderId(first)]);
  const post = `insert into applications(payload) values ('{"type":"article","owner":"00000000-0000-4000-8000-000000000001","review":"pending","title":"Fixture article","author":"Fixture","body":"A synthetic article for testing.","tag":"Article","images":[]}')`;
  for (let i = 0; i < 10; i++) await db.exec(post);
  await assert.rejects(db.exec(post), /Daily writing limit|Submission limit/);
  await db.exec(
    "reset role; insert into community_content(kind,slug,name,tag,body,published) values ('blog','tag-test','','Visible','',true),('blog','tag-draft','','Hidden','',false); set role anon;",
  );
  assert.deepEqual(
    (
      await db.query(
        "select tag from blog_tags where tag in ('Visible','Hidden')",
      )
    ).rows,
    [{ tag: "Visible" }],
  );
  const image =
    "/api/media?key=events/00000000-0000-4000-8000-000000000001.webp";
  await db.exec(`reset role;
    insert into community_content(kind,slug,name,tag,body,date,published,links) values
    ('events','past','Past','Talk','',current_date-3,true,'{"photo_00000000000040008000000000000001":"${image}"}'),
    ('events','next','Next','Talk','',current_date+2,true,'{}'),
    ('gallery','duplicate','Photo','Photo','',null,true,'{"Image":"${image}"}'),
    ('blog','recap','Recap','Event Recap','',null,true,'{}'),
    ('blog','ship','Log','Ship-log','',null,true,'{}'),
    ('opportunities','challenge','Challenge','Challenges','',null,true,'{}'),
    ('projects','sample','Sample','App','',null,true,'{}');
    set role anon;`);
  const paths = async (section, tag = "", device = [], term = "") =>
    (
      await db.query("select board_page($1,$2,$3,0,false,$4) as result", [
        section,
        term,
        tag,
        device,
      ])
    ).rows[0].result.items.map((x) => x.path);
  assert.deepEqual(await paths("events"), ["/events/next", "/events/past"]);
  assert.deepEqual(await paths("events", "Past Events"), ["/events/past"]);
  assert.equal((await paths("gallery")).length, 1);
  assert.deepEqual(await paths("recaps"), ["/blog/recap"]);
  assert.deepEqual(await paths("ship-log"), ["/blog/ship"]);
  assert.deepEqual(await paths("challenges"), ["/opportunities/challenge"]);
  assert.deepEqual(await paths("explore", "Bookmarks", ["/projects/sample"]), [
    "/projects/sample",
  ]);
  assert.equal(
    (await paths("explore", "Trending (this device)", ["/blog/ship"]))[0],
    "/blog/ship",
  );
  assert(!(await paths("builders")).includes("/builders/a"));
  await db.exec("reset role");
  const report = await db.query(await readFile(new URL("./release-check.sql", import.meta.url), "utf8"));
  assert.equal(report.rows.length, 5);
  for (const row of report.rows) assert.ok(row.ready, row.requirement);
  console.log("Migration, release checks, access policies and board filters passed");
} finally {
  await db.close();
}
