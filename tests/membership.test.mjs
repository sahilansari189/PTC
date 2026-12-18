import test from "node:test";
import assert from "node:assert/strict";
import { boundedBody } from "../app/bounded-body.ts";
import { builderId } from "../app/api/submissions/review.ts";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { storageKey } from "../app/media.ts";

test("storage keys use the generated canonical object format", () => {
  const key = "builders/00000000-0000-4000-8000-000000000001.webp";
  assert.equal(storageKey(key), key);
  for (const value of [null, "", "builders/photo.webp", key + "\n", "other/00000000-0000-4000-8000-000000000001.webp"])
    assert.equal(storageKey(value), null);
});

test("request reader enforces media types and actual byte counts",async()=>{
  const req=(body,type)=>new Request("http://localhost/",{method:"POST",body,headers:{"content-type":type}});
  assert.equal((await boundedBody(req("abc","text/plain"),5,["json"])).status,415);
  assert.equal((await boundedBody(req("😀😀","application/json"),5,["json"])).status,413);
  assert.deepEqual(await (await boundedBody(req("{}","application/json; charset=utf-8"),2,["json"])).json(),{});
});

test("verified membership, audit trail, duplicate handling and save limits",async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
      create schema storage;
      create table storage.buckets(id text primary key, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(id uuid primary key, bucket_id text not null);
      insert into storage.buckets values ('ptc-media',true,null,null);
      insert into storage.objects values (gen_random_uuid(),'ptc-media'),(gen_random_uuid(),'other');
      alter table storage.objects enable row level security;
      grant usage on schema storage to anon,authenticated,service_role;
      grant select on storage.objects to anon,authenticated,service_role;
      create policy fixture_read on storage.objects for select to anon,authenticated using(true);`);
    const dir=new URL("../supabase/migrations/",import.meta.url);
    for(const file of (await readdir(dir)).filter(f=>f.endsWith(".sql")).sort())
      await db.exec(await readFile(new URL(file,dir),"utf8"));
    const bucket=(await db.query("select public,file_size_limit::int,allowed_mime_types from storage.buckets")).rows[0];
    assert.deepEqual(bucket,{public:false,file_size_limit:4194304,allowed_mime_types:["image/webp"]});
    await db.exec("set role authenticated");
    assert.deepEqual((await db.query("select bucket_id from storage.objects")).rows,[{bucket_id:"other"}]);
    await db.exec("reset role");
    const actor=crypto.randomUUID(),member=crypto.randomUUID(),registration=crypto.randomUUID();
    const p={name:"Test Member",role:"Designer",interests:"TypeScript",email:"qa@example.invalid",type:"join",public:true,consent:true};
    await db.query("insert into auth.users values ($1,'admin@example.invalid',now()),($2,$3,null)",[actor,member,p.email]);
    await db.query("insert into content_admins values ($1)",[actor]);
    const insert=()=>db.query("insert into applications(id,payload) values ($1,$2)",[registration,JSON.stringify(p)]);
    await insert();
    await assert.rejects(db.query("insert into applications(payload) values ($1)",[JSON.stringify({...p,email:p.email.toUpperCase()})]),/Registration conflict/);
    const decide=(action,who=actor,expected=p)=>db.query("select review_membership($1,$2,$3,$4,$5) as result",
      [who,registration,action,JSON.stringify(expected),JSON.stringify({slug:"qa-test",links:{}})]);
    await db.exec("set role authenticated");
    await assert.rejects(decide("approve"),/permission denied/);
    await assert.rejects(db.query("select * from membership_decisions"),/permission denied/);
    await db.exec("reset role;set role service_role");
    const article = { type:"article", owner:actor, title:"Synthetic article", author:"Test Member", tag:"Article", body:"Example article for local testing.", review:"pending", images:[] };
    const articleId=crypto.randomUUID();
    await db.query("insert into applications(id,payload) values ($1,$2)",[articleId,JSON.stringify(article)]);
    await assert.rejects(db.query("update applications set payload=$2 where id=$1",[articleId,JSON.stringify({...article,owner:member})]),/immutable/);
    await db.query("update applications set payload=$2 where id=$1",[articleId,JSON.stringify({...article,review:"publishing"})]);
    await db.query("update applications set payload=$2 where id=$1",[articleId,JSON.stringify({...article,review:"approved"})]);
    await assert.rejects(decide("approve",member));
    await assert.rejects(decide("approve"),/verification required/);
    const resolve=async who=>(await db.query("select resolve_registration($1) as id",[who])).rows[0].id;
    assert.equal(await resolve(member),null);
    assert.equal(await resolve(actor),null);
    await db.exec("reset role;update auth.users set email_confirmed_at=now();set role service_role");
    const reserve = async (who, units) => (await db.query("select reserve_write_budget('media',$1,$2) as ok",[who,units])).rows[0].ok;
    for(let i=0;i<11;i++) assert.equal(await reserve(member, 4194304), i<10);
    await db.exec("reset role;set role authenticated");
    await assert.rejects(db.query("select reserve_write_budget('media',$1,1)",[member]), /permission denied/);
    await db.exec("reset role;set role service_role");
    assert.equal(await resolve(member),registration);
    await decide("reject");
    await assert.rejects(decide("approve"),/Refresh registration/);
    p.review="rejected";
    assert.equal((await decide("approve")).rows[0].result.id,builderId(registration));
    await assert.rejects(decide("approve"),/duplicate key/);
    await db.exec("update community_content set name='Edited'");
    await decide("revoke");
    assert.equal((await decide("restore")).rows[0].result.name,"Edited");
    for(let i=0;i<13;i++)assert.equal((await db.query("select member_write_allowed($1) ok",[member])).rows[0].ok,i<12);
    await db.exec("reset role");
    assert.equal((await db.query("select * from membership_decisions")).rows.length,4);
    await db.query("delete from auth.users where id=$1",[member]);
    const replacement=crypto.randomUUID();
    await db.query("insert into auth.users values ($1,$2,now())",[replacement,p.email]);
    await assert.rejects(resolve(replacement),/Review registration/);
    await db.exec(await readFile(new URL("../supabase/rollback-membership.sql",import.meta.url),"utf8"));
    assert.equal((await db.query("select name from community_content")).rows[0].name,"Edited");
    await db.exec(await readFile(new URL("../supabase/migrations/202612180001_membership.sql",import.meta.url),"utf8"));
    await assert.rejects(resolve(replacement),/Review registration/);
  } finally {await db.close()}
});
