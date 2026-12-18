import "server-only";
import { createHmac } from "node:crypto";
import { isIP, SocketAddress } from "node:net";
import type { SupabaseClient } from "@supabase/supabase-js";

const respond = (status: number, error: string) =>
  Response.json({ error }, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

function sourceGroup(request: Request) {
  // Trust Vercel's edge-supplied IP only. Other hosts share a conservative bucket
  // until a trusted source is configured; never use a client-provided IP header.
  if (process.env.VERCEL !== "1") return "unattributed";
  const ip = request.headers.get("x-vercel-forwarded-for")?.trim() || "";
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) !== 6 || ip.includes("%")) return "unattributed";
  const address = SocketAddress.parse("[" + ip + "]:0")?.address;
  if (!address) return "unattributed";
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped && isIP(mapped[1]) === 4) return mapped[1];
  // Group IPv6 privacy addresses within the same /64.
  const [head, tail] = address.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full = tail === undefined
    ? left
    : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return full.slice(0, 4).map((part) => part.padStart(4, "0")).join(":") + "::/64";
}

export async function reserveFormSource(db: SupabaseClient, request: Request) {
  const key = process.env.PTC_FORM_RATE_SECRET
    || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_KEY;
  if (!key) return respond(503, "Submissions are temporarily unavailable.");
  const hour = Math.floor(Date.now() / 3600000);
  const source = createHmac("sha256", key)
    .update("ptc:form-source:v1:" + hour + ":" + sourceGroup(request))
    .digest("hex");
  const { data, error } = await db.rpc("reserve_form_source", { source });
  if (error) return respond(503, "Submissions are temporarily unavailable.");
  return data === true ? null : respond(429, "Please wait before trying again.");
}
