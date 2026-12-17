"use client";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef } from "react";

const groups = [
  [
    "Events",
    [
      ["Events", "/events", "What's next, and every event so far"],
      ["Gallery", "/gallery", "Photos from every event"],
    ],
  ],
  [
    "Read",
    [
      ["Blog", "/blog", "Breakdowns, guides and builders' write-ups"],
      ["Recaps", "/recaps", "What was said at each event"],
    ],
  ],
  [
    "Builders",
    [
      ["Builders wall", "/projects", "Projects made by builders here"],
      ["Community", "/builders", "Who's here, and what they've made"],
      ["Ship log", "/ship-log", "Every day: built, broke, learned"],
      ["Challenges", "/challenges", "One theme, one deadline"],
    ],
  ],
] as const;

export default function Navigation({
  path,
  close,
}: {
  path: string;
  close: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  function collapse() {
    const panel =
      root.current?.querySelector<HTMLDetailsElement>("details[open]");
    if (panel) panel.open = false;
  }
  useEffect(() => {
    function outside(e: Event) {
      if (e.target instanceof Node && !root.current?.contains(e.target))
        collapse();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);
  function navigate() {
    collapse();
    close();
  }
  const active = (href: string) => path === href || path.startsWith(href + "/");
  return (
    <div
      className="navGroups"
      ref={root}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        const panel =
          root.current?.querySelector<HTMLDetailsElement>("details[open]");
        if (panel) {
          e.stopPropagation();
          collapse();
          panel.querySelector("summary")?.focus();
        }
      }}
    >
      {groups.map(([title, entries]) => (
        <details
          key={title}
          name="main-sections"
          className="navGroup"
          data-current={entries.some(([, url]) => active(url)) || undefined}
        >
          <summary>
            {title}
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="navPanel">
            {entries.map(([label, href, description]) => (
              <Link
                key={href}
                href={href}
                onClick={navigate}
                aria-current={active(href) ? "page" : undefined}
              >
                <strong>{label}</strong>
                <span>{description}</span>
              </Link>
            ))}
          </div>
        </details>
      ))}
      <Link
        href="/about"
        aria-current={active("/about") ? "page" : undefined}
        onClick={navigate}
      >
        About
      </Link>
    </div>
  );
}
