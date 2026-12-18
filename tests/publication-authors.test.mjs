import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { builderId } from "../app/api/submissions/review.ts";

test("legacy attribution is linked only through established membership ownership", async () => {
  const db=new PGlite();
  try {
    await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;");
    const folder=new URL("../supabase/migrations/",import.meta.url);
    const files=(await readdir(folder)).filter(f=>f.endsWith(".sql")).sort();
    for(const file of files.filter(f=>f<"202612180003")) await db.exec(await readFile(new URL(file,folder),"utf8"));
    const owner=crypto.randomUUID(), registration=crypto.randomUUID(), submission=crypto.randomUUID(), missing=crypto.randomUUID();
    await db.query("insert into auth.users values($1,'author@example.invalid',now())",[owner]);
    await db.query("insert into applications(id,payload) values($1,$2)",[registration,JSON.stringify({type:"join",email:"author@example.invalid"})]);
    await db.query("insert into member_registrations values($1,$2)",[owner,registration]);
    const profile=builderId(registration);
    await db.query("insert into community_content(id,kind,slug,name,tag,body,published,profile_consent,links) values($1,'builders','linked-author','Linked Author','Developer','',true,true,$2)",[profile,JSON.stringify({Email:"mailto:author@example.invalid"})]);
    const payload={type:"article",owner,title:"Historical post",author:"Historical byline",body:"A historical article body.",tag:"Article",images:[],review:"pending"};
    await db.query("insert into applications(id,payload) values($1,$2)",[submission,JSON.stringify(payload)]);
    await db.query("update applications set payload=payload||'{\"review\":\"publishing\"}' where id=$1",[submission]);
    await db.query("insert into community_content(id,kind,slug,name,tag,body,author,published) values($1,'blog','linked-post','Linked article','Article','Historical content','Historical byline',true),($2,'blog','unlinked-post','Unlinked article','Article','Historical content','Linked Author',true)",[submission,missing]);
    await db.query("update applications set payload=payload||'{\"review\":\"approved\"}' where id=$1",[submission]);
    for(const file of files.filter(f=>f>="202612180003")) await db.exec(await readFile(new URL(file,folder),"utf8"));
    assert.equal((await db.query("select resolve_registration($1) as id",[owner])).rows[0].id,registration);
    const records=(await db.query("select slug,author,author_id from community_content where kind='blog' order by slug")).rows;
    assert.deepEqual(records,[{slug:"linked-post",author:"Historical byline",author_id:profile},{slug:"unlinked-post",author:"Linked Author",author_id:null}]);
    await db.exec("set role anon");
    const visible=(await db.query("select public_author_profile($1) as identity",[profile])).rows[0].identity;
    assert.deepEqual(visible,{name:"Linked Author",username:"linked-author",image:null});
    await db.exec("reset role;update community_content set published=false where kind='builders';set role anon");
    assert.equal((await db.query("select public_author_profile($1) as identity",[profile])).rows[0].identity,null);
  } finally {await db.close();}
});
