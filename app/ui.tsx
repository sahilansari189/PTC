"use client";
import { eventLabel, eventEnd, calendar } from "./events";
import {
  BoardHeader,
  hasPrompt,
  DeskHeader,
  DeskEmpty,
  type Desk,
} from "./desk";
import BrandIcon from "./brand";

import Image from "next/image";
import { Membership } from "./membership";
import Member from "./member";
import { articlePhotos, eventPhotos, mediaPath } from "./media";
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
} from "lucide-react";
import {
  excerpt,
  collections,
  pages,
  hasDetail,
  Item,
  titles,
  directory,
  socialUrl,
} from "./data";
import Navigation from "./navigation";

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
  const [email, identify] = useState<string | null>(null);
  const links = email === "" ? pages : pages.filter((n) => n !== "join");
  const socials = directory(items, "socials").filter((x) =>
    socialUrl(x.links.Profile),
  );
  const [detail, results] = useState<Pick<Item, "name" | "tag" | "path">[]>([]);
  const [searchStatus, report] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  function search() {
    modal.current?.showModal();
    set("");
    results([]);
    report("");
    setSearchOpen(true);
  }
  const path = usePathname(),
    modal = useRef<HTMLDialogElement>(null);
  const [q, set] = useState(""),
    [light, toggle] = useState(false),
    [menu, open] = useState(false);
  const term = q.trim();
  useEffect(() => {
    if (!searchOpen || !term) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(
          "/api/search?" + new URLSearchParams({ q: term }),
          { cache: "no-store", signal },
        );
        if (!response.ok) throw Error();
        const matches = await response.json();
        if (signal.aborted) return;
        results(matches);
        report(
          matches.length === 25
            ? "Showing 25 results. Refine your search to narrow the list."
            : "",
        );
      } catch {
        if (!signal.aborted)
          report("Content search unavailable. Page links are still available.");
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchOpen, term]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !document.querySelector("dialog[open]") &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        if (!modal.current?.open) void search();
      }
      if (e.key === "Escape") open(false);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  if (path === "/admin") return <>{children}</>;
  return (
    <Membership.Provider value={email}>
      <div className={light ? "communitySite light" : "communitySite"}>
        <a href="#content" className="skipLink">
          Skip to content
        </a>
        <header className="siteBar">
          <div className="wrap barFrame">
            <Link href="/" className="logo" onClick={() => open(false)}>
              <BrandIcon />
              <span>
                Prayagraj Tech <em>Community</em>
              </span>
            </Link>
            <nav id="mainNav" aria-label="Main" className={menu ? "show" : ""}>
              <Navigation
                key={path + String(menu)}
                path={path}
                close={() => open(false)}
              />
              <button className="menuTheme" onClick={() => toggle(!light)}>
                {light ? <Moon /> : <Sun />} Use {light ? "dark" : "light"}{" "}
                theme
              </button>
            </nav>
            <div className="barActions">
              <button
                aria-label="Search"
                onClick={() => {
                  open(false);
                  void search();
                }}
              >
                <Search />
              </button>
              <button
                aria-label="Toggle theme"
                aria-pressed={light}
                onClick={() => toggle(!light)}
              >
                {light ? <Moon /> : <Sun />}
              </button>
              <Member
                email={email}
                identify={identify}
                config={config}
                closeMenu={() => open(false)}
              />
              {email === "" && (
                <Link
                  className="barJoin"
                  onClick={() => open(false)}
                  href="/join"
                >
                  <span>
                    Join<span className="joinSuffix"> Community</span>
                  </span>
                  <ArrowUpRight />
                </Link>
              )}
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
          {menu && (
            <button
              className="menuShade"
              aria-label="Close navigation"
              onClick={() => open(false)}
            />
          )}
        </header>
        <dialog
          ref={modal}
          aria-label="Search community"
          onClose={() => setSearchOpen(false)}
        >
          <button aria-label="Close" onClick={() => modal.current?.close()}>
            <X />
          </button>
          <input
            autoFocus
            maxLength={100}
            aria-label="Search community"
            placeholder="Search Prayagraj Tech Community…"
            value={q}
            onChange={(e) => {
              const next = e.target.value;
              set(next);
              if (next.trim() !== term) {
                results([]);
                report(next.trim() ? "Searching…" : "");
              }
            }}
          />
          <div role="status">{searchStatus}</div>
          {[
            ...detail,
            ...links
              .filter((n) =>
                ((n || "Home") + " Page")
                  .toLowerCase()
                  .includes(term.toLowerCase()),
              )
              .map((n) => ({
                name: n || "Home",
                path: "/" + n,
                tag: "Page",
              })),
          ].map((x) => (
            <Link
              className="block p-2"
              prefetch={false}
              key={x.path}
              href={x.path}
              onClick={() => modal.current?.close()}
            >
              {x.name} · {x.tag}
            </Link>
          ))}
        </dialog>

        <main
          key={path}
          id="content"
          tabIndex={-1}
          className={path === "/" ? "homePage" : "homePage innerPage"}
        >
          {failed && (
            <p className="wrap" role="alert">
              Community listings are temporarily unavailable.
            </p>
          )}
          {children}
        </main>

        <footer className="wrap homeFooter">
          <h2>
            SEE YOU AT
            <br />
            THE NEXT BUILD.
          </h2>
          <div className="flex flex-wrap gap-5">
            {links.slice(1).map((n) => (
              <Link
                prefetch={false}
                key={n}
                className="capitalize"
                href={"/" + n}
              >
                {n.replaceAll("-", " ")}
              </Link>
            ))}
            {socials.length > 0 && (
              <nav
                className="communitySocials"
                aria-label="Community social links"
              >
                {socials.map(({ path, name, links }) => (
                  <a
                    key={path}
                    target="_blank"
                    rel="noopener noreferrer"
                    href={links.Profile}
                  >
                    {name}
                  </a>
                ))}
              </nav>
            )}
          </div>
          <p>Made with curiosity in Prayagraj, India.</p>
          <small>&gt; community.status()　● Active and building_</small>
        </footer>
      </div>
    </Membership.Provider>
  );
}
function save(key: string, value: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
function read(key: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value)
      ? value.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}
