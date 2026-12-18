import { database, cleanLinks } from "./database";
import type { Item } from "./data";

type Batch = { items: Item[]; tags: string[] };
function unpack(batch: Batch, limit: number, offset = 0) {
  const items = batch.items.slice(0, limit).map((row, i) => ({
    ...row,
    index: offset + i,
    date: row.date ?? "",
    links: cleanLinks(row.links),
  }));
  return {
    items,
    pagination: { tags: batch.tags, more: batch.items.length > limit },
  };
}
export async function boardPage(
  section: string,
  search_text = "",
  category = "",
  skip_rows = 0,
  preview = false,
  device_paths: string[] = [],
) {
  const db = database("read");
  const limit = preview
    ? section === "events"
      ? 3
      : section === "gallery"
        ? 4
        : 6
    : 24;
  if (!db && !process.env.SUPABASE_URL)
    return unpack({ items: [], tags: [] }, limit);
  const response = await db?.rpc("board_page", {
    section,
    search_text,
    category,
    skip_rows,
    preview,
    device_paths,
  });
  if (!response?.data || response.error) throw Error("Board unavailable");
  return unpack(response.data, limit, skip_rows);
}
export async function homeBoards() {
  const db = database("read");
  const response = await db?.rpc("home_boards");
  if ((db || process.env.SUPABASE_URL) && (!response?.data || response.error))
    throw Error("Homepage unavailable");
  return (kind: string) =>
    unpack(
      response?.data?.[kind] ?? { items: [], tags: [] },
      kind === "events" ? 3 : kind === "gallery" ? 4 : 6,
    );
}
