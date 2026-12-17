import Link from "next/link";
import { MoveUpRight, Plus } from "lucide-react";

const pages = {
  "ship-log": {
    label: "Every day, three lines",
    title: "Ship log",
    intro:
      "What builders built today, what broke and what they learned. A few lines each, no polish needed.",
    note: "Built something today?",
    link: "Log it from your dashboard",
    empty: "The log starts with you",
    hint: "A few lines on what you built, what broke and what you learned today.",
    button: "Write today’s log",
    href: "/dashboard?write=ship-log",
  },
  challenges: {
    label: "One theme, one deadline",
    title: "Challenges",
    intro:
      "A theme, a deadline, and something real at the end. Pick a challenge and share what you build.",
    note: "Up for a challenge?",
    link: "Join the community",
    empty: "The first challenge is being set",
    hint: "Join the community and check back here for the first brief.",
    button: "Join us",
    href: "/join",
  },
  blog: {
    label: "From the community",
    title: "Community articles",
    intro: "Guides, breakdowns and stories from builders in Prayagraj.",
    note: "Have a story to share?",
    link: "Write an article",
    empty: "Share the first article",
    hint: "Tell the community about a project, a lesson or a problem you solved.",
    button: "Write an article",
    href: "/dashboard?write=article",
  },
  recaps: {
    label: "Back from the meetup",
    title: "Recaps",
    intro: "Talks, conversations and takeaways from community events.",
    note: "Were you there?",
    link: "Write a recap",
    empty: "Share the first recap",
    hint: "Tell other builders what you took away from a community event.",
    button: "Write a recap",
    href: "/dashboard?write=recap",
  },
};
export type Desk = keyof typeof pages;
function Sketch({ desk = false }: { desk?: boolean }) {
  return (
    <svg
      className="builderSketch"
      aria-hidden="true"
      viewBox="0 0 142 146"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M16 137q55-2 111 0M112 18l3-8m5 14 8-6m-6 14 9-1" />
      <g transform={desk ? "translate(-5 13)" : "translate(0 -5)"}>
        <path d="M64 39q-8 1-6-6t7-2l4-8 10 3 6-5 3 13-3 10q-6 6-14 0m-6-6-2 13 12 4 2-8M81 31v2m-9-1v1m6 0 2 4-3 1m-4 2q3 3 6 1" />
        <path
          d="M60 30q-10-4-5-10-5-9 5-9 2-8 9-5 5-6 11 0 10-3 11 5 11 4 1 12l-5 3-2-5-6 5-10-3-4 8z"
          fill="var(--accent)"
        />
        {desk ? (
          <>
            <path d="M62 50q-19 0-23 30l9 6 9-20m19-13q17 4 21 27l-10 4-6-15m-34 14 1 7 11 9m34-15-1 12-9 3M37 121q-26-3-14-21 6-8 24-3l17 9m24-8q27-12 29 4 4 12-26 18m-45-6q28 16 42 5l-3-5-21 6" />
            <path
              d="M47 78h42l-5 28H52zM46 106h47v5H46z"
              fill="var(--surface)"
            />
            <circle cx="68" cy="93" r="3" fill="var(--accent)" />
            <path d="M112 119h12v-13h-12zm12-10q9 0 1 6m-10-14q-5-6 1-9" />
          </>
        ) : (
          <>
            <path d="M63 50q-10 1-16 19l12 5 4-12m12-8q8 2 15 18l-10 5-5-10m-17 6-3 17q17 6 30-1l-5-12m-28-5-9 22 6 2 9-22m24 3 13 18 5-4-11-18" />
            <path d="M57 91l-7 19-13 20 9 4 18-20 7-11m11-11 6 18 16 20-8 5-20-18-15-24M36 131l-4 6 20 3q3-4-6-6m51 1 4 6 17-11q-2-6-13 0M27 96l29 7-4 16-29-7zm11 2 1-5 9 2-1 5" />
          </>
        )}
      </g>
    </svg>
  );
}
export function DeskHeader({ kind }: { kind: Desk }) {
  const page = pages[kind];
  return (
    <div className="deskIntro">
      <div>
        <small>
          <MoveUpRight size={19} />
          {page.label}
        </small>
        <h1>{page.title}</h1>
        <p>{page.intro}</p>
      </div>
      <aside>
        <Link href={page.href}>
          {page.note}
          <strong>{page.link} ↗</strong>
        </Link>
        <Sketch desk={kind === "blog" || kind === "recaps"} />
      </aside>
    </div>
  );
}
export function DeskEmpty({ kind }: { kind: Desk }) {
  const page = pages[kind];
  return (
    <div className="deskEmpty">
      <Sketch desk={kind !== "challenges"} />
      <h2>{page.empty}</h2>
      <p>{page.hint}</p>
      <Link className="btn primary" href={page.href}>
        {kind !== "challenges" && <Plus size={17} />}
        {page.button}
      </Link>
    </div>
  );
}
