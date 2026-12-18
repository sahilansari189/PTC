import { blogPage } from "../../database";
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const offset = Number(params.get("offset"));
  const term = params.get("q")?.trim() || "";
  const tag = params.get("tag") || "";
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > 2147483600 ||
    term.length > 100 ||
    tag.length > 256
  )
    return Response.json(null, { status: 400 });
  try {
    return Response.json(await blogPage({ offset, term, tag }), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return Response.json(null, { status: 503 });
  }
}
