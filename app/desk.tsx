import { useContext } from "react";
import { Membership } from "./membership";
import Link from "next/link";
import { MoveUpRight, Plus } from "lucide-react";
import { titles } from "./data";

const prompts = {
  events: ["Been to a meetup?", "Browse the photos", "/gallery", "camera"],
  gallery: ["Recognise a moment?", "Explore the events", "/events", "camera"],
  projects: ["Built something today?", "Log it from your dashboard", "/dashboard?write=ship-log", "rocket"],
  builders: ["Building in Prayagraj?", "Join the community", "/join", "plane"],
  opportunities: ["Looking for teammates?", "Meet the builders", "/builders", "plane"],
  explore: ["Learned something new?", "Write an article", "/dashboard?write=article", "desk"],
} as const;

export function hasPrompt(kind: string): kind is keyof typeof prompts {
  return Object.hasOwn(prompts, kind);
}

function Doodle({ art }: { art: (typeof prompts)[keyof typeof prompts][3] }) {
  if (art === "desk") return <Sketch desk />;
  return (
    <svg className="builderSketch" viewBox="0 0 142 146" aria-hidden="true"
      fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
      {art === "camera" ? (
        <g transform="rotate(-10 70 80)">
          <path d="M19 60Q18 52 27 52L47 51L54 38L84 39L91 52L115 53Q124 53 123 64L121 108Q121 116 111 116L28 115Q19 115 19 107ZM28 52V45H40V51M20 68L49 68M91 68H122"/>
          <circle cx="70" cy="84" r="26"/><circle cx="70" cy="84" r="18"/>
          <path d="M59 83Q60 75 68 73M103 60H111M69 25V13M55 28L47 17M84 28L93 18M28 124Q62 129 98 125"/>
        </g>
      ) : art === "rocket" ? (
        <g transform="rotate(36 71 72)">
          <path d="M52 96Q39 46 71 9Q102 42 90 96ZM53 38Q71 44 89 38M49 68Q27 82 32 111L52 95M93 68Q116 83 110 111L90 95M58 97L56 104H86L83 97"/>
          <circle cx="71" cy="62" r="11"/>
          <path d="M62 111Q63 124 71 136Q81 119 80 111Q71 115 62 111" fill="currentColor"/>
          <path d="M21 75V61M14 68H28M111 29V45M103 37H119M42 120V131M99 119V126"/>
        </g>
      ) : (
        <>
          <path d="M11 55L129 18L91 104L62 79L43 97L45 70ZM45 70L129 18L56 74L43 97M56 74L62 79"/>
          <path d="M12 130Q73 134 68 112C64 96 37 121 79 128Q111 132 124 100" strokeDasharray="5 7"/>
          <path d="M26 20L30 33M12 33L21 38M44 23L40 33"/>
        </>
      )}
    </svg>
  );
}

export function BoardHeader({ kind }: { kind: keyof typeof prompts }) {
  const email = useContext(Membership);
  const [note, action, href, art] = email !== "" && kind === "builders"
    ? ["Your builder profile", "Open my dashboard", "/dashboard", "plane"] as const
    : email !== "" && kind === "projects"
      ? ["Built something today?", "Write a ship log", "/dashboard?write=ship-log", "rocket"] as const
      : prompts[kind];
  return (
    <div className="deskIntro boardIntro">
      <div>
        <small>{"//"} {kind}</small>
        <h1>{titles[kind]}</h1>
        {kind === "events" && <p>Meet the people behind the usernames.</p>}
      </div>
      <aside>
        <Link href={href}>{note}<strong>{action} ↗</strong></Link>
        <Doodle art={art} />
      </aside>
    </div>
  );
}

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
function useDeskPage(kind: Desk) {
  const email = useContext(Membership);
  const page = pages[kind];
  if (email === "") return page;
  if (kind === "ship-log") return { ...page, link: "Write today’s log" };
  if (kind !== "challenges") return page;
  return {
    ...page, note: "Looking for inspiration?", link: "Explore projects",
    hint: "See what other builders are working on while you wait.",
    button: "Explore projects", href: "/projects",
  };
}
export function DeskHeader({ kind }: { kind: Desk }) {
  const page = useDeskPage(kind);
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
  const page = useDeskPage(kind);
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
