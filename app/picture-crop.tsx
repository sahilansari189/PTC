"use client";
import { useEffect, useRef, useState } from "react";
import { Crop } from "lucide-react";
import { maxBytes } from "./media";

type Props = {
  onApply: (files: FileList) => void;
  preview: string;
  busy: boolean;
};
const centre = { x: 0.5, y: 0.5, zoom: 1 };
const clamp = (n: number, margin: number) =>
  Math.max(margin, Math.min(1 - margin, n));

export default function PictureCrop({ onApply, preview, busy }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const [photo, setPhoto] = useState<HTMLImageElement>();
  const [view, setView] = useState(centre);
  const [saving, setSaving] = useState(false);
  const [error, report] = useState("");
  const width = photo?.naturalWidth || 1,
    height = photo?.naturalHeight || 1;
  const side = Math.min(width, height) / view.zoom;
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context || !photo) return;
    const size = context.canvas.width;
    context.clearRect(0, 0, size, size);
    context.drawImage(
      photo,
      view.x * width - side / 2,
      view.y * height - side / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
  }, [photo, side, width, height, view]);

  if (!preview.startsWith("blob:")) return null;
  function adjust(dx: number, dy: number, zoom = view.zoom) {
    const nextSide = Math.min(width, height) / zoom;
    setView((v) => ({
      x: clamp(v.x - (dx * side) / width, nextSide / (2 * width)),
      y: clamp(v.y - (dy * side) / height, nextSide / (2 * height)),
      zoom,
    }));
  }
  async function open() {
    setView(centre);
    report("");
    setPhoto(undefined);
    dialog.current?.showModal();
    const image = new Image();
    image.src = preview;
    try {
      await image.decode();
      if (dialog.current?.open) setPhoto(image);
    } catch {
      report("Unable to open this picture. Choose another image.");
    }
  }
  async function apply() {
    const source = canvas.current;
    if (!source || !photo) return;
    setSaving(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        source.toBlob(resolve, "image/webp", 0.94),
      );
      if (!blob || blob.size > maxBytes) throw Error();
      const transfer = new DataTransfer();
      transfer.items.add(
        new File(
          [blob],
          blob.type === "image/webp" ? "profile.webp" : "profile.png",
          { type: blob.type },
        ),
      );
      onApply(transfer.files);
      dialog.current?.close();
    } catch {
      report("Could not apply this crop. Please try again.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="cropTrigger"
        disabled={busy}
        onClick={open}
      >
        <Crop size={16} /> Crop picture
      </button>
      <dialog
        ref={dialog}
        className="pictureCrop"
        aria-label="Crop profile picture"
        onClose={() => {
          setPhoto(undefined);
          drag.current = null;
        }}
        onCancel={(e) => {
          e.stopPropagation();
          if (saving) e.preventDefault();
        }}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            e.target instanceof HTMLButtonElement === false
          )
            e.preventDefault();
        }}
      >
        <h3>Crop profile picture</h3>
        <p>Drag or use the arrow keys to position your photo.</p>
        <div className="cropFrame">
          <canvas
            width={Math.min(800, width, height)}
            height={Math.min(800, width, height)}
            ref={canvas}
            tabIndex={0}
            aria-label="Position picture with arrow keys"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
            }}
            onLostPointerCapture={(e) => {
              if (drag.current?.id === e.pointerId) drag.current = null;
            }}
            onPointerMove={(e) => {
              const last = drag.current;
              if (!last || last.id !== e.pointerId || saving) return;
              const size = e.currentTarget.getBoundingClientRect().width;
              adjust((e.clientX - last.x) / size, (e.clientY - last.y) / size);
              last.x = e.clientX;
              last.y = e.clientY;
            }}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 0.1 : 0.02;
              if (
                !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                  e.key,
                )
              )
                return;
              e.preventDefault();
              adjust(
                e.key === "ArrowLeft"
                  ? -step
                  : e.key === "ArrowRight"
                    ? step
                    : 0,
                e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0,
              );
            }}
          />
        </div>
        <label>
          Zoom · {view.zoom.toFixed(2)}×
          <input
            type="range"
            min="1"
            max="4"
            step=".01"
            value={view.zoom}
            disabled={!photo || saving}
            onChange={(e) => adjust(0, 0, Number(e.target.value))}
          />
        </label>
        {error && <div role="alert">{error}</div>}
        <div className="cropActions">
          <button
            type="button"
            disabled={saving}
            onClick={() => setView(centre)}
          >
            Reset
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={saving || !photo}
            onClick={apply}
          >
            Apply crop
          </button>
        </div>
      </dialog>
    </>
  );
}
