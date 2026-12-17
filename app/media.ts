export const mediaLabels: Record<string, string> = {
  events: "Event poster",
  organisers: "Organiser photo",
  builders: "Profile picture",
  projects: "Project thumbnail",
  gallery: "Gallery photo",
};
export const mediaPath =
  /^\/api\/media\?key=(events|organisers|builders|projects|gallery|blog)\/[0-9a-f-]{36}\.webp$/;
export const maxBytes = 4 * 1024 * 1024;
export function photoKey(url: string) {
  return "photo_" + url.split("/").pop()!.split(".")[0].replaceAll("-", "");
}
export function eventPhotos(links: Record<string, string>) {
  return Object.entries(links)
    .filter(
      ([k, v]) =>
        mediaPath.test(v) && v.includes("key=events/") && k === photoKey(v),
    )
    .map(([, v]) => v);
}

export const articleLimit = 6;
export function articlePhotos(links: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(links).filter(
      ([label, url]) =>
        /^Article[1-6]$/.test(label) &&
        mediaPath.test(url) &&
        url.includes("key=blog/"),
    ),
  );
}
