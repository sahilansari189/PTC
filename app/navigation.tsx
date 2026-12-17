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
  const hovered = useRef<HTMLDetailsElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  function collapse() {
    window.clearTimeout(timer.current);
    hovered.current = null;
    const panel =
      root.current?.querySelector<HTMLDetailsElement>("details[open]");
    if (panel) panel.open = false;
  }
  useEffect(() => {
    function outside(e: Event) {
      if (e.target instanceof Node && !root.current?.contains(e.target))
        collapse();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && hovered.current) collapse();
    }
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      window.clearTimeout(timer.current);
      document.removeEventListener("keydown", escape);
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
          onPointerEnter={(e) => {
            if (
              e.pointerType !== "mouse" ||
              !window.matchMedia("(min-width:1121px) and (any-hover:hover)")
                .matches
            )
              return;
            window.clearTimeout(timer.current);
            const group = e.currentTarget;
            if (!group.open) {
              hovered.current = group;
              group.open = true;
            }
          }}
          onPointerLeave={(e) => {
            const group = e.currentTarget;
            if (hovered.current !== group) return;
            timer.current = window.setTimeout(() => {
              if (hovered.current === group && !group.querySelector("a:focus"))
                collapse();
            }, 160);
          }}
          data-current={entries.some(([, url]) => active(url)) || undefined}
        >
          <summary
            onClick={(e) => {
              // Keep an already visible hover menu open on the first click.
              if (hovered.current === e.currentTarget.parentElement) {
                if (e.detail > 0) e.preventDefault();
                hovered.current = null;
                window.clearTimeout(timer.current);
              }
            }}
          >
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
