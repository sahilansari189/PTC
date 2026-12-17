"use client";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mediaRequest } from "./uploader";
export default function PrivatePhoto({
  db,
  path,
  article = false,
}: {
  db: SupabaseClient;
  path: string;
  article?: boolean;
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
      className={article ? "reviewImage" : "avatar"}
      role="img"
      aria-label={
        article ? "Submitted article image" : "Submitted profile picture"
      }
      style={{
        ...(article
          ? {
              height: 320,
              backgroundSize: "contain",
              backgroundPosition: "center",
              backgroundRepeat: "no-repeat",
            }
          : {}),
        backgroundImage: "url(" + src + ")",
      }}
    />
  ) : (
    <span>Loading photo…</span>
  );
}
