"use client";
import Member from "./member";
import { mediaPath } from "./media";
import { emptyMessages } from "./data";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import {
  Search,
  Sun,
  Moon,
  Menu,
  X,
  ArrowUpRight,
  Bookmark,
  Share2,
  ArrowBigUp,
  CalendarPlus,
  MessageCircle,
} from "lucide-react";
import { nav, pages, hasDetail, Item, titles, socials } from "./data";
const route = (n: string) => (n === "Home" ? "/" : "/" + n.toLowerCase());
import { createContext, useContext } from "react";
const Catalog = createContext<Item[]>([]);
export function Shell({
  children,
  config,
  items,
  failed,
}: {
  children: React.ReactNode;
  config?: { url: string; key: string };
  items: Item[];
  failed: boolean;
}) {
  const detail = items.filter(hasDetail);
  const path = usePathname(),
    modal = useRef<HTMLDialogElement>(null);
  const [q, set] = useState(""),
    [light, toggle] = useState(false),
    [menu, open] = useState(false);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !document.querySelector("dialog[open]") &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        modal.current?.showModal();
      }
      if (e.key === "Escape") open(false);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  if (path === "/admin") return <>{children}</>;
  return (
    <div className={light ? "light" : ""}>
      <header className="siteBar">
        <div className="wrap barFrame">
          <Link href="/" className="logo" onClick={() => open(false)}>
            <i aria-hidden="true" />
            <span>Prayagraj Tech <em>Community</em></span>
          </Link>
          <nav id="mainNav" aria-label="Main" className={menu ? "show" : ""}>
            {nav.map((n) => (
              <Link
                key={n}
                onClick={() => open(false)}
                aria-current={path === route(n) || path.startsWith(route(n) + "/") ? "page" : undefined}
                href={route(n)}
              >
                {n}
                <ArrowUpRight aria-hidden="true" />
              </Link>
            ))}
            <button className="menuTheme" onClick={() => toggle(!light)}>
              {light ? <Moon /> : <Sun />} Use {light ? "dark" : "light"} theme
            </button>
          </nav>
          <div className="barActions">
            <button
              aria-label="Search"
              onClick={() => { open(false); modal.current?.showModal(); }}
            >
              <Search />
            </button>
            <button aria-label="Toggle theme" onClick={() => toggle(!light)}>
              {light ? <Moon /> : <Sun />}
            </button>
            <Member config={config} closeMenu={() => open(false)} />
            <Link
              className="barJoin"
              onClick={() => open(false)}
              href="/join"
            >
              <span>Join<span className="joinSuffix"> Community</span></span><ArrowUpRight />
            </Link>
            <button
              className="mobile"
              aria-label="Menu"
              aria-controls="mainNav"
              aria-expanded={menu}
              onClick={() => open(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {menu && <button className="menuShade" aria-label="Close navigation" onClick={() => open(false)} />}
      </header>
      <dialog ref={modal} aria-label="Search community">
        <button aria-label="Close" onClick={() => modal.current?.close()}>
          <X />
        </button>
        <input
          autoFocus
          placeholder="Search Prayagraj Tech Community…"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        {[
          ...detail,
          ...pages.map((n) => ({
            name: n || "Home",
            path: "/" + n,
            tag: "Page",
          })),
        ]
          .filter((x) =>
            (x.name + x.tag).toLowerCase().includes(q.toLowerCase()),
          )
          .map((x) => (
            <Link
              className="block p-2"
              key={x.path}
              href={x.path}
              onClick={() => modal.current?.close()}
            >
              {x.name} · {x.tag}
            </Link>
          ))}
      </dialog>
      <Catalog.Provider value={items}>
        <main key={path} className={path === "/" ? "homePage" : undefined}>
          {failed && (
            <p className="wrap" role="alert">
              Community listings are temporarily unavailable.
            </p>
          )}
          {children}
        </main>
      </Catalog.Provider>
      <footer className={path === "/" ? "wrap homeFooter" : "wrap"}>
        <h2>
          SEE YOU AT
          <br />
          THE NEXT BUILD.
        </h2>
        <div className="flex flex-wrap gap-5">
          {pages.slice(1).map((n) => (
            <Link key={n} className="capitalize" href={"/" + n}>
              {n.replaceAll("-", " ")}
            </Link>
          ))}
          {Object.entries(socials).map(([n, url]) => (
            <a
              key={n}

              href={url}
            >
              {n}
            </a>
          ))}
        </div>
        <p>Made with curiosity in Prayagraj, India.</p>
        <small>&gt; community.status()　● Active and building_</small>
      </footer>
    </div>
  );
}
function save(key: string, value: string[]) {
  localStorage.setItem(key, JSON.stringify(value));
}
function read(key: string): string[] {
  return JSON.parse(localStorage.getItem(key) || "[]");
}
export function Board({ kind, item }: { kind: string; item?: Item }) {
  const items = useContext(Catalog);
  const [now] = useState(() => Date.now());
  const feed = kind === "explore",
    gallery = kind === "gallery",
    events = kind === "events";
  const [q, set] = useState(""),
    [filter, choose] = useState(feed ? "Latest" : "All"),
    [marks, mark] = useState<string[]>([]),
    [votes, vote] = useState<string[]>([]),
    [idx, index] = useState(0),
    [msg, tell] = useState("");
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    function sync() {
      mark(read("marks"));
      vote(read("votes"));
    }
    sync();
    window.addEventListener("sync", sync);
    return () => window.removeEventListener("sync", sync);
  }, []);
  function flip(k: string, id: string) {
    const a = read(k);
    save(k, a.includes(id) ? a.filter((x) => x !== id) : a.concat(id));
    window.dispatchEvent(new Event("sync"));
  }
  const pool = item
    ? [item]
    : items.filter((x) =>
        feed
          ? ["blog", "projects", "opportunities"].includes(x.kind)
          : x.kind === kind,
      );
  const tabs = feed
    ? [
        "Latest",
        "Trending",
        "Discussions",
        "Projects",
        "Resources",
        "Opportunities",
        "Bookmarks",
      ]
    : [
        "All",
        ...new Set(pool.map((x) => x.tag)),
        ...(events ? ["Online", "Past Events"] : []),
      ];
  const count = (x: Item) => (x.votes ?? 0) + Number(votes.includes(x.path));
  const list = pool.filter(
    (x) =>
      (x.name + x.body + x.tag + x.author)
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (!events ||
        item ||
        Date.parse(x.date + "T19:00:00+05:30") < now ===
          (filter === "Past Events")) &&
      (["All", "Latest", "Trending", x.tag].includes(filter) ||
        filter.toLowerCase() === x.kind ||
        (filter === "Online" && x.online) ||
        (filter === "Bookmarks" && marks.includes(x.path))),
  );
  if (filter === "Trending") list.sort((a, b) => count(b) - count(a));
  if (filter === "Latest") list.sort((a, b) => b.date.localeCompare(a.date));
  async function share(x: Item) {
    const url = location.origin + x.path;
    try {
      if (navigator.share) await navigator.share({ url, title: x.name });
      else {
        await navigator.clipboard.writeText(url);
        tell("Link copied");
        setTimeout(() => tell(""), 2500);
      }
    } catch {
      tell(url);
    }
  }
  function poster(x: Item) {
    if (mediaPath.test(x.links.Image) || x.links.Image?.startsWith("https://"))
      return (
        <div
          role="img"
          aria-label={x.name}
          className={x.kind === "builders" ? "avatar" : "poster"}
          style={{
            background:
              (x.kind === "builders"
                ? "center / cover no-repeat url("
                : "center / contain no-repeat url(") +
              JSON.stringify(x.links.Image) +
              ")",
          }}
        />
      );
    return (
      <div className={"poster p" + (x.index % 4)}>
        <strong>
          {kind === "builders"
            ? x.name.split(" ").map((a) => a[0])
            : ["✳", "◈", "⌘", "✺"][x.index % 4]}
        </strong>
        Prayagraj Tech Community / 0{x.index + 1}
      </div>
    );
  }
  return (
    <section className="wrap listing" data-board={kind}>
      <small>
        {"//"} {kind}
      </small>
      <h2>{item?.name || titles[kind]}</h2>
      {events && <p>Meet the people behind the usernames.</p>}
      <div className={feed ? "feed" : ""}>
        {!item && (
          <details open>
            <summary>Filters</summary>
            <input
              aria-label={"Search " + kind}
              placeholder={"Search " + kind}
              value={q}
              onChange={(e) => set(e.target.value)}
            />
            {tabs.map((t) => (
              <button
                key={t}
                aria-pressed={t === filter}
                onClick={() => choose(t)}
              >
                {t}
              </button>
            ))}
          </details>
        )}
        <div className={"cards " + (gallery ? "photos" : "")}>
          {!list.length && (
            <p>
              {q.trim()
                ? "No matches. Try another search."
                : filter === "Bookmarks"
                  ? "No bookmarks yet."
                  : filter === "Past Events"
                    ? "No past events yet."
                    : filter !== "All" && filter !== "Latest"
                      ? "No matching entries."
                      : feed
                        ? "No community posts yet."
                        : emptyMessages[kind as keyof typeof emptyMessages]}
            </p>
          )}
          {list.map((x) => {
            const id = x.path,
              d = x.date.replaceAll("-", ""),
              member = x.kind === "builders",
              post = x.kind === "blog",
              project = x.kind === "projects";
            return (
              <article
                key={id}
                className={
                  item || (x.featured && (events || member)) ? "wide" : ""
                }
              >
                {gallery ? (
                  <button
                    onClick={() => {
                      index(list.indexOf(x));
                      box.current?.showModal();
                    }}
                  >
                    {poster(x)}
                  </button>
                ) : (
                  poster(x)
                )}
                <small>
                  {x.featured && member
                    ? "Builder of the month · "
                    : x.featured && events
                      ? "Featured · "
                      : ""}
                  {x.tag}
                </small>
                <h3>
                  {hasDetail(x) ? <Link href={id}>{x.name} ↗</Link> : x.name}
                </h3>
                {(project || post) && (
                  <div>{[x.author, x.date].filter(Boolean).join(" · ")}</div>
                )}
                <p>{post && !item ? x.body.split(".")[0] + "." : x.body}</p>
                {member && x.open && <small>Open to collaboration</small>}
                {project && x.open && <small>Looking for contributors</small>}
                {events && (
                  <>
                    <p>
                      {x.date} · 17:00 IST ·{" "}
                      {x.online ? "Online" : x.venue || "Offline"}
                    </p>
                    {x.links.Register ? null : (
                      <button disabled>Register · unavailable</button>
                    )}{" "}
                    <a
                      aria-label="Add to calendar"
                      download="Prayagraj Tech Community.ics"
                      href={
                        "data:text/calendar;charset=utf-8," +
                        encodeURIComponent(
                          [
                            "BEGIN:VCALENDAR",
                            "VERSION:2.0",
                            "PRODID:-//Prayagraj Tech Community//EN",
                            "BEGIN:VEVENT",
                            "UID:" + id + "@ptc",
                            "DTSTAMP:" + d + "T100000Z",
                            "DTSTART:" + d + "T113000Z",
                            "DTEND:" + d + "T133000Z",
                            "SUMMARY:" + x.name,
                            "END:VEVENT",
                            "END:VCALENDAR",
                            "",
                          ].join("\r\n"),
                        )
                      }
                    >
                      <CalendarPlus />
                    </a>
                  </>
                )}
                {Object.entries(x.links)
                  .filter(([n]) => n !== "Image")
                  .map(([n, url]) => (
                    <a
                      key={n}
                      className={member ? "profileLink" : undefined}
                      href={url}
                    >
                      {n === "Email" && url.startsWith("mailto:")
                        ? url.slice(7)
                        : n}{" "}
                      ↗{" "}
                    </a>
                  ))}
                {!gallery && !member && (
                  <div className="flex gap-4 mt-4">
                    {(post || project) && (
                      <button
                        aria-label="Upvote"
                        aria-pressed={votes.includes(id)}
                        onClick={() => flip("votes", id)}
                      >
                        <ArrowBigUp />
                        {count(x)}
                      </button>
                    )}
                    {post && (
                      <button
                        aria-label="Comments"
                        onClick={() => {
                          index(list.indexOf(x));
                          box.current?.showModal();
                        }}
                      >
                        <MessageCircle />0
                      </button>
                    )}
                    <button
                      aria-label="Bookmark"
                      aria-pressed={marks.includes(id)}
                      onClick={() => flip("marks", id)}
                    >
                      <Bookmark />
                    </button>
                    {hasDetail(x) && (
                      <button aria-label="Share" onClick={() => share(x)}>
                        <Share2 />
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
      {kind === "projects" && (
        <Link href="/submit" className="btn primary mt-6">
          Submit Your Project ↗
        </Link>
      )}
      <dialog
        ref={box}
        aria-label={gallery ? "Gallery" : "Comments"}
        onKeyDown={(e) => {
          if (gallery && e.key.startsWith("Arrow"))
            index(
              (idx + list.length + (e.key === "ArrowRight" ? 1 : -1)) %
                list.length,
            );
        }}
      >
        <button aria-label="Close" onClick={() => box.current?.close()}>
          <X />
        </button>
        {gallery && list[idx] ? (
          <>
            {poster(list[idx])}
            <button
              onClick={() => index((idx + list.length - 1) % list.length)}
            >
              ←
            </button>{" "}
            {list[idx].name}{" "}
            <button onClick={() => index((idx + 1) % list.length)}>→</button>
          </>
        ) : (
          <p>No comments yet. Discussion is offline.</p>
        )}
      </dialog>
      {msg && <output>{msg}</output>}
    </section>
  );
}

