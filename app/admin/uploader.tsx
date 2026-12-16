"use client";
import PictureCrop from "../picture-crop";
import { useEffect, useState, useRef } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mediaLabels, mediaPath, maxBytes } from "../media";
export async function mediaRequest(
  db: SupabaseClient,
  url: string,
  method: string,
  body?: File,
) {
  if (!mediaPath.test(url) && !url.startsWith("/api/media?kind="))
    throw new Error("Invalid file path.");
  const {
    data: { session },
  } = await db.auth.getSession();
  if (!session) throw new Error("Please sign in again.");
  return fetch(url, {
    method,
    body,
    redirect: "error",
    headers: { Authorization: "Bearer " + session.access_token },
  });
}
export async function cleanup(db: SupabaseClient, url?: string) {
  if (!url || !mediaPath.test(url)) return "";
  try {
    const result = await mediaRequest(db, url, "DELETE");
    if (result.ok || result.status === 409) return "";
  } catch {}
  return " Storage cleanup failed. Check ptc-media for " + url.split("=")[1];
}
export default function Uploader({
  db,
  kind,
  existing,
  photo = false,
  busy,
}: {
  db: SupabaseClient;
  kind: string;
  existing?: string;
  photo?: boolean;
  busy: boolean;
}) {
  const [preview, show] = useState(""),
    [removed, remove] = useState(false),
    [file, pick] = useState<File>(),
    [error, warn] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true,
      object = "";
    async function display() {
      const blob =
        file ||
        (!removed && existing && mediaPath.test(existing)
          ? await mediaRequest(db, existing, "GET").then((r) =>
              r.ok ? r.blob() : undefined,
            )
          : undefined);
      if (!active) return;
      if (blob) object = URL.createObjectURL(blob);
      show(
        object ||
          (!removed && existing?.startsWith("https://") ? existing : ""),
      );
    }
    display().catch(() => {
      if (active) warn("Preview unavailable.");
    });
    return () => {
      active = false;
      if (object) URL.revokeObjectURL(object);
    };
  }, [existing, removed, file, db]);
  return (
    <div className="upload">
      {!photo && (
        <label>
          {mediaLabels[kind]}
          <input
            ref={input}
            disabled={busy}
            type="file"
            name="media"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              const invalid =
                f &&
                (f.size > maxBytes ||
                  !f.size ||
                  !["image/jpeg", "image/png", "image/webp"].includes(f.type));
              warn(invalid ? "Choose a valid image up to 4 MB." : "");
              if (invalid) e.target.value = "";
              pick(invalid ? undefined : f);
            }}
          />
        </label>
      )}
      <span>JPEG, PNG or WebP · up to 4 MB</span>
      {error && <div role="alert">{error}</div>}
      {preview && (
        <div
          role="img"
          aria-label="Image preview"
          style={{
            height: 180,
            background:
              "center / contain no-repeat url(" + JSON.stringify(preview) + ")",
          }}
        />
      )}
      {(kind === "builders" || kind === "organisers") && (
        <PictureCrop
          onApply={(files) => {
            const field = input.current;
            if (field) {
              field.files = files;
              field.dispatchEvent(new Event("change", { bubbles: true }));
            }
          }}
          preview={preview}
          busy={busy}
        />
      )}
      {(existing || file) && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (file) {
              pick(undefined);
              if (input.current) input.current.value = "";
            } else remove(!removed);
          }}
        >
          {file
            ? "Cancel selection"
            : removed
              ? "Restore image"
              : "Remove image"}
        </button>
      )}
      {removed && (
        <input
          type="hidden"
          name={photo ? "removePhoto" : "removeImage"}
          value={photo ? existing : "yes"}
        />
      )}
    </div>
  );
}
