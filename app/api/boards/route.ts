import { boundedBody } from "../../bounded-body";
import { z } from "zod";
import { boardPage } from "../../boards";

const requestSchema = z.object({
  kind: z.enum([
    "explore",
    "events",
    "gallery",
    "builders",
    "projects",
    "opportunities",
    "recaps",
    "ship-log",
    "challenges",
  ]),
  q: z.string().max(100),
  tag: z.string().max(256),
  offset: z.number().int().min(0).max(2147483600),
  home: z.boolean(),
  paths: z.array(z.string().max(512)).max(5000),
});
export async function POST(request: Request) {
  const bounded = await boundedBody(request, 512 * 1024, ["json"]);
  if (bounded instanceof Response) return bounded;
  request = bounded;
  const input = requestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json(null, { status: 400 });
  const { kind, q, tag, offset, home, paths } = input.data;
  try {
    const { items, pagination } = await boardPage(
      kind,
      q,
      tag,
      offset,
      home,
      paths,
    );
    return Response.json(
      { items, more: pagination.more },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json(null, { status: 503 });
  }
}
