import { boundedBody } from "../../bounded-body";
import { database } from "../../database";
import { memberTopic } from "../../member-events";
import { builderId } from "../submissions/review";
import { maxBytes, mediaPath } from "../../media";
import { optimize } from "../../photo";
import { schema } from "../../schema";
import { usernameIssue } from "../../username";
import { z } from "zod";
import { reserveWriteBudget } from "../../write-budget";
export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (error: string, status = 400) => json({ error }, status);
const fields = schema
  .pick({
    name: true,

    interests: true,
    github: true,
    linkedin: true,
  })
  .extend({
    username: z.string().trim().toLowerCase().optional(),
    previousSlug: z.string().optional(),
    role: z.string().trim().min(2).max(160),
    showEmail: z.boolean(),
    open: z.boolean(),
    removeImage: z.boolean(),
  })
  .strict();
const unavailable = () =>
  fail("Unable to load your profile. Please try again.", 503);
async function handle(r: Request) {
  const token = r.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return fail("Please sign in.", 401);
  const auth = database("read"),
    server = database("submit");
  if (!auth || !server) return unavailable();
  const {
    data: { user },
  } = await auth.auth.getUser(token);
  if (!user?.email || !user.email_confirmed_at)
    return fail("Confirm your email and sign in again.", 403);
  const email = user.email.toLowerCase();

  const link = await server.rpc("resolve_registration", { member: user.id });
  if (link.error)
    return link.error.code === "PT409"
      ? fail("Registration needs organizer review.", 409)
      : unavailable();
  if (!link.data)
    return r.method === "GET"
      ? json({ status: "unregistered", topic: memberTopic(email) })
      : fail("No linked profile.", 403);
  const { data: registration, error: lookupError } = await server
    .from("applications")
    .select("id,payload")
    .eq("id", link.data)
    .eq("payload->>type", "join")
    .single();
  if (lookupError || !registration) return unavailable();
  const ids = [builderId(registration.id)];
  const profiles = await server
    .from("community_content")
    .select("id,name,tag,body,slug,links,open,published,profile_consent")
    .eq("kind", "builders")
    .in("id", ids);
  if (profiles.error) return unavailable();
  const profile = profiles.data[0];
  const p = registration.payload;
  const linkedTopic = memberTopic(p.email);
  if (!p.public || !profile || !profile.profile_consent || !profile.published) {
    if (r.method !== "GET")
      return fail("Only published profiles can be edited.", 403);
    return json({
      topic: linkedTopic,
      status: !p.public
        ? "private"
        : profile
          ? "unpublished"
          : p.review === "rejected"
            ? "rejected"
            : "pending",
    });
  }
  const view = (row: typeof profile) => ({
    status: "published",
    name: row.name,
    role: row.tag,
    interests: row.body,
    slug: row.slug,
    open: row.open,
    github: row.links.GitHub || "",
    linkedin: row.links.LinkedIn || "",
    image: row.links.Image || "",
    showEmail: row.links.Email?.toLowerCase() === "mailto:" + email,
  });
  if (r.method === "GET") {
    const candidate = new URL(r.url).searchParams
      .get("username")
      ?.trim()
      .toLowerCase();
    if (candidate === undefined)
      return json({ ...view(profile), topic: linkedTopic });
    if (candidate === profile.slug) return json({ available: true });
    const issue = usernameIssue(candidate);
    if (issue) return fail(issue);
    const match = await server
      .from("builder_aliases")
      .select("builder_id")
      .eq("slug", candidate)
      .maybeSingle();
    if (match.error) return unavailable();
    return json({
      available: !match.data || match.data.builder_id === profile.id,
    });
  }
  const bounded = await boundedBody(r, maxBytes + 65536, ["form"]);
  if (bounded instanceof Response) return bounded;
  r = bounded;
  const size = Number(r.headers.get("content-length"));
  if (!size || size > maxBytes + 65536)
    return fail("Upload a picture up to 4 MB.", 413);
  const quota = await server.rpc("member_write_allowed", { owner_id: user.id });
  if (quota.error) return unavailable();
  if (quota.data !== true) return fail("Please wait a minute before saving again.", 429);
  const form = await r.formData().catch(() => null);
  if (
    !form ||
    Array.from(form.keys()).some((k) => !["profile", "photo"].includes(k)) ||
    form.getAll("profile").length !== 1 || form.getAll("photo").length > 1
  )
    return fail("Invalid request.");
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("profile")));
  } catch {
    return fail("Invalid profile.");
  }
  const parsed = fields.safeParse(raw);
  if (!parsed.success) return fail("Check your profile fields.");
  const v = parsed.data;
  const slug = v.username ?? profile.slug;
  if (v.username !== undefined && v.previousSlug !== profile.slug)
    return fail("Your profile URL changed. Refresh before saving.", 409);
  if (slug !== profile.slug) {
    const issue = usernameIssue(slug);
    if (issue) return fail(issue);
  }
  const phone = String(p.phone || "")
    .replace(/\D/g, "")
    .slice(-10);
  const linkedin = v.linkedin?.split(/[?#]/)[0];
  if (
    [v.name, v.role, v.interests].some((x) =>
      /@|(?:\d\D*){7}|https?:|wa\.me|whatsapp\.com/i.test(x),
    ) ||
    (phone &&
      [v.github, linkedin, v.showEmail ? email : ""].some((x) =>
        x?.replace(/\D/g, "").includes(phone),
      ))
  )
    return fail(
      "Keep contact details out of public text and phone numbers out of links.",
    );
  const links = { ...profile.links };
  delete links.GitHub;
  delete links.LinkedIn;
  delete links.Email;
  if (v.github) links.GitHub = v.github;
  if (linkedin) links.LinkedIn = linkedin;
  if (v.showEmail) {
    if (!/^[^\s@?&#%]+@[^\s@?&#%]+$/.test(email))
      return fail("This address cannot be used as a public link.");
    links.Email = "mailto:" + email;
  }
  const old = links.Image;
  if (v.removeImage) delete links.Image;
  const file = form.get("photo"),
    bucket = server.storage.from("ptc-media");
  let key = "";
  if (file !== null) {
    if (!(file instanceof File) || file.size > maxBytes)
      return fail("Choose an image up to 4 MB.");
    const budget = await reserveWriteBudget(server, "media", user.id, maxBytes);
    if (budget) return budget;
    let photo: Buffer;
    try {
      photo = await optimize(Buffer.from(await file.arrayBuffer()), 800);
    } catch {
      return fail("Choose a still JPEG, PNG or WebP up to 36 megapixels.");
    }
    key = "builders/" + crypto.randomUUID() + ".webp";
    const upload = await bucket.upload(key, photo, {
      contentType: "image/webp",
      upsert: false,
    });
    if (upload.error) return fail("Photo upload failed. Please retry.", 502);
    links.Image = "/api/media?key=" + key;
  }
  const saved = await server
    .from("community_content")
    .update({
      slug,
      name: v.name,
      tag: v.role,
      body: v.interests,
      open: v.open,
      links,
    })
    .eq("id", builderId(registration.id))
    .eq("slug", profile.slug)
    .eq("name", profile.name)
    .eq("tag", profile.tag)
    .eq("open", profile.open)
    .eq("kind", "builders")
    .eq("profile_consent", true)
    .eq("published", true)
    .eq("links", JSON.stringify(profile.links))
    .select("id,name,tag,body,slug,links,open,published,profile_consent")
    .maybeSingle();
  if (saved.error || !saved.data) {
    if (key) {
      const check = await server
        .from("community_content")
        .select("id")
        .eq("links->>Image", links.Image)
        .limit(1);
      if (!check.error && !check.data.length) await bucket.remove([key]);
    }
    if (saved.error?.code === "23505")
      return fail("That username is taken. Try another.", 409);
    return fail("Unable to save. Refresh your profile and try again.", 409);
  }
  if (
    old !== links.Image &&
    mediaPath.test(old) &&
    old.startsWith("/api/media?key=builders/")
  ) {
    const refs = await server
      .from("community_content")
      .select("id")
      .eq("links->>Image", old)
      .limit(1);
    if (!refs.error && !refs.data.length)
      await bucket.remove([old.split("=")[1]]);
  }
  return json(view(saved.data));
}
export const GET = handle;
export const POST = handle;
