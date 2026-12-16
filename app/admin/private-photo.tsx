"use client";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mediaRequest } from "./uploader";
export default function PrivatePhoto({
  db,
  path,
}: {
  db: SupabaseClient;
  path: string;
}) {
  const [src, set] = useState("");
  useEffect(() => {
    let active = true,
      url = "";
    mediaRequest(db, path, "GET")
      .then(async (r) => {
        if (!r.ok) throw Error();
        const blob = await r.blob();
        if (active) {
          url = URL.createObjectURL(blob);
          set(url);
        }
      })
      .catch(() => {
        if (active) set("error");
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [db, path]);
  return src === "error" ? (
    <p>Photo unavailable</p>
  ) : src ? (
    <div
      className="avatar"
      role="img"
      aria-label="Submitted profile picture"
      style={{ backgroundImage: "url(" + src + ")" }}
    />
  ) : (
    <span>Loading photo…</span>
  );
}
