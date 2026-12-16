import type { Item } from "./data";
import { eventPhotos } from "./media";

// The public catalog already excludes drafts. Derive album photos here so
// removing a photo or unpublishing its event needs no second database write.
export function galleryItems(items: Item[]) {
  const result: Item[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const sources =
      item.kind === "events"
        ? eventPhotos(item.links)
        : item.kind === "gallery"
          ? [item.links.Image]
          : [];
    for (const image of sources) {
      if (!image || seen.has(image)) continue;
      seen.add(image);
      result.push(
        item.kind === "gallery"
          ? item
          : {
              ...item,
              kind: "gallery",
              tag: "Events",
              body: "",
              path: item.path + "#" + image.split("/").pop(),
              links: { Image: image },
              index: result.length,
            },
      );
    }
  }
  return result;
}
