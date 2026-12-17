"use client";
import { usePathname } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  X,
  UserRound,
  LayoutDashboard,
  LogOut,
  Eye,
  EyeOff,
  ArrowUpRight,
} from "lucide-react";

const headings = {
  login: "Welcome back.",
  signup: "Create an account.",
  forgot: "Reset password.",
  reset: "Set a new password.",
};
type Mode = keyof typeof headings;
export default function Member({
  config,
  closeMenu,
  email,
  identify,
}: {
  config?: { url: string; key: string };
  email: string | null;
  identify: (email: string) => void;
  closeMenu: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  const [db, setDb] = useState<SupabaseClient | null>(null);
  const [authError, setAuthError] = useState(false);
  const [googleBusy, redirecting] = useState(false);
  async function googleLogin() {
    if (!db || !config || busy || googleBusy) return;
    notify("");
    redirecting(true);
    try {
      const response = await fetch(new URL("/auth/v1/settings", config.url), {
        headers: { apikey: config.key },
        cache: "no-store",
        signal: AbortSignal.timeout(9000),
      });
      if (!response.ok) throw Error();
      if (!(await response.json()).external?.google) {
        notify("Google sign-in is not enabled yet. Please use email below.");
        return;
      }
      const intent = new URLSearchParams(location.search).get("write");
      try {
        if (
          path === "/dashboard" &&
          intent &&
          ["article", "ship-log", "recap"].includes(intent)
        )
          sessionStorage.setItem("ptc-writing", intent);
        else sessionStorage.removeItem("ptc-writing");
      } catch {
        /* The dashboard also exposes the writing tab directly. */
      }
      const { error } = await db.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin + "/dashboard",
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
    } catch {
      notify("Google sign-in is unavailable. Try again or use email below.");
    } finally {
      redirecting(false);
    }
  }
  const [mode, select] = useState<Mode>("login"),
    [message, notify] = useState(""),
    [busy, setBusy] = useState(false),
    [visible, reveal] = useState(false);
  function change(next: Mode) {
    select(next);
    notify("");
    reveal(false);
  }
  const loadAuth = useRef<() => void>(() => {});
  useEffect(() => {
    if (!config) {
      identify("");
      return;
    }
    let active = true,
      loading = false;
    let unsubscribe: (() => void) | undefined;
    const open = () => {
      init();
      dialog.current?.showModal();
    };
    async function init() {
      if (loading || !active) return;
      loading = true;
      try {
        const { memberClient } = await import("./member-client");
        if (!active) return;
        const db = memberClient(config);
        if (!db) throw Error();
        // Subscribe before the client delivers the password recovery event.
        const { data } = db.auth.onAuthStateChange((event, session) => {
          if (!active) return;
          identify(session?.user.email || "");
          if (event === "PASSWORD_RECOVERY") {
            change("reset");
            dialog.current?.showModal();
          }
          if (event === "SIGNED_OUT") change("login");
        });

        unsubscribe = () => data.subscription.unsubscribe();
        setDb(db);
        setAuthError(false);
        const fragment = new URLSearchParams(window.location.hash.slice(1));
        if (
          window.location.pathname === "/dashboard" &&
          fragment.has("error")
        ) {
          const cancelled = fragment.get("error") === "access_denied";
          void db.auth.getSession().then(() => {
            window.history.replaceState(null, "", window.location.pathname);
            notify(
              cancelled
                ? "Google sign-in was cancelled."
                : "Sign-in did not finish. Please try again.",
            );
            open();
          });
        }
      } catch {
        loading = false;
        if (active) setAuthError(true);
      }
    }
    function storage(e: StorageEvent) {
      if (e.key === "ptc-member-session" && e.newValue) void init();
    }
    loadAuth.current = init;
    try {
      if (
        path === "/dashboard" ||
        /access_token=|error=|type=recovery/.test(location.hash) ||
        location.search.includes("code=") ||
        localStorage.getItem("ptc-member-session")
      )
        void init();
      else identify("");
    } catch {
      void init();
    }
    window.addEventListener("ptc-login", open);
    window.addEventListener("storage", storage);
    return () => {
      active = false;
      unsubscribe?.();
      window.removeEventListener("ptc-login", open);
      window.removeEventListener("storage", storage);
    };
  }, [config, path, identify]);
  const account = email && mode !== "reset";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db || busy || googleBusy) return;
    const fields = new FormData(e.currentTarget);
    const address = String(fields.get("email") || "").trim(),
      password = String(fields.get("password") || "");
    const redirectTo = window.location.origin + "/";
    setBusy(true);
    notify("");
    try {
      if (mode === "login") {
        const { error } = await db.auth.signInWithPassword({
          email: address,
          password,
        });
        if (error) {
          notify(
            "Could not sign in. Check your email and password, and confirm your email first.",
          );
          return;
        }
        dialog.current?.close();
      } else if (mode === "signup") {
        const { data, error } = await db.auth.signUp({
          email: address,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (error) throw error;
        change("login");
        if (!data.session)
          notify(
            "Check your inbox for a confirmation link. If you already have an account, log in or reset your password.",
          );
      } else if (mode === "forgot") {
        const { error } = await db.auth.resetPasswordForEmail(address, {
          redirectTo,
        });
        if (error) throw error;
        change("login");
        notify(
          "If an account exists, check your inbox for the password reset link.",
        );
      } else {
        const { error } = await db.auth.updateUser({ password });
        if (error) throw error;
        change("login");
        notify("Password updated.");
      }
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err ? err.code : "";
      const message = err instanceof Error ? err.message : "";
      if (
        code === "over_email_send_rate_limit" ||
        /email rate limit exceeded/i.test(message)
      ) {
        notify(
          "We couldn’t send the email because the site reached its sending limit. Try again later. If you already have an account, log in instead.",
        );
        return;
      }
      if (
        code === "email_address_not_authorized" ||
        /email address not authorized/i.test(message)
      ) {
        notify(
          "Email delivery isn’t enabled for this address. Please contact the community organizers.",
        );
        return;
      }
      notify(
        err instanceof Error ? err.message : "Unable to connect. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (account)
    return (
      <AccountMenu key={email} email={email} db={db} closeMenu={closeMenu} />
    );
  return (
    <>
      <button
        className="memberTrigger"
        aria-haspopup="dialog"
        onClick={() => {
          loadAuth.current();
          closeMenu();
          dialog.current?.showModal();
        }}
      >
        {email && <UserRound />}
        {email ? "Account" : "Log in"}
      </button>
      <dialog
        className="memberWindow"
        ref={dialog}
        aria-labelledby="memberTitle"
        onClose={() => {
          reveal(false);
          notify("");
          dialog.current?.querySelector("form")?.reset();
        }}
      >
        <div className="flex items-center justify-between">
          <small>{"// Prayagraj Tech Community"}</small>
          <button
            aria-label="Close login"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        <h2 id="memberTitle">{headings[mode]}</h2>
        {!config || authError ? (
          <p>Member login is currently unavailable.</p>
        ) : !db ? (
          <p role="status">Loading sign-in…</p>
        ) : (
          <form key={mode} onSubmit={submit}>
            {(mode === "login" || mode === "signup") && (
              <>
                <button
                  type="button"
                  className="googleLogin"
                  onClick={googleLogin}
                  disabled={busy || googleBusy}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.12-1.44.34-2.1V7.06H2.18a11 11 0 0 0 0 9.88z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.37c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1a11 11 0 0 0-9.82 6.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37Z"
                    />
                  </svg>
                  {googleBusy ? "Connecting…" : "Continue with Google"}
                </button>
                <div role="status">{message}</div>
                <div className="emailDivider">or use email</div>
              </>
            )}
            {mode === "signup" && (
              <p>
                Already joined the community? Use your registration email to
                create your login. Your public profile stays unchanged.
              </p>
            )}
            {mode !== "reset" && (
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                />
              </label>
            )}
            {mode !== "forgot" && (
              <label>
                {mode === "login" ? "Password" : "New password"}
                <span className="passwordBox">
                  <input
                    name="password"
                    type={visible ? "text" : "password"}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    required
                    minLength={mode === "login" ? 1 : 8}
                    placeholder={
                      mode === "login"
                        ? "Enter your password"
                        : "At least 8 characters"
                    }
                  />
                  <button
                    type="button"
                    aria-label={visible ? "Hide password" : "Show password"}
                    onClick={() => reveal(!visible)}
                  >
                    {visible ? <EyeOff /> : <Eye />}
                  </button>
                </span>
              </label>
            )}
            {mode === "login" && (
              <button
                type="button"
                className="accent self-end"
                disabled={busy || googleBusy}
                onClick={() => change("forgot")}
              >
                Forgot password?
              </button>
            )}
            {(mode === "forgot" || mode === "reset") && (
              <div role="status">{message}</div>
            )}
            <button
              type="submit"
              className={
                mode === "login" || mode === "signup" ? "btn" : "btn primary"
              }
              disabled={busy || googleBusy}
            >
              {busy
                ? "Please wait…"
                : mode === "login"
                  ? "Log in"
                  : mode === "signup"
                    ? "Create account"
                    : mode === "forgot"
                      ? "Send reset link"
                      : "Update password"}
              <ArrowUpRight />
            </button>
            {mode !== "reset" && (
              <button
                type="button"
                className="justify-center"
                disabled={busy || googleBusy}
                onClick={() => change(mode === "login" ? "signup" : "login")}
              >
                {mode === "login" ? "Create account" : "Back to login"}
              </button>
            )}
          </form>
        )}
      </dialog>
    </>
  );
}

function AccountMenu({
  email,
  db,
  closeMenu,
}: {
  email: string;
  db: SupabaseClient | null;
  closeMenu: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (
        event.target instanceof Node &&
        !trigger.current?.contains(event.target) &&
        !panel.current?.contains(event.target)
      )
        setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  async function signOut() {
    if (!db || busy) return;
    setBusy(true);
    setError(false);
    try {
      const result = await db.auth.signOut({ scope: "local" });
      if (result.error) throw result.error;
      setOpen(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        ref={trigger}
        className="memberTrigger"
        aria-expanded={open}
        aria-controls={open ? "accountPanel" : undefined}
        onClick={() => {
          closeMenu();
          setOpen(!open);
        }}
      >
        <UserRound />
        Account
      </button>
      {open && (
        <div ref={panel} id="accountPanel" className="accountPanel">
          <span title={email}>{email}</span>
          <Link href="/dashboard" onClick={() => setOpen(false)}>
            <LayoutDashboard size={16} />
            My dashboard
          </Link>
          <button disabled={busy || !db} onClick={signOut}>
            <LogOut size={16} />
            {busy ? "Signing out…" : "Sign out"}
          </button>
          {error && <p role="alert">Couldn’t sign out. Try again.</p>}
        </div>
      )}
    </>
  );
}
