type Format = "json" | "form" | "image";
const mime: Record<Format, RegExp> = {
  json: /^application\/json$/,
  form: /^multipart\/form-data$/,
  image: /^image\/(?:jpeg|png|webp)$/,
};

export async function boundedBody(request: Request, limit: number, formats: Format[]) {
  const fail = (status: number) => new Response(null, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
  const type = request.headers.get("content-type") || "";
  if (!formats.some((format) => mime[format].test(type.split(";")[0].trim().toLowerCase())))
    return fail(415);
  if (Number(request.headers.get("content-length")) > limit) return fail(413);
  const reader = request.body?.getReader();
  if (!reader) return fail(400);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        return fail(413);
      }
      chunks.push(new Uint8Array(chunk.value));
    }
    return new Request(request.url, {
      method: request.method, headers: request.headers, body: new Blob(chunks),
    });
  } catch {
    return fail(400);
  } finally {
    reader.releaseLock();
  }
}
