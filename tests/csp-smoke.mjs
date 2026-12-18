import assert from "node:assert/strict";
import { spawn } from "node:child_process";
const mode = process.argv[2];
assert.ok(["off", "enforce"].includes(mode));
const port = 41372;
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {stdio:["ignore","inherit","inherit"],windowsHide:true});
const base = "http://127.0.0.1:"+port;
const nonce = (s) => s?.match(/'nonce-([^']+)'/)?.[1];
const baseline = ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"];
function checkBaseline(policy) { assert.ok(baseline.every(s=>policy?.includes(s)), "baseline protections missing"); }
try {
  for (let n=0; n<40; n++) {
    if (child.exitCode!==null) throw Error("Next exited");
    try { await fetch(base); break; } catch { await new Promise(r=>setTimeout(r,250)); }
  }
  const seen = new Set();
  for (const route of ["/","/blog","/join","/contact","/dashboard","/contact"]) {
    const r=await fetch(base+route); assert.equal(r.status,200,route);
    const h=r.headers.get("content-security-policy"); checkBaseline(h);
    assert.equal(r.headers.get("x-frame-options"),"DENY");
    if (mode==="off") { assert.equal(nonce(h),undefined); assert.ok(!h.includes("script-src")); continue; }
    const token=nonce(h); assert.ok(token,route); assert.ok(!seen.has(token),"reused nonce"); seen.add(token);
    assert.match(r.headers.get("cache-control"),/private.*no-store/);
    assert.ok(!/unsafe-(eval|inline)/.test(h));
    const tags=[...(await r.text()).matchAll(/<script\b[^>]*>/gi)].map(x=>x[0]);
    assert.ok(tags.length && tags.every(x=>x.includes('nonce="'+token+'"')),route+" script/header mismatch");
  }
  for (const path of ["/api/search?q=csp-release-check","/robots.txt"]) {
    const r=await fetch(base+path);const c=r.headers.get("content-security-policy"); checkBaseline(c); assert.equal(nonce(c),undefined,path);
  }
  console.log("PASS: "+mode+" baseline, request isolation and script tokens");
} finally { child.kill(); }
