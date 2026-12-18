"use client";
import { istInput, schedule } from "../events";
import BrandIcon from "../brand";
import { socialUrl } from "../data";
import GalleryPicker from "./gallery-picker";
import ArticleReview from "./article-review";
import Inbox, { useInboxUpdates } from "./inbox";
import Uploader, { cleanup, mediaRequest } from "./uploader";
import {
  articlePhotos,
  eventPhotos,
  photoKey,
  mediaLabels,
  mediaPath,
} from "../media";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type FormEvent,
} from "react";
import {
  Plus,
  LogOut,
  Pencil,
  Trash2,
  ArrowUpRight,
  LockKeyhole,
  X,
} from "lucide-react";
const sections = [
  "Events",
  "Blog",
  "Builders",
  "Projects",
  "Opportunities",
  "Gallery",
  "Organisers",
  "Socials",
];
export type Entry = {
  id: string;
  kind: string;
  name: string;
  slug: string;
  tag: string;
  body: string;
  starts_at?: string | null;
  ends_at?: string | null;
  date: string | null;
  author: string;
  venue: string;
  online: boolean;
  featured: boolean;
  open: boolean;
  published: boolean;
  profile_consent: boolean;
  links: Record<string, string>;
};
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export default function Dashboard({
  url,
  apiKey,
}: {
  url: string;
  apiKey: string;
}) {
  const [db] = useState(() =>
    createClient(url, apiKey, {
      auth: { persistSession: false, detectSessionInUrl: false },
    }),
  );
  const [user, identify] = useState(""),
    [busy, lock] = useState(false),
    [message, notify] = useState(""),
    [section, choose] = useState("Events"),
    [rows, load] = useState<Entry[]>([]),
    [query, search] = useState(""),
    [status, filter] = useState("All"),
    [edit, select] = useState<Entry>(),
    [links, link] = useState<string[][]>([]),
    [revision, reset] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const updates = useInboxUpdates(db, user);
  const kind = section.toLowerCase(),
    gallery = kind === "gallery",
    event = kind === "events",
    organiser = kind === "organisers",
    social = kind === "socials",
    directoryEntry = organiser || social,
    builder = kind === "builders";
  const { clearUpdates } = updates;
  const clear = useCallback(() => {
    clearUpdates();
    dialog.current?.close();
    identify("");
    load([]);
    select(undefined);
    link([]);
    search("");
    notify("");
  }, [clearUpdates]);
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((e) => {
      if (e === "SIGNED_OUT") clear();
    });
    return () => {
      data.subscription.unsubscribe();
      db.auth.stopAutoRefresh();
    };
  }, [db, clear]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    lock(true);
    notify("");
    try {
      await fn();
    } catch (e) {
      notify(
        e instanceof Error
          ? e.message
          : "Request failed. Check your connection and retry.",
      );
    } finally {
      lock(false);
    }
  }
  async function authenticate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    await run(async () => {
      const { data, error } = await db.auth.signInWithPassword({
        email: String(form.get("email")).trim(),
        password: String(form.get("password")),
      });
      if (error)
        throw new Error(
          "Sign-in failed. Check your credentials or try again later.",
        );
      const membership = await db
        .from("content_admins")
        .select("user_id")
        .eq("user_id", data.user.id)
        .maybeSingle();
      if (!membership.data) {
        await db.auth.signOut({ scope: "local" });
        throw new Error(
          membership.error
            ? "Could not verify permissions. Check the admin migration."
            : "This account does not have content access.",
        );
      }
      const all: Entry[] = [];
      for (;;) {
        const result = await db
          .from("community_content")
          .select("*")
          .order("created_at", { ascending: false })
          .order("id")
          .range(all.length, all.length + 499);
        if (result.error) {
          await db.auth.signOut({ scope: "local" });
          throw new Error("Unable to load content. Please retry.");
        }
        all.push(...result.data);
        if (result.data.length < 500) break;
      }
      load(all);
      identify(data.user.email || data.user.id);
    });
  }
  function open(row?: Entry) {
    notify("");
    select(row);
    link(
      Object.entries(row?.links ?? {}).filter(
        ([n, v]) =>
          !articlePhotos({ [n]: v })[n] &&
          (!mediaPath.test(v) || (n !== "Image" && n !== photoKey(v))),
      ),
    );
    reset((x) => x + 1);
    dialog.current?.showModal();
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      get = (k: string) => String(form.get(k) ?? "").trim();
    run(async () => {
      const created: string[] = [];
      async function upload(file: File): Promise<string> {
        const res = await mediaRequest(
          db,
          "/api/media?kind=" + kind,
          "POST",
          file,
        );
        if (!res.ok)
          throw new Error(
            res.status === 413
              ? "Image exceeds 4 MB."
              : res.status === 415
                ? "Choose a valid still JPEG, PNG or WebP under 36 megapixels."
                : "Upload failed. Check admin access and Storage.",
          );
        const url = (await res.json()).image;
        created.push(url);
        return url;
      }

      if (gallery) {
        const photos = form
          .getAll("photos")
          .filter((f): f is File => f instanceof File && f.size > 0);
        if (!photos.length || (edit && photos.length !== 1))
          throw Error("Choose a photo first.");
        try {
          for (const [i, file] of photos.entries()) {
            notify("Uploading " + (i + 1) + " of " + photos.length + "…");
            await upload(file);
          }
          const table = db.from("community_content");
          const result = edit
            ? await table
                .update({
                  links: { ...edit.links, Image: created[0] },
                  published: true,
                })
                .eq("id", edit.id)
                .eq("kind", "gallery")
                .eq("published", edit.published)
                .select()
                .single()
            : await table
                .insert(
                  created.map((Image) => ({
                    kind: "gallery",
                    slug: crypto.randomUUID(),
                    name: "Community photo",
                    tag: "Community",
                    body: "",
                    published: true,
                    links: { Image },
                  })),
                )
                .select();
          if (result.error)
            throw Error("Could not publish photos. Please try again.");
          created.length = 0;
          const saved: Entry[] = Array.isArray(result.data)
            ? result.data
            : [result.data];
          load((old) => [
            ...saved,
            ...old.filter((row) => row.id !== edit?.id),
          ]);
          dialog.current?.close();
          reset((x) => x + 1);
          filter("All");
          search("");
          const warning = edit ? await cleanup(db, edit.links.Image) : "";
          notify(
            (saved.length === 1
              ? "Photo posted."
              : saved.length + " photos posted.") + warning,
          );
        } catch (err) {
          let warning = "";
          for (const url of created) warning += await cleanup(db, url);
          throw Error(
            (err instanceof Error ? err.message : "Upload failed.") + warning,
          );
        }
        return;
      }
      const slug = directoryEntry
        ? edit?.slug || crypto.randomUUID()
        : get("slug") || slugify(get("name"));
      if (directoryEntry && !get("name")) throw Error("Enter a name.");
      if (
        !directoryEntry &&
        (!slug || !get("name") || !get("body") || !get("tag"))
      )
        throw new Error(
          "Enter a title, category, description and valid URL slug.",
        );
      if (builder && form.has("published") && !form.has("profile_consent"))
        throw new Error("Confirm permission before publishing a profile.");
      const pairs = social
        ? [["Profile", get("profile")]]
        : links.map(([label, href]) => [label.trim(), href.trim()]);
      if (
        pairs.some(
          ([label, href]) =>
            !label ||
            (directoryEntry && (label === "Image" || !socialUrl(href))) ||
            (!/^https:\/\//i.test(href) &&
              !(
                builder &&
                label === "Email" &&
                /^mailto:[^\s@?&#%]+@[^\s@?&#%]+$/.test(href)
              )),
        ) ||
        new Set(pairs.map(([n]) => n)).size !== pairs.length
      )
        throw new Error("Use unique link labels and HTTPS URLs.");
      const values = {
        kind,
        slug,
        name: get("name"),
        body: directoryEntry ? "" : get("body"),
        tag: organiser ? "Organiser" : social ? "Community link" : get("tag"),
        author: get("author"),
        date: get("date") || null,
        ...(event ? schedule(get("date"), get("start"), get("end")) : {}),
        venue: get("venue"),
        online: form.has("online"),
        featured: form.has("featured"),
        open: form.has("open"),
        published: form.has("published"),
        profile_consent: form.has("profile_consent"),
        links: {
          ...Object.fromEntries(pairs),
          ...articlePhotos(edit?.links ?? {}),
        },
      };
      const file = form.get("media"),
        oldImage = edit?.links.Image;
      const photos = event ? eventPhotos(edit?.links ?? {}) : [];
      const removed = form.getAll("removePhoto");
      const files = form
        .getAll("photos")
        .filter((f): f is File => f instanceof File && f.size > 0);
      for (const url of photos)
        if (!removed.includes(url)) values.links[photoKey(url)] = url;
      try {
        for (const f of files) {
          const url = await upload(f);
          values.links[photoKey(url)] = url;
        }
        let uploaded: string | undefined;
        if (file instanceof File && file.size) {
          uploaded = await upload(file);
          values.links.Image = uploaded;
        } else if (
          oldImage &&
          mediaPath.test(oldImage) &&
          !form.has("removeImage") &&
          !values.links.Image
        )
          values.links.Image = oldImage;
        if (form.has("removeImage") && !uploaded) delete values.links.Image;
        const table = db.from("community_content");
        const { data, error } = await (
          edit
            ? table
                .update(values)
                .eq("id", edit.id)
                .eq("published", edit.published)
            : table.insert(values)
        )
          .select()
          .single();
        if (error) {
          throw new Error(
            error.code === "23505"
              ? "This URL is already in use. Choose another slug."
              : "Save failed. Check permissions and try again.",
          );
        }
        created.length = 0;
        load((old) =>
          edit ? old.map((r) => (r.id === edit.id ? data : r)) : [data, ...old],
        );
        dialog.current?.close();
        filter("All");
        search("");
        let warning =
          oldImage !== data.links.Image ? await cleanup(db, oldImage) : "";
        for (const url of photos)
          if (removed.includes(url)) warning += await cleanup(db, url);
        notify((data.published ? "Published." : "Draft saved.") + warning);
      } catch (err) {
        const warnings = await Promise.all(
          created.map((url) => cleanup(db, url)),
        );
        throw new Error(
          (err instanceof Error ? err.message : "Save failed.") +
            warnings.join(""),
        );
      }
    });
  }
  function remove(row: Entry) {
    if (
      !confirm("Permanently delete “" + row.name + "”? This cannot be undone.")
    )
      return;
    run(async () => {
      const { data: deleted, error } = await db
        .from("community_content")
        .delete()
        .eq("id", row.id)
        .select("id,links")
        .single();
      if (error)
        throw new Error("Delete failed. Check permissions and try again.");
      load((old) => old.filter((r) => r.id !== row.id));
      const warnings = await Promise.all(
        [
          deleted.links.Image,
          ...eventPhotos(deleted.links),
          ...Object.values(articlePhotos(deleted.links)),
        ].map((url) => cleanup(db, url)),
      );
      notify("Entry deleted." + warnings.join(""));
    });
  }
  const subset = rows.filter((r) => r.kind === kind);
  const visible = subset.filter(
    (r) =>
      (r.name + " " + r.tag + " " + r.slug)
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (status === "All" || r.published === (status === "Published")),
  );
  const notice = <div role="status">{message}</div>;
  return (
    <main className="studio wrap">
      <div className="bar">
        <Link href="/" className="logo">
          <BrandIcon />
          <span>
            Prayagraj Tech <br />
            Community
          </span>
        </Link>
        <small>Content studio</small>
        <Link href="/" target="_blank" rel="noopener">
          View site <ArrowUpRight />
        </Link>
      </div>
      {!user ? (
        <form className="login" onSubmit={authenticate}>
          <LockKeyhole />
          <h2>Admin sign-in</h2>
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <button disabled={busy} className="btn primary">
            {busy ? "Checking access…" : "Sign in →"}
          </button>
          {notice}
          <span>
            Only approved administrators can sign in. Refreshing ends this
            session.
          </span>
        </form>
      ) : (
        <>
          <div className="bar">
            {user}
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const { error } = await db.auth.signOut({ scope: "local" });
                  if (error)
                    throw new Error(
                      "Sign-out failed. Close this tab and retry.",
                    );
                  clear();
                })
              }
            >
              <LogOut /> Sign out
            </button>
          </div>
          <div className="studioGrid">
            <aside>
              {sections.map((s) => (
                <button
                  key={s}
                  aria-pressed={section === s}
                  onClick={() => {
                    choose(s);
                    search("");
                    filter("All");
                    notify("");
                  }}
                >
                  {s === "Socials" ? "Social links" : s}
                  <span>
                    {rows.filter((r) => r.kind === s.toLowerCase()).length}
                  </span>
                </button>
              ))}
              <button
                aria-pressed={section === "Article review"}
                onClick={() => choose("Article review")}
              >
                Article review
              </button>
              <button
                aria-pressed={section === "Submissions"}
                onClick={() => choose("Submissions")}
              >
                Submissions
                {Object.values(updates.changes).some(Boolean) && (
                  <span role="status">Updated</span>
                )}
              </button>
            </aside>
            {section === "Article review" ? (
              <ArticleReview
                db={db}
                publish={(entry) =>
                  load((old) => [
                    entry,
                    ...old.filter((x) => x.id !== entry.id),
                  ])
                }
              />
            ) : section === "Submissions" ? (
              <Inbox
                db={db}
                updates={updates}
                onPublish={(profile) =>
                  load((old) => [
                    profile,
                    ...old.filter((x) => x.id !== profile.id),
                  ])
                }
              />
            ) : (
              <div>
                <div className="bar">
                  <h2>{social ? "Community social links" : section}</h2>
                  <button
                    className="btn primary"
                    disabled={busy}
                    onClick={() => open()}
                  >
                    <Plus />
                    {organiser
                      ? "Add organiser"
                      : social
                        ? "Add social link"
                        : gallery
                          ? "Add photos"
                          : "New entry"}
                  </button>
                </div>
                <div className="bar">
                  <input
                    type="search"
                    placeholder={"Search " + section.toLowerCase()}
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <select
                    aria-label="Publication status"
                    value={status}
                    onChange={(e) => filter(e.target.value)}
                  >
                    {["All", "Draft", "Published"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </div>
                {notice}
                {gallery && (
                  <p>
                    Published event photos appear in the gallery automatically.
                    Manage those photos in Events.
                  </p>
                )}
                {!visible.length && (
                  <p>
                    {subset.length
                      ? "No matching entries."
                      : "No entries yet. Create your first draft."}
                  </p>
                )}
                {visible.map((r) => (
                  <div className="bar record" key={r.id}>
                    {gallery &&
                      r.published &&
                      mediaPath.test(r.links.Image) && (
                        <a
                          aria-label="View photo"
                          target="_blank"
                          rel="noopener noreferrer"
                          href={r.links.Image}
                          className="galleryThumb"
                          style={{
                            backgroundImage: "url(" + r.links.Image + ")",
                          }}
                        />
                      )}
                    <div>
                      <small>
                        {r.published ? "Published" : "Draft"} · {r.tag}
                      </small>
                      <h3>{r.name}</h3>
                      {social && <div>{r.links.Profile}</div>}
                    </div>
                    <button disabled={busy} onClick={() => open(r)}>
                      <Pencil /> {gallery ? "Replace" : "Edit"}
                    </button>
                    <button disabled={busy} onClick={() => remove(r)}>
                      <Trash2 /> Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <dialog
            ref={dialog}
            aria-label="Content editor"
            onCancel={(e) => {
              if (busy) e.preventDefault();
            }}
          >
            <form key={revision} onSubmit={save}>
              <div className="bar">
                <h3>
                  {edit ? "Edit" : "New"} / {section}
                </h3>
                <button
                  type="button"
                  aria-label="Close"
                  disabled={busy}
                  onClick={() => {
                    dialog.current?.close();
                    notify("");
                  }}
                >
                  <X />
                </button>
              </div>
              {gallery ? (
                <>
                  <GalleryPicker busy={busy} replace={!!edit} />
                  {notice}
                  <button className="btn primary" disabled={busy}>
                    {busy ? "Posting…" : edit ? "Replace and post" : "Post"}
                  </button>
                </>
              ) : (
                <>
                  <label>
                    {social
                      ? "Platform name"
                      : builder || organiser
                        ? "Name"
                        : "Title"}
                    <input
                      name="name"
                      defaultValue={edit?.name}
                      required
                      maxLength={200}
                    />
                  </label>
                  {directoryEntry ? (
                    <>
                      {social && (
                        <label>
                          Community profile URL
                          <input
                            name="profile"
                            type="url"
                            placeholder="https://"
                            defaultValue={edit?.links.Profile}
                            required
                          />
                        </label>
                      )}
                      <label>
                        Display order (lowest first)
                        <input
                          type="number"
                          min="0"
                          max="9999"
                          name="author"
                          defaultValue={
                            edit?.author || (subset.length + 1) * 10
                          }
                          required
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label>
                        URL slug
                        <input
                          name="slug"
                          defaultValue={edit?.slug}
                          placeholder="Generated from title"
                          pattern="[a-z0-9]+(-[a-z0-9]+)*"
                          maxLength={200}
                        />
                      </label>
                      <label>
                        Category or skill
                        <input name="tag" defaultValue={edit?.tag} required />
                      </label>
                      <label>
                        Description or article
                        <textarea
                          name="body"
                          defaultValue={edit?.body}
                          rows={5}
                          required
                        />
                      </label>
                      <label>
                        Date
                        <input
                          name="date"
                          type="date"
                          defaultValue={edit?.date ?? ""}
                          required={event}
                        />
                      </label>
                      {event && (
                        <>
                          <label>
                            Start time (IST)
                            <input
                              type="time"
                              name="start"
                              defaultValue={istInput(edit?.starts_at).slice(11)}
                            />
                          </label>
                          <label>
                            End date and time (IST)
                            <input
                              type="datetime-local"
                              name="end"
                              defaultValue={istInput(edit?.ends_at)}
                            />
                          </label>
                          <p>Leave both blank for a date-only event.</p>
                        </>
                      )}
                      <label>
                        Author
                        <input name="author" defaultValue={edit?.author} />
                      </label>
                    </>
                  )}
                  {event && (
                    <>
                      <label>
                        Venue
                        <input name="venue" defaultValue={edit?.venue} />
                      </label>
                      <label>
                        <input
                          name="online"
                          type="checkbox"
                          defaultChecked={edit?.online}
                        />{" "}
                        Online
                      </label>
                    </>
                  )}
                  {(event || builder) && (
                    <label>
                      <input
                        name="featured"
                        type="checkbox"
                        defaultChecked={edit?.featured}
                      />{" "}
                      Featured
                    </label>
                  )}
                  {(builder || kind === "projects") && (
                    <label>
                      <input
                        name="open"
                        type="checkbox"
                        defaultChecked={edit?.open}
                      />{" "}
                      Open to collaboration
                    </label>
                  )}
                  {builder && (
                    <label>
                      <input
                        name="profile_consent"
                        type="checkbox"
                        defaultChecked={edit?.profile_consent}
                      />{" "}
                      This person agreed to a public profile
                    </label>
                  )}
                  {mediaLabels[kind] && (
                    <Uploader
                      db={db}
                      busy={busy}
                      kind={kind}
                      existing={edit?.links.Image}
                    />
                  )}
                  {event && (
                    <>
                      <label className="upload">
                        Add event photos
                        <input
                          type="file"
                          multiple
                          name="photos"
                          disabled={busy}
                          accept="image/jpeg,image/png,image/webp"
                        />
                        <small>
                          JPEG, PNG or WebP · Up to 4 MB each. Save to upload.
                        </small>
                      </label>
                      {eventPhotos(edit?.links ?? {}).map((url) => (
                        <Uploader
                          key={url}
                          db={db}
                          busy={busy}
                          kind={kind}
                          photo
                          existing={url}
                        />
                      ))}
                    </>
                  )}
                  {!social && (
                    <>
                      {organiser && <strong>Profile links</strong>}
                      {links.map((pair, i) => (
                        <div key={i} className="linkrow">
                          {pair.map((v, j) => (
                            <input
                              key={j}
                              required
                              type={j ? "url" : "text"}
                              placeholder={j ? "https://…" : "Link label"}
                              aria-label={j ? "URL" : "Link label"}
                              value={v}
                              onChange={(e) =>
                                link(
                                  links.map((p, k) =>
                                    k === i
                                      ? p.map((a, b) =>
                                          b === j ? e.target.value : a,
                                        )
                                      : p,
                                  ),
                                )
                              }
                            />
                          ))}
                          <button
                            type="button"
                            aria-label="Remove link"
                            onClick={() =>
                              link(links.filter((_, k) => i !== k))
                            }
                          >
                            <X />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          link([
                            ...links,
                            [
                              links.length
                                ? ""
                                : event
                                  ? "Register"
                                  : organiser
                                    ? "X"
                                    : "",
                              "",
                            ],
                          ])
                        }
                      >
                        <Plus />
                        Add link
                      </button>
                    </>
                  )}
                  <label>
                    <input
                      type="checkbox"
                      name="published"
                      defaultChecked={edit?.published}
                    />{" "}
                    Publish on the website
                  </label>
                  {notice}
                  <button className="btn primary" disabled={busy}>
                    {busy ? "Saving…" : "Save changes"}
                  </button>
                </>
              )}
            </form>
          </dialog>
        </>
      )}
    </main>
  );
}