function useBoardPages(
  initial: Item[],
  more: boolean,
  kind: string,
  home: boolean,
) {
  const [page, update] = useState({ items: initial, more });
  const [request, load] = useState<{
    q: string;
    tag: string;
    offset: number;
    paths: string[];
    afterLoad?: (count: number) => void;
  } | null>(null);
  const [error, fail] = useState(false);
  useEffect(() => {
    if (!request || error) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(
      async () => {
        try {
          const { q, tag, offset } = request;
          const params = new URLSearchParams({
            q,
            tag,
            offset: String(offset),
          });
          const response =
            kind === "blog"
              ? await fetch("/api/blog?" + params, { signal })
              : await fetch("/api/boards", {
                  method: "POST",
                  signal,
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    q,
                    tag,
                    offset,
                    paths: request.paths,
                    kind,
                    home,
                  }),
                });
          if (!response.ok) throw Error();
          const data: typeof page = await response.json();
          if (signal.aborted) return;
          update((previous) => {
            if (!offset) return data;
            const seen = new Set(previous.items.map((x) => x.path));
            return {
              items: previous.items.concat(
                data.items.filter((x) => !seen.has(x.path)),
              ),
              more: data.more,
            };
          });
          load(null);
          request.afterLoad?.(data.items.length);
        } catch {
          if (!signal.aborted) fail(true);
        }
      },
      request.offset ? 0 : 220,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [request, error, kind, home]);
  function search(
    q: string,
    tag: string,
    offset = 0,
    afterLoad?: (count: number) => void,
  ) {
    fail(false);
    if (!offset) update({ items: [], more: false });
    load({
      q,
      tag: tag === "All" ? "" : tag,
      offset,
      afterLoad,
      paths: (kind !== "explore"
        ? []
        : tag === "Bookmarks"
          ? read("marks")
          : tag === "Trending (this device)"
            ? read("votes")
            : []
      ).filter((path) =>
        /^\/(blog|projects|opportunities)\/[a-z0-9-]+$/.test(path),
      ),
    });
  }
  return {
    ...page,
    search,
    error,
    retry: () => fail(false),
    loading: !!request && !error,
  };
}

