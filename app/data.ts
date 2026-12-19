export const nav = [
  "Home",
  "Events",
  "Explore",
  "Gallery",
  "Builders",
  "Projects",
  "Opportunities",
  "About",
];
export const forms = [
  "join",
  "volunteer",
  "speak",
  "partner",
  "contact",
  "submit",
];
export const collections: Record<
  string,
  { source: string; tag: RegExp; empty: string }
> = {
  recaps: {
    source: "blog",
    tag: /^(event[ -])?recaps?$/i,
    empty: "No event recaps yet.",
  },
  "ship-log": {
    source: "blog",
    tag: /^ship[ -]?logs?$/i,
    empty: "No ship log entries yet.",
  },
  challenges: {
    source: "opportunities",
    tag: /^challenges?$/i,
    empty: "No challenges yet.",
  },
};
export const pages = [
  "",
  ...nav.slice(1).map((x) => x.toLowerCase()),
  ...forms,
  "blog",
  ...Object.keys(collections),
  "privacy",
  "terms",
  "code-of-conduct",
];
export function directory(items: Item[], kind: "organisers" | "socials") {
  return items
    .filter((item) => item.kind === kind)
    .sort(
      (a, b) =>
        Number(a.author || 0) - Number(b.author || 0) ||
        a.name.localeCompare(b.name),
    );
}
export function socialUrl(value: string) {
  return (
    /^https:\/\//i.test(value) &&
    URL.canParse(value) &&
    !new URL(value).username &&
    !new URL(value).password
  );
}
export const stats: Record<string, number> = {};
export const titles: Record<string, string> = {
  events: "Get out of the group chat.",
  explore: "What’s happening in the community?",
  builders: "Meet the people building Prayagraj.",
  projects: "Built here. Shared with the world.",
  gallery: "You had to be there.",
  opportunities: "Your next opportunity might be closer than you think.",
  blog: "Community articles",
  recaps: "Recaps",
  "ship-log": "Ship log",
  challenges: "Challenges",
};
export type Item = {
  kind: string;
  name: string;
  tag: string;
  body: string;
  path: string;
  starts_at?: string | null;
  ends_at?: string | null;
  date: string;
  online: boolean;
  links: Record<string, string>;
  author: string;
  authorProfile?: { name: string; username: string; image?: string } | null;
  index: number;
  featured?: boolean;
  open?: boolean;
  votes?: number;
  venue?: string;
};

type Entry = Pick<Item, "name" | "tag" | "body"> &
  Partial<Omit<Item, "kind" | "index" | "path">> & {
    slug: string;
    public?: boolean;
  };
export const content: Record<keyof typeof emptyMessages, Entry[]> = {
  events: [],
  builders: [],
  projects: [],
  blog: [],
  gallery: [],
  opportunities: [],
};
export const emptyMessages = {
  events: "No events announced yet.",
  builders: "No public profiles yet.",
  projects: "No projects published yet.",
  blog: "No articles published yet.",
  gallery: "No photos published yet.",
  opportunities: "No opportunities posted yet.",
};
export const items: Item[] = Object.entries(content).flatMap(
  ([kind, entries]) =>
    entries
      .filter((e) => kind !== "builders" || e.public === true)
      .map((entry, index) => ({
        date: "",
        author: "",
        online: false,
        links: {},
        ...entry,
        kind,
        index,
        path: "/" + kind + "/" + entry.slug,
      })),
);
export const hasDetail = (x: Item) =>
  ["projects", "events", "builders", "blog"].includes(x.kind);

export function excerpt(body: string) {
  return body
    .replace(/\[image:[1-6]\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
