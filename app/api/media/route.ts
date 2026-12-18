import { boundedBody } from "../../bounded-body";
import { database } from "../../database";
import {
  articleLimit,
  photoKey,
  mediaLabels,
  mediaPath,
  maxBytes,
} from "../../media";
import { optimize } from "../../photo";
export const dynamic = "force-dynamic";
const fail = (status: number) => new Response(null, { status });
async function authorized(r: Request) {
  const auth = database("read"),
    server = database("submit");
  const token = r.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token || !auth || !server) return false;
  const {
    data: { user },
  } = await auth.auth.getUser(token);
  if (!user) return false;
  const { data } = await server
    .from("content_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  return !!data;
}
function path(r: Request) {
  const key = new URL(r.url).searchParams.get("key");
  return key && mediaPath.test("/api/media?key=" + key) ? key : null;
}
export async function GET(r: Request) {
  const key = path(r),
    db = database("read"),
    server = database("submit");
  if (!key || !db || !server) return fail(404);
  const { data, error } = await db
    .from("community_content")
    .select("id")
    .eq("published", true)
    .or(mediaReferences(key))
    .limit(1);
  if (error) return fail(503);
  if (!data.length && !(await authorized(r))) return fail(404);
  const image = await server.storage.from("ptc-media").download(key);
  if (!image.data) return fail(404);
  return new Response(image.data, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control":
        data.length && /^(events|gallery)\//.test(key)
          ? "private, max-age=120"
          : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export async function POST(r: Request) {
  if (!(await authorized(r))) return fail(403);
  const kind = new URL(r.url).searchParams.get("kind") || "";
  if (!Object.hasOwn(mediaLabels, kind)) return fail(400);
  const bounded = await boundedBody(r, maxBytes, ["image"]);
  if (bounded instanceof Response) return bounded;
  r = bounded;
  const size = Number(r.headers.get("content-length"));
  if (!size || size > maxBytes) return fail(413);
  let image: Buffer;
  try {
    image = await optimize(
      Buffer.from(await r.arrayBuffer()),
      kind === "builders" || kind === "organisers" ? 800 : 2048,
    );
  } catch {
    return fail(415);
  }
  if (image.length > maxBytes) return fail(413);
  const key = kind + "/" + crypto.randomUUID() + ".webp";
  const { error } = await database("submit")!
    .storage.from("ptc-media")
    .upload(key, image, { contentType: "image/webp", upsert: false });
  return error ? fail(502) : Response.json({ image: "/api/media?key=" + key });
}
export async function DELETE(r: Request) {
  if (!(await authorized(r))) return fail(403);
  const key = path(r);
  if (!key) return fail(400);
  const server = database("submit")!;
  const { data, error } = await server
    .from("community_content")
    .select("id")
    .or(mediaReferences(key))
    .limit(1);
  if (error) return fail(503);
  if (data.length) return fail(409);
  const result = await server.storage.from("ptc-media").remove([key]);
  return fail(result.error ? 502 : 204);
}

function mediaReferences(key: string) {
  // path() limits the key to the storage folder and a UUID filename.
  const url = "/api/media?key=" + key;
  const cover = 'links->>Image.eq."' + url + '"';
  if (key.startsWith("blog/"))
    return [
      cover,
      ...Array.from(
        { length: articleLimit },
        (_, i) => "links->>Article" + (i + 1) + '.eq."' + url + '"',
      ),
    ].join(",");
  return key.startsWith("events/")
    ? cover + ",links->>" + photoKey(url) + '.eq."' + url + '"'
    : cover;
}
