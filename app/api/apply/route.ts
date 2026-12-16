import { optimize } from "../../photo";
import { notifyInbox, notifyMember } from "../../member-events";
import { maxBytes } from "../../media";
import { schema } from "../../schema";
import { database } from "../../database";
export async function POST(r: Request) {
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
      raw = JSON.parse(String(form.get("payload")));
      file = form.get("photo");
    } else raw = await r.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const data = schema.safeParse(raw);
  if (!data.success) return new Response(null, { status: 400 });
  const db = database("submit");
  if (!db) return new Response(null, { status: 503 });

  let key = "";
  if (file !== null) {
    if (
      !(file instanceof File) ||
      data.data.type !== "join" ||
      !data.data.public
    )
      return new Response(null, { status: 400 });
    if (file.size > maxBytes) return new Response(null, { status: 413 });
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
  const payload = key
    ? { ...data.data, photo: "/api/media?key=" + key }
    : data.data;
  const { error } = await db.from("applications").insert({ payload });
  if (error && key) await db.storage.from("ptc-media").remove([key]);
  if (!error) await Promise.all([
    notifyInbox(db, payload.type),
    payload.type === "join" && notifyMember(db, payload.email),
  ]);
  return new Response(null, { status: error ? 500 : 201 });
}
