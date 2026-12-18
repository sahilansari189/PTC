import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { spawn } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const url = "https://pkdlsozakcaaxamyadwe.supabase.co";
const config = parseEnv(
  await readFile(new URL("../.env.staging.local", import.meta.url), "utf8"),
);
const pub = config.SUPABASE_PUBLISHABLE_KEY;
const secret = config.SUPABASE_SECRET_KEY;
if (!pub?.startsWith("sb_publishable_") || !secret?.startsWith("sb_secret_")) {
  console.error(
    "Missing ptc-staging keys in .env.staging.local. No connection attempted.",
  );
  process.exit(1);
}
const options = {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: (input, init) =>
      fetch(input, {
        ...init,
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      }),
  },
};
const db = createClient(url, secret, options);
const publicDb = createClient(url, pub, options);
const [home, admins, bucket] = await Promise.all([
  publicDb.rpc("home_boards"),
  db.from("content_admins").select("user_id"),
  db.storage.getBucket("ptc-media"),
]);
if (
  home.error ||
  !home.data?.explore ||
  admins.error ||
  bucket.error ||
  bucket.data.public ||
  bucket.data.file_size_limit !== 4194304 ||
  bucket.data.allowed_mime_types?.join() !== "image/webp"
) {
  throw Error(
    "Staging preflight failed. Check project keys, migrations and storage configuration.",
  );
}
console.log(
  "Staging public boards, administrator directory and private media configuration verified.",
);
if (process.argv.includes("--check")) process.exit(0);
if (process.argv.includes("--usage")) {
  const maximum = process.argv.find(arg => arg.startsWith("--max-bytes="));
  const limit = maximum ? Number(maximum.slice("--max-bytes=".length)) : null;
  if (limit !== null && (!Number.isSafeInteger(limit) || limit <= 0))
    throw Error("Provide a positive integer storage budget in bytes.");
  const { storageKey } = await import("../app/media.ts");
  const bucket = db.storage.from("ptc-media");
  const pending = [""];
  let objects = 0, bytes = 0, legacy = 0, unknownSize = 0;
  while (pending.length) {
    const folder = pending.pop();
    for (let offset = 0;; offset += 100) {
      const result = await bucket.list(folder, { limit:100, offset, sortBy:{ column:"name", order:"asc" } });
      if (result.error) throw Error("Storage inventory unavailable");
      for (const item of result.data) {
        const key = folder ? folder + "/" + item.name : item.name;
        if (item.id === null) {
          pending.push(key);
          continue;
        }
        objects++;
        if (!storageKey(key)) legacy++;
        const size = item.metadata?.size;
        if (typeof size === "number" && Number.isFinite(size) && size >= 0) bytes += size;
        else unknownSize++;
      }
      if (result.data.length < 100) break;
    }
  }
  const withinLimit = limit === null ? null : unknownSize === 0 && bytes <= limit;
  console.log(JSON.stringify({ objects, bytes, legacy, unknownSize, limit, withinLimit }));
  process.exit(withinLimit === false ? 2 : 0);
}
if (process.argv.includes("--smoke")) {
  const { smoke } = await import("./staging-smoke.mjs");
  await smoke(db, url, pub, secret);
  process.exit(0);
}
const id = config.INBOX_ADMIN_ID;
if (!id || !admins.data.some((row) => row.user_id === id))
  throw Error("Configure a staging inbox administrator first.");
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", "3110"],
  {
    stdio: "inherit",
    windowsHide: true,
    env: {
      ...process.env,
      NODE_ENV: "development",
      NEXT_TELEMETRY_DISABLED: "1",
      SITE_URL: "http://127.0.0.1:3110",
      SUPABASE_URL: url,
      SUPABASE_SECRET_KEY: secret,
      SUPABASE_PUBLISHABLE_KEY: pub,
      SUPABASE_KEY: "",
      SUPABASE_JWKS_URL: url + "/auth/v1/.well-known/jwks.json",
      INBOX_ADMIN_ID: id,
      VERCEL_OIDC_TOKEN: "",
    },
  },
);
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
