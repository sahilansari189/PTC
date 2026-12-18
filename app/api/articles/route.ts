import { boundedBody } from "../../bounded-body";
import { storeSubmission, discardDraftFiles } from "../../submission-store";
import { articleLimit, maxBytes } from "../../media";
import { optimize } from "../../photo";
import { z } from "zod";
import { database } from "../../database";
import { reserveWriteBudget } from "../../write-budget";
import { builderId } from "../submissions/review";
import type { SupabaseClient } from "@supabase/supabase-js";

const article = z
  .object({
    live: z
      .url({ protocol: /^https$/ })
      .max(2048)
      .optional(),
    title: z.string().trim().min(2).max(160),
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
async function publicAuthor(db: SupabaseClient, owner: string) {
  const link = await db.rpc("resolve_registration", { member: owner });
  if (link.error)
    return fail("Unable to load your publishing profile. Please retry.");
  if (!link.data) return null;
  const { data, error } = await db
    .from("community_content")
    .select("id,name,slug,links")
    .eq("id", builderId(link.data))
    .eq("kind", "builders")
    .eq("published", true)
    .eq("profile_consent", true)
    .maybeSingle();
  if (error)
    return fail("Unable to load your publishing profile. Please retry.");
  return data
    ? {
        id: data.id,
        name: data.name,
        username: data.slug,
        image: data.links?.Image || "",
      }
    : null;
}
export async function POST(request: Request) {
  const auth = await access(request);
  if (auth instanceof Response) return auth;
  const bounded = await boundedBody(request, maxBytes + 200000, [
    "form",
    "json",
  ]);
  if (bounded instanceof Response) return bounded;
  request = bounded;
  if (Number(request.headers.get("content-length")) > maxBytes + 200000)
    return fail("Article is too large.", 413);
  let input: unknown;
  let files: File[] = [];
  try {
    if (
      request.headers.get("content-type")?.startsWith("multipart/form-data")
    ) {
      const form = await request.formData();
      if (
        form.getAll("payload").length !== 1 ||
        [...form.keys()].some((key) => !["payload", "image"].includes(key))
      )
        return fail("Invalid submission.", 400);
      input = JSON.parse(String(form.get("payload")));
      const parts = form.getAll("image");
      if (!parts.every((part) => part instanceof File))
        return fail("Invalid image.", 400);
      files = parts;
    } else input = await request.json();
  } catch {
    return fail("Invalid submission.", 400);
  }
  const parsed = article.safeParse(input);
  if (!parsed.success) return fail("Check the title and article length.", 400);
  const { tag, live, body } = parsed.data;
  if ((tag !== "Ship log" && live) || (tag === "Ship log" && files.length))
    return fail("Check the attachments for this post.", 400);
  if (
    files.length > articleLimit ||
    files.reduce((n, f) => n + f.size, 0) > maxBytes
  )
    return fail("Use up to six images totalling 4 MB.", 413);
  if (files.length) {
    const markers: string[] = body.match(/\[image:\d+\]/g) ?? [];
    if (
      markers.length !== files.length ||
      files.some((_, i) => !markers.includes("[image:" + (i + 1) + "]")) ||
      body.replace(/\[image:\d+\]/g, "").trim().length < 10
    )
      return fail(
        "Add at least 10 characters of text and keep each image in the post.",
        400,
      );
  }
  const { db, owner } = auth;
  const identity = await publicAuthor(db, owner);
  if (identity instanceof Response) return identity;
  if (!identity)
    return fail(
      "An approved public builder profile is required to publish.",
      403,
    );
  const budget = await reserveWriteBudget(db, "article", owner);
  if (budget) return budget;
  if (files.length) {
    const mediaBudget = await reserveWriteBudget(
      db,
      "media",
      owner,
      files.length * maxBytes,
    );
    if (mediaBudget) return mediaBudget;
  }
  const { count, error } = await db
    .from("applications")
    .select("id", { head: true, count: "exact" })
    .eq("payload->>type", "article")
    .eq("payload->>owner", owner)
    .gte("created_at", new Date(Date.now() - 86400000).toISOString());
  if (error) return fail("Unable to check submissions.");
  if ((count ?? 0) >= 10)
    return fail("Submission limit reached. Try again tomorrow.", 429);
  const images: string[] = [];
  const keys = () => images.map((url) => url.split("=")[1]);
  const cleanup = () => discardDraftFiles(db, keys());
  for (const file of files) {
    let image: Buffer;
    try {
      image = await optimize(Buffer.from(await file.arrayBuffer()), 1800);
    } catch {
      await cleanup();
      return fail("Choose a still JPEG, PNG or WebP up to 36 megapixels.", 415);
    }
    const key = "blog/" + crypto.randomUUID() + ".webp";
    const upload = await db.storage
      .from("ptc-media")
      .upload(key, image, { contentType: "image/webp", upsert: false });
    if (upload.error) {
      await cleanup();
      return fail("Image upload failed. Please retry.");
    }
    images.push("/api/media?key=" + key);
  }
  const payload = {
    images,
    ...parsed.data,
    author: identity.name.trim().slice(0, 80),
    author_id: identity.id,
    type: "article",
    review: "pending",
    owner,
  };
  const writeError = await storeSubmission(db, payload, keys());
  if (writeError?.code === "PT429")
    return fail("Submission limit reached. Try again later.", 429);
  return writeError
    ? fail("Unable to submit. Please retry.")
    : respond({ submitted: true }, 201);
}
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const admin = params.get("review") === "1";
  const auth = await access(request, admin);
  if (auth instanceof Response) return auth;
  const { db, owner } = auth;
  if (params.get("author") === "1" && !admin) {
    const identity = await publicAuthor(db, owner);
    if (identity instanceof Response) return identity;
    return respond({
      profile: identity
        ? {
            name: identity.name,
            username: identity.username,
            image: identity.image,
          }
        : null,
    });
  }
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
      body: p.body,
      images: p.images,
      live: p.live,
    })),
  );
}

