"use client";
import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Entry } from "./dashboard";
import type { Submission } from "../schema";
import PrivatePhoto from "./private-photo";
import { RefreshCw } from "lucide-react";
const types = {
  join: "Join Community",
  volunteer: "Volunteers",
  speak: "Speakers",
  partner: "Partnerships",
  contact: "Contact",
  submit: "Project submissions",
};
export function useInboxUpdates(db: SupabaseClient, user: string) {
  const [versions, change] = useState<Record<string, number>>({});
  const [read, mark] = useState<Record<string, number>>({});
  const changes = Object.fromEntries(
    Object.entries(versions).filter(
      ([type, version]) => read[type] !== version,
    ),
  );
  const [live, connect] = useState(false);
  const [revision, bump] = useState(0);
  const seen = useCallback((type: string, version: number) => {
    mark((old) => (old[type] === version ? old : { ...old, [type]: version }));
  }, []);
  useEffect(() => {
    if (!user) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let channel: ReturnType<typeof db.channel> | undefined;
    let serial = 0;
    async function watch() {
      try {
        const {
          data: { session },
        } = await db.auth.getSession();
        if (!session || !active) return;
        const response = await fetch("/api/submissions?watch=1", {
          headers: { Authorization: "Bearer " + session.access_token },
          cache: "no-store",
        });
        if (response.status === 403) return;
        if (!response.ok) throw Error();
        const { topic } = await response.json();
        if (!active || !topic) return;
        channel = db
          .channel(topic)
          .on("broadcast", { event: "changed" }, ({ payload }) => {
            const type = payload?.type;
            if (
              !active ||
              typeof type !== "string" ||
              !Object.hasOwn(types, type)
            )
              return;
            const version = ++serial;
            change((old) => ({ ...old, [type]: version }));
          })
          .subscribe((state) => {
            if (!active) return;
            connect(state === "SUBSCRIBED");
            if (state === "SUBSCRIBED") bump((n) => n + 1);
          });
      } catch {
        if (active) timer = setTimeout(watch, 10000);
      }
    }
    void watch();
    return () => {
      active = false;
      clearTimeout(timer);
      if (channel) void db.removeChannel(channel);
    };
  }, [db, user]);
  const clearUpdates = useCallback(() => {
    change({});
    mark({});
    connect(false);
  }, []);
  return { changes, versions, live, revision, seen, clearUpdates };
}
type Result = {
  count: number;
  rows: {
    status: string;
    id: string;
    created_at: string;
    payload: Submission & { photo?: string };
  }[];
};
export default function Inbox({
  db,
  updates,
  onPublish,
}: {
  db: SupabaseClient;
  updates: ReturnType<typeof useInboxUpdates>;
  onPublish: (row: Entry) => void;
}) {
  const [type, choose] = useState("join"),
    [page, move] = useState(0),
    [version, reload] = useState(0),
    [result, set] = useState<Result>(),
    [error, fail] = useState("");

  const [pending, lock] = useState(false);
  const { changes, live, revision, seen } = updates;
  const incoming = updates.versions[type] || 0;
  const [readError, setReadError] = useState("");
  async function decide(
    id: string,
    decision: "approve" | "reject" | "revoke" | "restore",
    name?: string,
  ) {
    if (
      !confirm(
        decision === "revoke"
          ? `Revoke approval for ${name}? This hides the profile and disables member editing. All saved details will be kept.`
          : decision === "restore"
            ? `Reapprove ${name}? This republishes the saved Builders profile, including any edits and public links.`
            : decision === "approve"
              ? "Publish the previewed profile, including the selected contact links?"
              : "Reject this profile request? The registration stays private.",
      )
    )
      return;
    lock(true);
    fail("");
    try {
      const {
        data: { session },
      } = await db.auth.getSession();
      if (!session) throw Error("Sign in again.");
      const r = await fetch("/api/submissions", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id, decision }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok)
        throw Error(data?.error || "Unable to review. Check your access.");
      if (data.profile) onPublish(data.profile);
      reload((i) => i + 1);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Review failed.");
    } finally {
      lock(false);
    }
  }
  function reset() {
    set(undefined);
    fail("");
    reload((i) => i + 1);
  }
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let reading = false;
    let queued = false;
    async function read() {
      const {
        data: { session },
      } = await db.auth.getSession();
      if (!session) throw Error("Sign in again.");
      const r = await fetch("/api/submissions?type=" + type + "&page=" + page, {
        signal: controller.signal,
        headers: { Authorization: "Bearer " + session.access_token },
        cache: "no-store",
      });
      if (active && (r.status === 403 || r.status === 401)) set(undefined);
      if (!r.ok)
        throw Error(
          r.status === 403
            ? "Only the designated inbox administrator can review submissions."
            : "Unable to load submissions.",
        );
      const data = await r.json();
      if (active) {
        set(data);
        setReadError("");
        if (incoming && page === 0) seen(type, incoming);
      }
    }
    let failures = 0;
    async function sync() {
      if (document.hidden) return;
      if (!active) return;
      if (reading) {
        queued = true;
        return;
      }
      reading = true;
      clearTimeout(timer);
      try {
        await read();
        failures = 0;
      } catch (e) {
        failures = Math.min(failures + 1, 4);
        if (active)
          setReadError(
            e instanceof Error ? e.message : "Unable to load submissions.",
          );
      } finally {
        reading = false;
        if (active)
          timer = setTimeout(
            sync,
            queued
              ? 0
              : failures
                ? Math.min(60000, 5000 * 2 ** failures)
                : live
                  ? 45000
                  : 5000,
          );
        queued = false;
      }
    }
    const resume = () => {
      if (!document.hidden) void sync();
    };
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    void sync();
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [db, page, type, version, revision, incoming, live, seen]);
  return (
    <div>
      <small>Private inbox{live && !readError ? " · Live" : ""}</small>
      <div className="bar">
        <h2>Submissions</h2>
        <button onClick={reset}>
          <RefreshCw />
          Refresh
        </button>
      </div>
      <div className="bar">
        <select
          aria-label="Form"
          value={type}
          onChange={(e) => {
            choose(e.target.value);
            move(0);
            reset();
          }}
        >
          {Object.entries(types).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
              {changes[k] ? " · Updated" : ""}
            </option>
          ))}
        </select>
        <span role="status">
          {error ||
            readError ||
            (result ? result.count + " received" : "Loading…")}
        </span>
      </div>
      {page > 0 && !!changes[type] && (
        <button
          onClick={() => {
            move(0);
            reset();
          }}
        >
          View latest submissions
        </button>
      )}
      {result?.count === 0 && <p>No submissions yet.</p>}
      {result?.rows.map(({ id, created_at, payload: p, status }) => (
        <details key={id} className="submission">
          <summary>
            {p.name}
            {p.role && " · " + p.role}{" "}
            {type === "join" && <small> · {status}</small>}
            <br />
            <span>
              {new Date(created_at).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}{" "}
              IST
            </span>
          </summary>
          <dl>
            {Object.entries(
              type === "contact"
                ? { Email: p.email, Message: p.interests }
                : {
                    Email: p.email,
                    WhatsApp: p.phone,
                    "College or company": p.company,
                    [type === "join" ? "Technology interests" : "Message"]:
                      p.interests,
                    GitHub: p.github,
                    LinkedIn: p.linkedin,
                    Volunteer: p.volunteer,
                    Speaker: p.speaker,
                    "Communications consent": p.consent,
                    "Public profile opt-in": p.public,
                  },
            ).map(([key, val]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>
                  {typeof val === "boolean" ? (val ? "Yes" : "No") : val || "—"}
                </dd>
              </div>
            ))}
          </dl>
          {type === "join" &&
            (status === "Pending" || status === "Rejected") &&
            p.public === true && (
              <div className="review">
                <small>Public preview</small>
                <h3>{p.name}</h3>
                {p.role} · {p.interests}
                {p.photo && <PrivatePhoto db={db} path={p.photo} />}
                <p>
                  {p.showEmail
                    ? "Public email: " + p.email
                    : "Email stays private."}
                  <br />
                  {p.github && (
                    <>
                      GitHub · {p.github}
                      <br />
                    </>
                  )}
                  {p.linkedin && (
                    <>
                      LinkedIn · {p.linkedin.split(/[?#]/)[0]}
                      <br />
                    </>
                  )}
                  WhatsApp stays private.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    className="btn primary"
                    disabled={pending}
                    onClick={() => decide(id, "approve")}
                  >
                    Approve & publish
                  </button>
                  {status === "Pending" && (
                    <button
                      className="btn"
                      disabled={pending}
                      onClick={() => decide(id, "reject")}
                    >
                      Reject
                    </button>
                  )}
                </div>
              </div>
            )}
          {type === "join" && status === "Published" && (
            <div className="review flex flex-wrap items-center gap-4">
              <a href="/builders" target="_blank" rel="noopener">
                View Builders ↗
              </a>
              <button
                className="btn"
                disabled={pending}
                onClick={() => decide(id, "revoke", p.name)}
              >
                Revoke approval
              </button>
            </div>
          )}
          {type === "join" && status === "Unpublished" && p.public && (
            <div className="review">
              <p>
                The profile is hidden. Review the saved draft in Builders before
                republishing. It may differ from this registration.
              </p>
              <button
                className="btn primary"
                disabled={pending}
                onClick={() => decide(id, "restore", p.name)}
              >
                Reapprove & publish
              </button>
            </div>
          )}
        </details>
      ))}
      {result && result.count > 20 && (
        <div className="bar">
          <button
            disabled={!page}
            onClick={() => {
              move(page - 1);
              reset();
            }}
          >
            Previous
          </button>
          {page + 1}
          <button
            disabled={(page + 1) * 20 >= result.count}
            onClick={() => {
              move(page + 1);
              reset();
            }}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
