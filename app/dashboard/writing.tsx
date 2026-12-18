import { articleLimit, maxBytes } from "../media";
import { useRef, useState, useEffect, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { articles, type SubmissionRow } from "../articles";
import { AuthorLine, type AuthorProfile } from "../builder-card";
import Link from "next/link";
function Preview({ file }: { file: File }) {
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (preview.current)
      preview.current.style.backgroundImage = "url(" + url + ")";
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div
      ref={preview}
      role="img"
      aria-label={file.name}
      style={{
        height: 240,
        backgroundPosition: "center",
        backgroundSize: "contain",
        backgroundRepeat: "no-repeat",
      }}
    />
  );
}
export default function Writing({
  db,
  initial,
}: {
  db: SupabaseClient;
  initial: string;
}) {
  const [tag, select] = useState(initial),
    [busy, lock] = useState(false),
    [message, tell] = useState(""),
    [rows, set] = useState<SubmissionRow[]>([]),
    [revision, reload] = useState(0);
  const [blocks, edit] = useState<{ text: string; image?: File }[]>([
    { text: "" },
  ]);
  const log = tag === "Ship log";
  const [identity, setIdentity] = useState<AuthorProfile | null>();
  const [editing, setEditing] = useState<SubmissionRow | null>(null);
  useEffect(() => {
    let active = true;
    articles(db, "GET", undefined, false, true)
      .then((result) => {
        if (active) setIdentity(result.profile);
      })
      .catch((e) => {
        if (active) tell(e.message);
      });
    articles(db, "GET")
      .then((r) => {
        if (active) set(r);
      })
      .catch((e) => {
        if (active) tell(e.message);
      });
    return () => {
      active = false;
    };
  }, [db, revision]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !identity) return;
    const form = e.currentTarget,
      data = new FormData(form);
    if (
      log &&
      ["Built", "Broke", "Learned"].some(
        (k) => !String(data.get(k) ?? "").trim(),
      )
    )
      return tell("Complete all three prompts.");
    const body = log
      ? ["Built", "Broke", "Learned"]
          .map((k) => k + " — " + String(data.get(k)).trim())
          .join("\n")
      : blocks
          .map((b, i) => (i ? "\n\n[image:" + i + "]\n\n" : "") + b.text)
          .join("");
    if (
      !log &&
      (blocks
        .map((b) => b.text)
        .join("")
        .trim().length < 10 ||
        body.length > 30000)
    )
      return tell(
        "Write at least 10 characters and keep the post under 30,000 characters.",
      );
    const live = String(data.get("live") || "").trim();
    if (live && !/^https:\/\//i.test(live))
      return tell("Use an HTTPS project link.");
    lock(true);
    tell("");
    try {
      const payload = {
        title: data.get("title"),
        tag,
        body,
        ...(live ? { live } : {}),
      };
      const upload = new FormData();
      upload.append("payload", JSON.stringify(payload));
      if (!log)
        for (const block of blocks)
          if (block.image) upload.append("image", block.image);
      await articles(db, "POST", upload);
      if (!log) edit([{ text: "" }]);
      form.reset();
      tell(
        "Submitted for review. Your post will appear publicly after approval.",
      );
      reload((v) => v + 1);
    } catch (e) {
      tell(e instanceof Error ? e.message : "Please retry.");
    } finally {
      lock(false);
    }
  }
  async function revise(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing || busy) return;
    const data = new FormData(e.currentTarget);
    const live = String(data.get("live") || "").trim();
    lock(true);
    try {
      await articles(db, "PUT", {
        id: editing.id,
        title: String(data.get("title") || ""),
        body: String(data.get("body") || ""),
        ...(live ? { live } : {}),
      });
      setEditing(null);
      tell(
        "Revision sent for review. The publication will be visible again after approval.",
      );
      reload((v) => v + 1);
    } catch (e) {
      tell(e instanceof Error ? e.message : "Please retry.");
    } finally {
      lock(false);
    }
  }
  async function withdraw(row: SubmissionRow) {
    if (
      busy ||
      !window.confirm(
        "Remove this publication from the website and moderation queue?",
      )
    )
      return;
    lock(true);
    try {
      await articles(db, "DELETE", { id: row.id });
      if (editing?.id === row.id) setEditing(null);
      tell("Publication withdrawn.");
      reload((v) => v + 1);
    } catch (e) {
      tell(e instanceof Error ? e.message : "Please retry.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="writing">
      <h2>My writing</h2>
      <div className="writingTabs">
        {["Article", "Recap", "Ship log"].map((t) => (
          <button
            key={t}
            disabled={busy}
            aria-pressed={t === tag}
            onClick={() => select(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <form onSubmit={submit}>
        <label>
          Title
          <input required name="title" minLength={2} maxLength={160} />
        </label>
        <div className="publishingAs">
          <small>Publishing as</small>
          {identity ? (
            <AuthorLine profile={identity} />
          ) : identity === null ? (
            <p>
              An approved public builder profile is required to publish.{" "}
              <Link href="/dashboard">Check your profile</Link>.
            </p>
          ) : (
            <p>Loading your profile…</p>
          )}
        </div>
        <div hidden={log}>
          {blocks.map((block, i) => (
            <div key={i}>
              {block.image && (
                <>
                  <Preview file={block.image} />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const next = blocks.slice();
                      next[i - 1] = {
                        ...next[i - 1],
                        text: [next[i - 1].text, block.text]
                          .filter(Boolean)
                          .join("\n\n"),
                      };
                      next.splice(i, 1);
                      edit(next);
                    }}
                  >
                    Remove image
                  </button>
                </>
              )}
              <label>
                {i ? "Continue writing" : tag + " text"}
                <textarea
                  rows={blocks.length === 1 ? 12 : 5}
                  disabled={log || busy}
                  maxLength={30000}
                  value={block.text}
                  onChange={(e) =>
                    edit(
                      blocks.map((b, j) =>
                        i === j ? { ...b, text: e.target.value } : b,
                      ),
                    )
                  }
                />
              </label>
              {blocks.length <= articleLimit && (
                <label>
                  Insert images below
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    disabled={log || busy}
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      e.target.value = "";
                      const next = blocks.slice();
                      next.splice(
                        i + 1,
                        0,
                        ...files.map((image) => ({ image, text: "" })),
                      );
                      if (
                        next.length > articleLimit + 1 ||
                        next.reduce((sum, b) => sum + (b.image?.size ?? 0), 0) >
                          maxBytes
                      )
                        return tell("Choose up to six images totalling 4 MB.");
                      tell("");
                      edit(next);
                    }}
                  />
                </label>
              )}
            </div>
          ))}
          <p>
            JPEG, PNG or WebP · Up to 6 images, 4 MB combined. The first image
            appears on the article card.
          </p>
        </div>
        <div hidden={!log}>
          {["Built", "Broke", "Learned"].map((k, i) => (
            <label key={k}>
              {["What did you build?", "What broke?", "What did you learn?"][i]}
              <textarea
                name={k}
                rows={2}
                required={log}
                disabled={!log}
                maxLength={1200}
              />
            </label>
          ))}
          <label>
            Live project link (optional)
            <input
              type="url"
              name="live"
              maxLength={2048}
              placeholder="https://"
              disabled={!log}
            />
          </label>
        </div>
        <p>
          Your public builder identity and post are published. An admin reviews
          each submission first. You can submit up to 10 posts in 24 hours.
        </p>
        <button className="btn primary" disabled={busy || !identity}>
          {busy ? "Submitting…" : "Submit for review"}
        </button>
        <div role="status">{message}</div>
      </form>
      <div className="profileTop">
        <h3>Recent submissions</h3>
        <button onClick={() => reload((v) => v + 1)}>Refresh</button>
      </div>
      {rows.map((r) => (
        <div className="writingRow" key={r.id}>
          <strong>{r.title}</strong>
          <span>
            {r.tag} · {r.review === "publishing" ? "In review" : r.review}
          </span>
          {["pending", "approved", "rejected"].includes(r.review) && (
            <div className="writingActions">
              <button
                type="button"
                disabled={busy || !identity}
                onClick={() => setEditing(r)}
              >
                Edit
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void withdraw(r)}
              >
                Remove
              </button>
            </div>
          )}
        </div>
      ))}
      {editing && (
        <form key={editing.id} onSubmit={revise} className="writingRevision">
          <h3>Edit publication</h3>
          <p>
            Edits are reviewed again. Keep the existing image markers in their
            original order.
          </p>
          <label>
            Title
            <input
              name="title"
              required
              minLength={2}
              maxLength={160}
              defaultValue={editing.title}
            />
          </label>
          <label>
            Text
            <textarea
              name="body"
              required
              minLength={10}
              maxLength={30000}
              rows={8}
              defaultValue={editing.body || ""}
            />
          </label>
          {editing.tag === "Ship log" && (
            <label>
              Live project link (optional)
              <input
                name="live"
                type="url"
                defaultValue={editing.live || ""}
                maxLength={2048}
              />
            </label>
          )}
          <div className="writingActions">
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditing(null)}
            >
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={busy}>
              Submit revision
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
