import { useState, useEffect } from "react";
import { maxBytes } from "../media";

export default function GalleryPicker({
  replace,
  busy,
}: {
  replace: boolean;
  busy: boolean;
}) {
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(
    () => () => previews.forEach((url) => URL.revokeObjectURL(url)),
    [previews],
  );
  return (
    <>
      <label className="upload">
        {replace ? "Choose a replacement photo" : "Choose one or more photos"}
        <input
          name="photos"
          type="file"
          multiple={!replace}
          required
          disabled={busy}
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const field = e.currentTarget;
            const files = Array.from(field.files ?? []);
            const invalid = files.some(
              (f) =>
                !f.size ||
                f.size > maxBytes ||
                !["image/jpeg", "image/png", "image/webp"].includes(f.type),
            );
            field.setCustomValidity(
              invalid ? "Choose JPEG, PNG or WebP photos up to 4 MB each." : "",
            );
            if (invalid) field.reportValidity();
            setPreviews(
              invalid ? [] : files.map((f) => URL.createObjectURL(f)),
            );
          }}
        />
        <span>JPEG, PNG or WebP · 4 MB each</span>
      </label>
      {previews.length > 0 && (
        <div className="galleryPreviews">
          {previews.map((url, i) => (
            <div
              key={url}
              role="img"
              aria-label={"Selected photo " + (i + 1)}
              style={{ backgroundImage: "url(" + url + ")" }}
            />
          ))}
        </div>
      )}
    </>
  );
}
