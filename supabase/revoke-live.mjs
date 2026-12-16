import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { builderId, review } from "../app/api/submissions/review.ts";

// Explicit opt-in. Uses the review implementation directly, not a browser session.
const site = process.env.REVIEW_TEST_ORIGIN;
assert(site && new URL(site).origin === site);
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const suffix = randomUUID().slice(0,8).replace(/\d/g, n => "abcdefghij"[n]);
const name = "PTC Review Test " + suffix;
const email = "review-" + suffix + "@example.com";
const payload = { type:"join", name, email, role:"Workflow tester", interests:"Accessibility", public:true, consent:true, speaker:false, volunteer:false, showEmail:false };
const result = await fetch(site + "/api/apply", {method:"POST", headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
assert.equal(result.status < 300,true);
const { data: registration } = await db.from("applications").select("id").eq("payload->>email",email).eq("payload->>name",name).single().throwOnError();
const id = registration.id;
const profileId = builderId(id);
const decide = action => review(db,id,action);
const query = () => db.from("community_content");
const match = q => q.eq("id",profileId).eq("kind","builders").eq("name",name);
try {
  const check = async (visible,slug) => {
    for (const path of ["/builders", ...(slug ? ["/builders/"+slug] : [])]) {
      const html = await (await fetch(site+path)).text();
      assert.equal(html.includes(name),visible);
      assert(!html.includes(email));
      if (visible && slug) assert(html.includes("Edited accessibility profile"));
      if (!visible && slug && path !== "/builders") assert(html.includes("404 / Path missing"));
    }
  };
  await check(false);
  const approved = await decide("approve");
  assert.equal(approved.id,profileId);
  await check(true);
  const {data: edited} = await match(query().update({body:"Edited accessibility profile",open:true})).select().single().throwOnError();
  await check(true,approved.slug);
  assert.deepEqual(await decide("revoke"),{...edited,published:false});
  await check(false,approved.slug);
  await assert.rejects(decide("revoke"));
  assert.deepEqual(await decide("restore"),edited);
  await check(true,approved.slug);
  await assert.rejects(decide("restore"));
  console.log("Registration, approval, edit, revoke, hidden directory and URL, restore and duplicate checks passed.");
} finally {
  await match(query().delete()).throwOnError();
  await db.from("applications").delete().eq("id",id).eq("payload->>email",email).select("id").single().throwOnError();
  assert.equal((await match(query().select("id")).throwOnError()).data.length,0);
  console.log("Removed temporary registration and profile.");
}
