import { boundedBody } from "../../bounded-body";
import { storeSubmission } from "../../submission-store";
import { optimize } from "../../photo";
import { notifyInbox, notifyMember } from "../../member-events";
import { maxBytes } from "../../media";
import { contactSchema, submissionSchema } from "../../schema";
import { database } from "../../database";
import { reserveWriteBudget } from "../../write-budget";
import { reserveFormSource } from "../../form-guard";
export async function POST(r: Request) {
  const bounded = await boundedBody(r, maxBytes + 65536, ["form", "json"]);
  if (bounded instanceof Response) return bounded;
  r = bounded;
  const multipart = r.headers
    .get("content-type")
    ?.startsWith("multipart/form-data");
  if (Number(r.headers.get("content-length")) > maxBytes + 65536)
    return new Response(null, { status: 413 });
  let raw: unknown,
    file: FormDataEntryValue | null = null;
  try {
    if (multipart) {
      const form = await r.formData();
      if (form.getAll("payload").length !== 1 || form.getAll("photo").length > 1 ||
          [...form.keys()].some(key => !["payload", "photo"].includes(key)))
        return new Response(null, { status: 400 });
      raw = JSON.parse(String(form.get("payload")));
      file = form.get("photo");
    } else raw = await r.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const data = (
    raw && typeof raw === "object" && "type" in raw && raw.type === "contact"
      ? contactSchema
      : submissionSchema
  ).safeParse(raw);
  if (!data.success) return new Response(null, { status: 400 });
  const db = database("submit");
  if (!db) return new Response(null, { status: 503 });
  const sourceBudget = await reserveFormSource(db, r);
  if (sourceBudget) return sourceBudget;
  let verifiedJoin: { email: string; verified_member: string } | undefined;
  if (data.data.type === "join") {
    const token = r.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
    if (!token) return new Response(null, { status: 401 });
    const auth = database("read");
    if (!auth) return new Response(null, { status: 503 });
    const { data: { user }, error } = await auth.auth.getUser(token);
    if (error && (!error.status || error.status >= 500))
      return new Response(null, { status: 503 });
    if (!user?.email_confirmed_at || !user.email)
      return new Response(null, { status: 403 });
    const email = user.email.toLowerCase();
    if (data.data.email.toLowerCase() !== email)
      return new Response(null, { status: 403 });
    verifiedJoin = { email, verified_member: user.id };
  }
  const budget = await reserveWriteBudget(db, "form", null);
  if (budget) return budget;

  let key = "";
  if (file !== null) {
    if (
      !(file instanceof File) ||
      data.data.type !== "join" ||
      !("public" in data.data && data.data.public)
    )
      return new Response(null, { status: 400 });
    if (file.size > maxBytes) return new Response(null, { status: 413 });
    const mediaBudget = await reserveWriteBudget(db, "media", null, maxBytes);
    if (mediaBudget) return mediaBudget;
    let photo: Buffer;
    try {
      photo = await optimize(Buffer.from(await file.arrayBuffer()), 800);
    } catch {
      return new Response(null, { status: 415 });
    }
    key = "builders/" + crypto.randomUUID() + ".webp";
    const result = await db.storage
      .from("ptc-media")
      .upload(key, photo, { contentType: "image/webp", upsert: false });
    if (result.error) return new Response(null, { status: 502 });
  }
  const payload = {
    ...data.data,
    ...verifiedJoin,
    ...(key ? { photo: "/api/media?key=" + key } : {}),
  };
  const error = await storeSubmission(db, payload, key ? [key] : []);
  if (verifiedJoin && (error?.code === "PT409" || error?.code === "23505"))
    return new Response(null, { status: 409, headers: { "Cache-Control": "private, no-store" } });
  if (error?.code === "PT409" || error?.code === "PT429")
    return new Response(null, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  if (error)
    console.error("application.insert", {
      code: error.code,
      requestId: crypto.randomUUID(),
    });
  if (!error)
    await Promise.all([
      notifyInbox(db, payload.type),
      payload.type === "join" && notifyMember(db, payload.email),
    ]);
  return new Response(null, { status: error ? 503 : 201,
    headers: { "Cache-Control": "private, no-store" } });
}