export async function PATCH(request: Request) {
  const auth = await access(request, true);
  if (auth instanceof Response) return auth;
  const bounded = await boundedBody(request, 4096, ["json"]);
  if (bounded instanceof Response) return bounded;
  request = bounded;
  const parsed = z
    .object({ id: z.uuid(), decision: z.enum(["approve", "reject"]) })
    .strict()
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Invalid decision.", 400);
  const { db } = auth,
    { id, decision } = parsed.data;
  const budget = await reserveWriteBudget(db, "review", auth.owner);
  if (budget) return budget;
  const { data: row, error } = await db
    .from("applications")
    .select("payload,created_at")
    .eq("id", id)
    .eq("payload->>type", "article")
    .maybeSingle();
  if (error || !row) return fail("Submission unavailable.", 404);
  const p = row.payload;
  if (decision === "approve") {
    if (typeof p.owner !== "string")
      return fail("This submission needs a verified author profile.", 409);
    const identity = await publicAuthor(db, p.owner);
    if (identity instanceof Response) return identity;
    if (!identity)
      return fail(
        "This submission needs a verified public builder profile before approval.",
        409,
      );
  }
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
    if (decision === "reject") {
      if (p.images?.length) {
        const removed = await discardDraftFiles(
          db,
          p.images.map((url: string) => url.split("=")[1]),
        );
        if (!removed)
          return respond({
            review: "rejected",
            warning: "Rejected, but private image cleanup failed.",
          });
      }
      return respond({ review: "rejected" });
    }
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
    links: p.live
      ? { "View live project": p.live }
      : Object.fromEntries(
          (p.images ?? []).map((url: string, i: number) => [
            "Article" + (i + 1),
            url,
          ]),
        ),
    published: true,
    date: new Date(Date.parse(row.created_at) + 19800000)
      .toISOString()
      .slice(0, 10),
  };
  const prior = await db
    .from("community_content")
    .select("*")
    .eq("id", id)
    .eq("kind", "blog")
    .maybeSingle();
  if (prior.error) return fail("Publication incomplete. Retry approval.");
  const result = prior.data
    ? prior.data.published
      ? { data: prior.data, error: null }
      : await db
          .from("community_content")
          .update({
            name: entry.name,
            body: entry.body,
            tag: entry.tag,
            links: entry.links,
            published: true,
          })
          .eq("id", id)
          .eq("kind", "blog")
          .eq("published", false)
          .select()
          .maybeSingle()
    : await db.from("community_content").insert(entry).select().single();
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

const revision = z
  .object({
    id: z.uuid(),
    title: article.shape.title,
    body: article.shape.body,
    live: article.shape.live,
  })
  .strict();

async function change(request: Request, operation: "revise" | "withdraw") {
  const auth = await access(request);
  if (auth instanceof Response) return auth;
  const bounded = await boundedBody(request, 150000, ["json"]);
  if (bounded instanceof Response) return bounded;
  const input = await bounded.json().catch(() => null);
  const parsed =
    operation === "revise"
      ? revision.safeParse(input)
      : z.object({ id: z.uuid() }).strict().safeParse(input);
  if (!parsed.success) return fail("Invalid request.", 400);
  const { db, owner } = auth;
  const row = await db
    .from("applications")
    .select("payload")
    .eq("id", parsed.data.id)
    .eq("payload->>type", "article")
    .eq("payload->>owner", owner)
    .maybeSingle();
  if (row.error) return fail("Unable to load submission.");
  if (!row.data) return fail("Submission unavailable.", 404);
  const payload = row.data.payload;
  let title: string | null = null,
    body: string | null = null,
    live: string | null = null;
  if (operation === "revise") {
    const fields = revision.safeParse(input);
    if (!fields.success) return fail("Invalid request.", 400);
    title = fields.data.title;
    body = fields.data.body;
    live = fields.data.live ?? null;
    const expected = Array.isArray(payload.images) ? payload.images.length : 0;
    const markers: string[] = fields.data.body.match(/\[image:\d+\]/g) ?? [];
    if (
      markers.length !== expected ||
      Array.from(
        { length: expected },
        (_, i) => "[image:" + (i + 1) + "]",
      ).some((marker) => !markers.includes(marker)) ||
      (payload.tag !== "Ship log" && live)
    )
      return fail("Keep the existing images in your revision.", 400);
    const budget = await reserveWriteBudget(db, "article", owner);
    if (budget) return budget;
  }
  const result = await db.rpc("change_owned_article", {
    actor: owner,
    submission: parsed.data.id,
    operation,
    title,
    body,
    live,
  });
  if (result.error) {
    const status =
      result.error.code === "PT404"
        ? 404
        : result.error.code === "PT409"
          ? 409
          : result.error.code === "PT429"
            ? 429
            : result.error.code === "42501"
              ? 403
              : 503;
    return fail(
      status === 429
        ? "Submission limit reached."
        : "Unable to change this submission. Please refresh.",
      status,
    );
  }
  return respond(result.data);
}
export const PUT = (request: Request) => change(request, "revise");
export const DELETE = (request: Request) => change(request, "withdraw");