export function Board({
  kind,
  item,
  items = [],
  pagination,
}: {
  kind: string;
  item?: Item;
  items?: Item[];
  pagination?: { tags: string[]; more: boolean };
}) {
  const home = usePathname() === "/";
  const remote = useBoardPages(items, pagination?.more ?? false, kind, home);
  const desk =
    !home &&
    !item &&
    ["blog", "recaps", "ship-log", "challenges"].includes(kind)
      ? (kind as Desk)
      : null;
  const homeEvents = home && kind === "events";
  const prompt = !home && !item && hasPrompt(kind) ? kind : null;
  const homeGallery = home && kind === "gallery";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (kind !== "events") return;
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [kind]);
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
  function movePhoto(direction: number) {
    if (!list.length || remote.loading) return;
    if (
      direction === 1 &&
      idx === list.length - 1 &&
      remote.more &&
      !homeGallery
    ) {
      remote.search(q, filter, list.length, (count) =>
        index(count ? list.length : 0),
      );
      return;
    }
    index((idx + list.length + direction) % list.length);
  }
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
    if (!save(k, a.includes(id) ? a.filter((x) => x !== id) : a.concat(id)))
      return tell("Browser storage is unavailable.");
    window.dispatchEvent(new Event("sync"));
  }
  const collection = collections[kind];
  const pool = item ? [item] : remote.items;
  const tabs = feed
    ? [
        "Latest",
        "Trending (this device)",
        "Blog",
        "Projects",
        ...["Discussions", "Resources"].filter((label) =>
          pagination?.tags.includes(label),
        ),
        "Opportunities",
        "Bookmarks",
      ]
    : [
        "All",
        ...new Set(pagination?.tags ?? pool.map((x) => x.tag)),
        ...(events ? ["Online", "Upcoming", "Past Events"] : []),
      ];
  const count = (x: Item) => (x.votes ?? 0) + Number(votes.includes(x.path));
  const list =
    filter === "Bookmarks" && feed
      ? pool.filter((x) => marks.includes(x.path))
      : pool;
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
  function poster(x: Item, expanded = false) {
    if (mediaPath.test(x.links.Image) || x.links.Image?.startsWith("https://"))
      return (
        <div
          className={x.kind === "builders" ? "avatar" : "poster"}
          style={{
            position: "relative",
            background: "none",
            overflow: "hidden",
          }}
        >
          <Image
            unoptimized
            fill
            loading="lazy"
            src={x.links.Image}
            alt={x.name}
            style={{
              objectFit:
                x.kind === "builders" || (gallery && !expanded)
                  ? "cover"
                  : "contain",
            }}
          />
        </div>
      );
    if (events || x.kind === "blog" || desk) return null;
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
    <section
      className={desk || prompt ? "wrap listing deskPage" : "wrap listing"}
      data-board={kind}
      data-detail={item ? "true" : undefined}
    >
      {desk ? (
        <DeskHeader kind={desk} />
      ) : prompt ? (
        <BoardHeader kind={prompt} />
      ) : (
        <>
          <small>
            {"//"} {kind.replaceAll("-", " ")}
          </small>
          <h2>{item?.name || titles[kind]}</h2>
        </>
      )}
      {events && !prompt && <p>Meet the people behind the usernames.</p>}
      {desk && !(pagination ? items : pool).length ? (
        <DeskEmpty kind={desk} />
      ) : (
        <div className={feed ? "feed" : ""}>
          {!item && !homeGallery && (!collection || items.length > 0) && (
            <details open>
              <summary>Filters</summary>
              <input
                aria-label={"Search " + kind}
                placeholder={"Search " + kind}
                maxLength={pagination ? 100 : undefined}
                value={q}
                onChange={(e) => {
                  set(e.target.value);
                  if (pagination) remote.search(e.target.value, filter);
                }}
              />
              {tabs.map((t) => (
                <button
                  key={t}
                  aria-pressed={t === filter}
                  onClick={() => {
                    choose(t);
                    if (pagination) remote.search(q, t);
                  }}
                >
                  {t}
                </button>
              ))}
            </details>
          )}
          <div className={"cards " + (gallery ? "photos" : "")}>
            {!list.length && !remote.loading && !remote.error && (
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
                          : (collection?.empty ??
                            emptyMessages[kind as keyof typeof emptyMessages])}
              </p>
            )}
            {list.map((x) => {
              const photos = events ? eventPhotos(x.links) : [],
                past = events && eventEnd(x) <= now,
                id = x.path,
                member = x.kind === "builders",
                post = x.kind === "blog",
                project = x.kind === "projects",
                inline = post ? articlePhotos(x.links) : {},
                text = inline.Article1 ? excerpt(x.body) : x.body;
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
                    poster(
                      !item && inline.Article1 && !x.links.Image
                        ? {
                            ...x,
                            links: { ...x.links, Image: inline.Article1 },
                          }
                        : x,
                    )
                  )}
                  {homeGallery ? null : gallery ? (
                    x.tag === "Events" ? (
                      <Link href={x.path.split("#")[0]}>{x.name} ↗</Link>
                    ) : (
                      x.body && <p>{x.body}</p>
                    )
                  ) : (
                    <>
                      <small>
                        {x.featured && member
                          ? "Builder of the month · "
                          : x.featured && events
                            ? "Featured · "
                            : ""}
                        {past && "Past event · "}
                        {x.tag}
                      </small>
                      {!(item && post) && (
                        <h3>
                          {hasDetail(x) ? (
                            <Link href={id}>{x.name} ↗</Link>
                          ) : (
                            x.name
                          )}
                        </h3>
                      )}
                      {member && (
                        <div
                          style={{
                            color: "var(--muted)",
                            overflowWrap: "anywhere",
                          }}
                        >
                          @{id.split("/").pop()}
                        </div>
                      )}
                      {(project || post) && (
                        <div>
                          {[x.author, x.date].filter(Boolean).join(" · ")}
                        </div>
                      )}
                      {item && inline.Article1 ? (
                        <div className="articleText">
                          {x.body.split(/\[image:([1-6])\]/).map((part, i) =>
                            i % 2
                              ? inline["Article" + part] && (
                                  <Image
                                    key={i}
                                    unoptimized
                                    width={1800}
                                    height={1200}
                                    loading="lazy"
                                    style={{
                                      width: "100%",
                                      height: "auto",
                                      borderRadius: 14,
                                    }}
                                    src={inline["Article" + part]}
                                    alt={x.name + " — image " + part}
                                  />
                                )
                              : part.trim() && <p key={i}>{part.trim()}</p>,
                          )}
                        </div>
                      ) : (
                        <p className={post ? "articleText" : undefined}>
                          {post &&
                          !item &&
                          kind !== "ship-log" &&
                          text.length > 200
                            ? text.slice(0, 200) + "…"
                            : text}
                        </p>
                      )}
                    </>
                  )}
                  {member && x.open && <small>Open to collaboration</small>}
                  {project && x.open && <small>Looking for contributors</small>}
                  {events && (
                    <>
                      <p>
                        {eventLabel(x)} ·{" "}
                        {x.online ? "Online" : x.venue || "Offline"}
                      </p>
                      {x.author && <p>Hosted by {x.author}</p>}
                      {item && photos.length > 0 && (
                        <div className="eventAlbum">
                          {photos.map((url, i) => (
                            <a
                              href={url}
                              key={url}
                              aria-label={x.name + " photo " + (i + 1)}
                              style={{
                                position: "relative",
                                overflow: "hidden",
                              }}
                            >
                              <Image
                                unoptimized
                                fill
                                loading="lazy"
                                src={url}
                                alt=""
                                style={{ objectFit: "cover" }}
                              />
                            </a>
                          ))}
                        </div>
                      )}
                      {!past && (
                        <>
                          {x.links.Register ? null : (
                            <button disabled>Register · unavailable</button>
                          )}{" "}
                          <a
                            aria-label="Add to calendar"
                            download="Prayagraj Tech Community.ics"
                            href={
                              "data:text/calendar;charset=utf-8," +
                              encodeURIComponent(calendar(x))
                            }
                          >
                            <CalendarPlus />
                          </a>
                        </>
                      )}
                    </>
                  )}
                  {Object.entries(x.links)
                    .filter(
                      ([n, v]) =>
                        n !== "Image" &&
                        !inline[n] &&
                        !photos.includes(v) &&
                        !(past && n === "Register"),
                    )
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
                          aria-label="Upvote on this device"
                          title="Saved on this device"
                          aria-pressed={votes.includes(id)}
                          onClick={() => flip("votes", id)}
                        >
                          <ArrowBigUp />
                          {count(x)}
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
      )}
      {pagination &&
        (remote.error ? (
          <button className="btn mt-6" onClick={remote.retry}>
            Couldn’t load results. Retry
          </button>
        ) : remote.loading ? (
          <p role="status">Loading results…</p>
        ) : (
          remote.more &&
          !homeGallery &&
          !homeEvents && (
            <button
              className="btn mt-6"
              onClick={() => remote.search(q, filter, pool.length)}
            >
              Show more
            </button>
          )
        ))}
      {homeGallery && list.length > 0 && (
        <Link className="btn mt-6" href="/gallery">
          See more <ArrowUpRight aria-hidden="true" size={18} />
        </Link>
      )}
      {homeEvents && remote.more && (
        <Link className="btn mt-6" href="/events">
          View all events ↗
        </Link>
      )}
      {kind === "projects" && (
        <Link href="/submit" className="btn primary mt-6">
          Submit Your Project ↗
        </Link>
      )}
      {gallery && (
        <dialog
          ref={box}
          aria-label="Gallery"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") movePhoto(1);
            if (e.key === "ArrowLeft") movePhoto(-1);
          }}
        >
          <button aria-label="Close" onClick={() => box.current?.close()}>
            <X />
          </button>
          {gallery && list[idx] ? (
            <>
              {poster(list[idx], true)}
              <button aria-label="Previous photo" onClick={() => movePhoto(-1)}>
                ←
              </button>{" "}
              {list[idx].name}{" "}
              <button aria-label="Next photo" onClick={() => movePhoto(1)}>
                →
              </button>
              {remote.loading && <span role="status">Loading photos…</span>}
              {remote.error && (
                <button onClick={remote.retry}>Retry loading photos</button>
              )}
            </>
          ) : null}
        </dialog>
      )}
      {msg && <output>{msg}</output>}
    </section>
  );
}
