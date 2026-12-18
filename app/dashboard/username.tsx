import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { usernameHint, usernameIssue } from "../username";

export default function Username({
  db,
  current,
}: {
  db: SupabaseClient;
  current: string;
}) {
  const [name, setName] = useState(current);
  const [result, setResult] = useState("");
  const changed = name !== current;
  const issue = changed ? usernameIssue(name) : "";
  useEffect(() => {
    if (!changed || issue) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const {
          data: { session },
        } = await db.auth.getSession();
        if (!session) throw Error();
        const response = await fetch(
          "/api/member?username=" + encodeURIComponent(name),
          {
            headers: { Authorization: "Bearer " + session.access_token },
            cache: "no-store",
            signal: controller.signal,
          },
        );
        const data = await response.json();
        if (!response.ok || typeof data.available !== "boolean") throw Error();
        if (!controller.signal.aborted)
          setResult(data.available ? "Available" : "Taken");
      } catch {
        if (!controller.signal.aborted)
          setResult("Couldn’t check availability. Saving will check again.");
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [db, changed, issue, name]);
  const error =
    issue || (result === "Taken" ? "That username is taken. Try another." : "");
  return (
    <div className="usernameField">
      <label>
        Username
        <input
          name="username"
          required
          value={name}
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          aria-describedby="usernameHelp"
          aria-invalid={!!error}
          ref={(input) => {
            input?.setCustomValidity(error);
          }}
          onChange={(event) => {
            setName(event.target.value.toLowerCase());
            setResult("");
          }}
        />
      </label>
      <div id="usernameHelp">
        {!issue && <div>/builders/{name}</div>}
        <div role="status">
          {error ||
            (changed ? result || "Checking availability…" : usernameHint)}
        </div>
        {changed && !error && (
          <div>
            Saving changes your public link and keeps your previous link pointing to you.
          </div>
        )}
      </div>
    </div>
  );
}
