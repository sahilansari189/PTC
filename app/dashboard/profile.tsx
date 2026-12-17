"use client";
import { useState, useEffect, useRef } from "react";
import Writing from "./writing";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, Save } from "lucide-react";
import { memberClient, type Config } from "../member-client";
import Uploader from "../admin/uploader";
import type { SupabaseClient } from "@supabase/supabase-js";
type Profile = {
  topic?: string;
  status: string;
  name: string;
  role: string;
  interests: string;
  github: string;
  linkedin: string;
  showEmail: boolean;
  image: string;
  slug: string;
  open: boolean;
};
const statuses: Record<string, string> = {
  unregistered:
    "No registration matches this verified email. Join the community with this address to request a builder profile.",
  pending:
    "Your registration is awaiting review. You can edit your builder profile once it is approved.",
  private:
    "Your registration is private. Contact an organizer to request a public profile.",
  unpublished:
    "Your profile is currently unpublished. Contact an organizer to restore it.",
  rejected:
    "Your profile request was declined. Contact an organizer for details.",
};
export default function Dashboard({ config }: { config?: Config }) {
  const write = useSearchParams().get("write");
  const router = useRouter();
  const [db] = useState(() => memberClient(config)),
    [email, identify] = useState<string | null>(null);
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_, session) =>
      identify(session?.user.email ?? ""),
    );
    return () => data.subscription.unsubscribe();
  }, [db]);
  useEffect(() => {
    if (!email) return;
    try {
      const intent = sessionStorage.getItem("ptc-writing");
      sessionStorage.removeItem("ptc-writing");
      if (!write && intent && ["article", "ship-log", "recap"].includes(intent))
        router.replace("/dashboard?write=" + intent);
    } catch {
      /* Storage may be disabled. */
    }
  }, [email, router, write]);
  return (
    <section className="wrap myProfile">
      <small>{"// Member dashboard"}</small>
      <div className="writingTabs">
        <Link aria-current={!write ? "page" : undefined} href="/dashboard">
          My profile
        </Link>
        <Link
          aria-current={write ? "page" : undefined}
          href="/dashboard?write=article"
        >
          My writing
        </Link>
      </div>
      {!write && <h2>My builder profile</h2>}
      {!config ? (
        <p>Member login is unavailable.</p>
      ) : email === null ? (
        <p>Checking your session…</p>
      ) : !email || !db ? (
        <>
          <p>
            {write
              ? "Sign in to submit your writing for review."
              : "Sign in with the verified email you used to join the community."}
          </p>
          <button
            className="btn primary"
            onClick={() => window.dispatchEvent(new Event("ptc-login"))}
          >
            Log in
          </button>
        </>
      ) : write ? (
        <Writing
          key={email + write}
          db={db}
          initial={
            write === "ship-log"
              ? "Ship log"
              : write === "recap"
                ? "Recap"
                : "Article"
          }
        />
      ) : (
        <Editor key={email} db={db} email={email} />
      )}
    </section>
  );
}
async function request(db: SupabaseClient, email: string, body?: FormData) {
  const {
    data: { session },
  } = await db.auth.getSession();
  if (!session || session.user.email !== email)
    throw Error("Sign in again to load your profile.");
  const response = await fetch("/api/member", {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + session.access_token },
    cache: "no-store",
    body,
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Unable to load profile.");
  return data as Profile;
}
function Editor({ db, email }: { db: SupabaseClient; email: string }) {
  const [profile, set] = useState<Profile>(),
    [message, tell] = useState(""),
    [busy, lock] = useState(false),
    [rev, reset] = useState(0);
  const router = useRouter();
  const accessVersion = useRef(0);
  const checkAccess = useRef(() => {});
  useEffect(() => {
    let active = true;
    let reading = false,
      queued = false;
    let status = "";
    let topic = "";
    let channel: ReturnType<typeof db.channel> | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let connected = false;
    // The event only invalidates the snapshot. Only the authenticated API
    // decides access. Serialize checks and replay changes received mid-read.
    async function sync() {
      if (!active) return;
      if (reading) {
        queued = true;
        return;
      }
      reading = true;
      clearTimeout(timer);
      let retry = false;
      try {
        const next = await request(db, email);
        if (!active) return;
        if (next.status !== status) {
          status = next.status;
          accessVersion.current++;
          tell("");
          set(next);
        }
        // Leave unsaved form fields alone when access hasn't changed.
        if (next.topic && next.topic !== topic) {
          if (channel) void db.removeChannel(channel);
          topic = next.topic;
          channel = db
            .channel(topic)
            .on("broadcast", { event: "changed" }, () => void sync())
            .subscribe((state) => {
              if (!active) return;
              connected = state === "SUBSCRIBED";
              void sync();
            });
        }
      } catch (e) {
        retry = true;
        if (active && !status)
          tell(e instanceof Error ? e.message : "Retrying…");
      } finally {
        reading = false;
        if (active) {
          timer = setTimeout(
            sync,
            queued ? 0 : retry || !connected ? 5000 : 45000,
          );
          queued = false;
        }
      }
    }
    checkAccess.current = sync;
    const resume = () => {
      if (!document.hidden) void sync();
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("pageshow", resume);
    void sync();
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("pageshow", resume);
      if (channel) void db.removeChannel(channel);
    };
  }, [db, email]);
  if (!profile)
    return <p role="status">{message || "Finding your registration…"}</p>;
  if (profile.status !== "published")
    return (
      <>
        <p role="status">{statuses[profile.status]}</p>
        <Link
          className="btn primary"
          href={profile.status === "unregistered" ? "/join" : "/contact"}
        >
          {profile.status === "unregistered"
            ? "Join Community"
            : "Contact organizers"}{" "}
          <ArrowUpRight />
        </Link>
      </>
    );
  return (
    <>
      <div className="profileTop">
        <small role="status">● Published</small>
        <a href={"/builders/" + profile.slug}>
          View public profile <ArrowUpRight />
        </a>
      </div>
      <form
        key={rev}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = new FormData(e.currentTarget);
          const payload = new FormData();
          const fields = Object.fromEntries(
            ["name", "role", "interests", "github", "linkedin"].map((k) => [
              k,
              String(form.get(k) || "").trim(),
            ]),
          );
          payload.set(
            "profile",
            JSON.stringify({
              ...fields,
              open: form.has("open"),
              showEmail: form.has("showEmail"),
              removeImage: form.has("removeImage"),
            }),
          );
          const file = form.get("media");
          if (file instanceof File && file.size) payload.set("photo", file);
          lock(true);
          const version = accessVersion.current;
          tell("");
          try {
            const saved = await request(db, email, payload);
            if (version !== accessVersion.current) return;
            set(saved);
            reset((v) => v + 1);
            tell("Your public profile has been updated.");
            router.refresh();
          } catch (e) {
            if (version !== accessVersion.current) return;
            checkAccess.current();
            tell(e instanceof Error ? e.message : "Save failed. Please retry.");
          } finally {
            lock(false);
          }
        }}
      >
        <div>
          <Uploader
            db={db}
            kind="builders"
            existing={profile.image}
            busy={busy}
          />
          <p>
            Saved changes appear publicly. Your WhatsApp number stays private.
          </p>
        </div>
        <fieldset disabled={busy}>
          <label>
            Display name
            <input
              name="name"
              required
              maxLength={120}
              defaultValue={profile.name}
            />
          </label>
          <label>
            Current role
            <input
              name="role"
              required
              maxLength={160}
              defaultValue={profile.role}
            />
          </label>
          <label>
            Bio and technology interests
            <textarea
              name="interests"
              rows={4}
              required
              maxLength={3000}
              defaultValue={profile.interests}
            />
          </label>
          <label>
            GitHub
            <input
              type="url"
              name="github"
              defaultValue={profile.github}
              placeholder="https://github.com/username"
            />
          </label>
          <label>
            LinkedIn
            <input
              type="url"
              name="linkedin"
              defaultValue={profile.linkedin}
              placeholder="https://www.linkedin.com/in/username"
            />
          </label>
          <label>
            <input type="checkbox" name="open" defaultChecked={profile.open} />
            Open to collaboration
          </label>
          <label>
            <input
              type="checkbox"
              name="showEmail"
              defaultChecked={profile.showEmail}
            />
            Show my verified email publicly ({email})
          </label>
          <div role="status">{message}</div>
          <button className="btn primary" type="submit">
            <Save />
            {busy ? "Saving…" : "Save changes"}
          </button>
        </fieldset>
      </form>
    </>
  );
}
