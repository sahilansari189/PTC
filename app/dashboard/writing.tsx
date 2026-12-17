import { useState, useEffect, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { articles, type SubmissionRow } from "../articles";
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
  const log = tag === "Ship log";
  useEffect(() => {
    let active = true;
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
    if (busy) return;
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
      : data.get("body");
    lock(true);
    tell("");
    try {
      await articles(db, "POST", {
        title: data.get("title"),
        author: data.get("author"),
        tag,
        body,
      });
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
        <label>
          Public byline
          <input
            required
            name="author"
            placeholder="Your name"
            maxLength={80}
          />
        </label>
        <div hidden={log}>
          <label>
            {tag} text
            <textarea
              name="body"
              rows={12}
              required={!log}
              disabled={log}
              minLength={10}
              maxLength={30000}
            />
          </label>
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
        </div>
        <p>
          Only your byline and post are published. An admin reviews each
          submission first. You can submit up to 10 posts in 24 hours.
        </p>
        <button className="btn primary" disabled={busy}>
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
        </div>
      ))}
    </div>
  );
}
