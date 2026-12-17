import { z } from "zod";
import { database } from "../../database";

const article = z
  .object({
    title: z.string().trim().min(2).max(160),
    author: z.string().trim().min(1).max(80),
    tag: z.enum(["Article", "Recap", "Ship log"]),
    body: z.string().trim().min(10).max(30000),
  })
  .strict();
const respond = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (error: string, status = 503) => respond({ error }, status);
async function access(request: Request, admin = false) {
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S+)$/)?.[1];
  const auth = database("read"),
    db = database("submit");
  if (!token || !auth || !db) return fail("Please sign in.", 401);
  const {
    data: { user },
  } = await auth.auth.getUser(token);
  if (!user?.email_confirmed_at || !user.email)
    return fail("Sign in with a verified email.", 403);
  if (admin) {
    const { data } = await db
      .from("content_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!data) return fail("Administrator access required.", 403);
  }
  return { db, owner: user.id };
}
export async function POST(request: Request) {
  const auth = await access(request);
  if (auth instanceof Response) return auth;
  if (Number(request.headers.get("content-length")) > 150000)
    return fail("Article is too large.", 413);
  const parsed = article.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return fail("Check the title, byline and article length.", 400);
  const { db, owner } = auth;
  const { count, error } = await db
    .from("applications")
    .select("id", { head: true, count: "exact" })
    .eq("payload->>type", "article")
    .eq("payload->>owner", owner)
    .gte("created_at", new Date(Date.now() - 86400000).toISOString());
  if (error) return fail("Unable to check submissions.");
  if ((count ?? 0) >= 10)
    return fail("Submission limit reached. Try again tomorrow.", 429);
  const payload = { ...parsed.data, type: "article", review: "pending", owner };
  const result = await db.from("applications").insert({ payload });
  return result.error
    ? fail("Unable to submit. Please retry.")
    : respond({ submitted: true }, 201);
}
export async function GET(request: Request) {
  const admin = new URL(request.url).searchParams.get("review") === "1";
  const auth = await access(request, admin);
  if (auth instanceof Response) return auth;
  const { db, owner } = auth;
  let query = db
    .from("applications")
    .select("id,created_at,payload")
    .eq("payload->>type", "article");
  query = admin
    ? query.in("payload->>review", ["pending", "publishing"])
    : query.eq("payload->>owner", owner);
  const { data, error } = await query
    .order("created_at", { ascending: !admin })
    .limit(50);
  if (error) return fail("Could not load submissions.");
  return respond(
    data.map(({ id, created_at, payload: p }) => ({
      id,
      created_at,
      title: p.title,
      tag: p.tag,
      author: p.author,
      review: p.review,
      ...(admin ? { body: p.body } : {}),
    })),
  );
}

export async function PATCH(request: Request) {
  const auth = await access(request, true);
  if (auth instanceof Response) return auth;
  const parsed = z
    .object({ id: z.uuid(), decision: z.enum(["approve", "reject"]) })
    .strict()
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Invalid decision.", 400);
  const { db } = auth,
    { id, decision } = parsed.data;
  const { data: row, error } = await db
    .from("applications")
    .select("payload,created_at")
    .eq("id", id)
    .eq("payload->>type", "article")
    .maybeSingle();
  if (error || !row) return fail("Submission unavailable.", 404);
  const p = row.payload;
  const review = (from: string, to: string) =>
    db
      .from("applications")
      .update({ payload: { ...p, review: to } })
      .eq("id", id)
      .eq("payload->>type", "article")
      .eq("payload->>review", from)
      .select("id")
      .maybeSingle();
  // Only one decision may claim a pending submission. A retry can finish an interrupted publication.
  if (p.review === "pending") {
    const claim = await review(
      "pending",
      decision === "approve" ? "publishing" : "rejected",
    );
    if (!claim.data)
      return fail("Another review is in progress. Refresh the queue.", 409);
    if (decision === "reject") return respond({ review: "rejected" });
  } else if (p.review !== "publishing" || decision !== "approve")
    return fail("Already reviewed.", 409);
  const slug =
    (p.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 75)
      .replace(/^-|-$/g, "") || "article") +
    "-" +
    id.slice(0, 8);
  const entry = {
    id,
    kind: "blog",
    slug,
    name: p.title,
    body: p.body,
    author: p.author,
    tag: p.tag,
    published: true,
    date: new Date(Date.parse(row.created_at) + 19800000)
      .toISOString()
      .slice(0, 10),
  };
  const result = await db
    .from("community_content")
    .insert(entry)
    .select()
    .single();
  let saved = result.data;
  if (result.error?.code === "23505") {
    const check = await db
      .from("community_content")
      .select("*")
      .eq("id", id)
      .eq("kind", "blog")
      .eq("slug", slug)
      .maybeSingle();
    saved = check.data;
  }
  if (!saved) return fail("Publication incomplete. Retry approval.");
  const done = await review("publishing", "approved");
  if (done.error)
    return fail("Article published. Retry approval to finish the review.");
  return respond({ review: "approved", entry: saved });
}
