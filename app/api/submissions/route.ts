import { boundedBody } from "../../bounded-body";
import { review, builderId } from "./review";
import { inboxTopic, notifyInbox, notifyMember } from "../../member-events";
import { z } from "zod";
import { database } from "../../database";
import { forms } from "../../data";
import { reserveWriteBudget } from "../../write-budget";
export const dynamic = "force-dynamic";
async function authorize(r: Request) {
  const token = r.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  const auth = database("read"),
    server = database("submit");
  if (!token || !auth || !server || !process.env.INBOX_ADMIN_ID)
    return new Response(null, { status: 403 });
  const {
    data: { user },
  } = await auth.auth.getUser(token);
  if (!user?.email_confirmed_at || user.id !== process.env.INBOX_ADMIN_ID)
    return new Response(null, { status: 403 });
  const member = await server
    .from("content_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!member.data) return new Response(null, { status: 403 });
  return server;
}
export async function GET(r: Request) {
  const server = await authorize(r);
  if (server instanceof Response) return server;
  const params = new URL(r.url).searchParams,
    type = params.get("type") || "join",
    page = Number(params.get("page") || 0);
  if (params.get("watch") === "1")
    return Response.json({ topic: inboxTopic() }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  if (
    !forms.includes(type) ||
    !Number.isSafeInteger(page) ||
    page < 0 ||
    page > 100000
  )
    return new Response(null, { status: 400 });
  const { data, count, error } = await server
    .from("applications")
    .select("id,created_at,payload", { count: "exact" })
    .eq("payload->>type", type)
    .order("created_at", { ascending: false })
    .order("id")
    .range(page * 20, page * 20 + 19);
  if (error) return new Response(null, { status: 503 });

  const profiles = new Map<string, string>();
  if (type === "join" && data.length) {
    const result = await server
      .from("community_content")
      .select("id,published,profile_consent")
      .eq("kind", "builders")
      .in(
        "id",
        data.map((x) => builderId(x.id)),
      );
    if (result.error) return new Response(null, { status: 503 });
    for (const row of result.data)
      profiles.set(
        row.id,
        row.published && row.profile_consent ? "Published" : "Unpublished",
      );
  }
  const rows = data.map((x) => ({
    ...x,
    status:
      profiles.get(builderId(x.id)) ||
      (!x.payload.public
        ? "Private"
        : x.payload.review === "rejected"
          ? "Rejected"
          : "Pending"),
  }));
  return Response.json(
    { rows, count },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(r: Request) {
  const server = await authorize(r);
  if (server instanceof Response) return server;
  const bounded = await boundedBody(r, 4096, ["json"]);
  if (bounded instanceof Response) return bounded;
  r = bounded;
  const budget = await reserveWriteBudget(server, "review", process.env.INBOX_ADMIN_ID!);
  if (budget) return budget;
  const parsed = z
    .object({ id: z.uuid(), decision: z.enum(["approve", "reject", "revoke", "restore"]) })
    .strict()
    .safeParse(await r.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  try {
    return Response.json(
      { profile: await review(server, parsed.data.id, parsed.data.decision,
        async (email) => {
          await Promise.all([notifyMember(server, email), notifyInbox(server, "join")]);
        }) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Review failed." },
      { status: 409, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
