import type { Metadata } from "next";
import { lookupDetail } from "../database";
import { hasDetail, excerpt } from "../data";

const descriptions: Record<string, [string, string]> = {
  recaps: ["Recaps", "What was said at each Prayagraj Tech Community event."],
  "ship-log": ["Ship log", "What local builders built, broke and learned."],
  challenges: ["Challenges", "Community challenges, themes and deadlines."],
  events: [
    "Events",
    "Find upcoming tech meetups in Prayagraj and browse past events, hosts, venues and photos.",
  ],
  explore: [
    "Explore",
    "Discover community articles, projects and opportunities from Prayagraj.",
  ],
  builders: [
    "Builders",
    "Meet developers, designers and founders in Prayagraj and explore their interests and public profiles.",
  ],
  projects: [
    "Projects",
    "Explore projects by local builders and find teams looking for contributors.",
  ],
  gallery: [
    "Gallery",
    "Browse photos from Prayagraj Tech Community meetups and events.",
  ],
  opportunities: [
    "Opportunities",
    "Find opportunities shared with the Prayagraj tech community.",
  ],
  about: [
    "About",
    "Meet the organising team and learn how the community supports builders in Prayagraj.",
  ],
  blog: [
    "Blog",
    "Read articles and updates from the Prayagraj tech community.",
  ],
  join: [
    "Join the community",
    "Register with Prayagraj Tech Community and choose whether to share a public builder profile.",
  ],
  volunteer: ["Volunteer", "Help organise a local tech meetup in Prayagraj."],
  speak: [
    "Speak at an event",
    "Propose a talk for a Prayagraj Tech Community event.",
  ],
  partner: [
    "Partner with us",
    "Get in touch with the organisers about partnering with Prayagraj Tech Community.",
  ],
  contact: [
    "Contact",
    "Send a message to the Prayagraj Tech Community organisers.",
  ],
  submit: [
    "Submit a project",
    "Share your project with the community in Prayagraj.",
  ],
  "code-of-conduct": [
    "Code of conduct",
    "Read the community guidelines for respectful participation and reporting concerns.",
  ],
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}): Promise<Metadata> {
  const path = (await params).slug?.join("/") || "";
  const alternates = { canonical: "/" + path };
  if (!path) return { alternates };
  const detail = path.includes("/")
    ? (await lookupDetail(path)).items.find((x) => hasDetail(x))
    : undefined;
  if (detail) alternates.canonical = detail.path;
  const values = detail
    ? [
        detail.kind === "events"
          ? detail.name + " (" + detail.date + ")"
          : detail.name,
        excerpt(detail.body).slice(0, 155).trim() ||
          `${detail.name} on Prayagraj Tech Community.`,
      ]
    : descriptions[path];
  if (!values) return { robots: { index: false } };
  const title = values[0] + " | Prayagraj Tech Community";
  const description = values[1];
  return {
    title,
    description,
    alternates,
    openGraph: {
      type: detail?.kind === "blog" ? "article" : "website",
      title,
      description,
      url: alternates.canonical,
      siteName: "Prayagraj Tech Community",
      locale: "en_IN",
    },
  };
}
