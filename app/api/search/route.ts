import { publicIndex } from "../../database";
export async function GET(request: Request) {
  const term = new URL(request.url).searchParams.get("q")?.trim();
  if (!term) return Response.json([]);
  if (term.length > 100) return Response.json([], { status: 400 });
  const rows = await publicIndex(term);
  return Response.json(rows ?? [], {
    status: rows ? 200 : 503,
    headers: { "Cache-Control": "private, no-store" },
  });
}
