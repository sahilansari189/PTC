import PrivatePhoto from "./private-photo";
import { useState, useEffect } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Entry } from "./dashboard";
import { articles, type SubmissionRow } from "../articles";

export default function ArticleReview({
  db,
  publish,
}: {
  db: SupabaseClient;
  publish: (entry: Entry) => void;
}) {
  const [rows, set] = useState<SubmissionRow[]>(),
    [message, tell] = useState(""),
    [busy, lock] = useState(false),
    [version, reload] = useState(0);
  useEffect(() => {
    let active = true;
    articles(db, "GET", undefined, true)
      .then((data) => {
        if (active) set(data);
      })
      .catch((e) => {
        if (active) tell(e.message);
      });
    return () => {
      active = false;
    };
  }, [db, version]);
  async function decide(id: string, decision: "approve" | "reject") {
    if (
      busy ||
      !confirm(
        decision === "approve"
          ? "Publish this submission publicly?"
          : "Reject this submission?",
      )
    )
      return;
    lock(true);
    tell("");
    try {
      const result = await articles(db, "PATCH", { id, decision });
      if (result.entry) publish(result.entry);
      set((old) => old?.filter((row) => row.id !== id));
      tell(
        result.warning ||
          (result.entry ? "Approved and published." : "Submission rejected."),
      );
      reload((v) => v + 1);
    } catch (e) {
      tell(e instanceof Error ? e.message : "Review failed.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="articleReview">
      <div className="bar">
        <h2>Article review</h2>
        <button
          disabled={busy}
          onClick={() => {
            tell("");
            reload((v) => v + 1);
          }}
        >
          Refresh
        </button>
      </div>
      <div role="status">{message}</div>
      {!rows && !message && <p>Loading submissions…</p>}
      {rows?.length === 0 && <p>No articles awaiting review.</p>}
      {rows?.map((r) => (
        <details className="submission" key={r.id}>
          <summary>
            <small>
              {r.tag} · {r.created_at.slice(0, 10)}
            </small>
            <h3>{r.title}</h3>By {r.author}
          </summary>
          {(r.images?.length
            ? r.body?.split(/\[image:([1-6])\]/)
            : [r.body]
          )?.map((part, i) =>
            i % 2 ? (
              <PrivatePhoto
                key={i}
                db={db}
                article
                path={r.images![Number(part) - 1]}
              />
            ) : (
              <p
                key={i}
                style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
              >
                {part}
              </p>
            ),
          )}
          {r.live && (
            <a
              href={r.live}
              target="_blank"
              rel="noopener noreferrer"
              style={{ overflowWrap: "anywhere" }}
            >
              View live project ↗ {r.live}
            </a>
          )}
          <div className="bar">
            <button
              disabled={busy}
              className="btn primary"
              onClick={() => decide(r.id, "approve")}
            >
              {r.review === "publishing"
                ? "Finish publication"
                : "Approve & publish"}
            </button>
            {r.review === "pending" && (
              <button disabled={busy} onClick={() => decide(r.id, "reject")}>
                Reject
              </button>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
