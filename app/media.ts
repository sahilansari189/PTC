export const mediaLabels: Record<string, string> = {
  events: "Event poster",
  builders: "Profile picture",
  projects: "Project thumbnail",
  gallery: "Gallery photo",
};
export const mediaPath =
  /^\/api\/media\?key=(events|builders|projects|gallery)\/[0-9a-f-]{36}\.webp$/;
export const maxBytes = 4 * 1024 * 1024;
