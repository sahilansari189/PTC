"use client";
import { useEffect, useRef } from "react";
const colors = ["#c6ff00", "#ad87ff", "#42caff"];
export default function River() {
  const art = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = art.current!.getContext("2d")!;
    ctx.scale(2, 2);
    let seed = 88;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    colors.forEach((c, i) => {
      for (let j = 0; j < 62; j++) {
        const t = j / 61 - 0.5,
          s = Math.sin(j * 0.14);
        const p = new Path2D(
          [
            "M " +
              (655 + t * 170) +
              " -30 C " +
              (381 + t * 270) +
              " 77 " +
              (577 + t * 140) +
              " " +
              (209 + s * 60) +
              " 335 292",
            "M " +
              (68 + t * 140) +
              " 18 C " +
              (277 + t * 167) +
              " 88 " +
              (106 + t * 190) +
              " " +
              (224 + s * 70) +
              " 335 292",
            "M 755 " +
              (455 + t * 210) +
              " C 554 " +
              (454 + t * 200) +
              " " +
              (610 + t * 90) +
              " " +
              (208 + t * 145) +
              " 335 292",
          ][i] +
            " C " +
            (187 + t * 170) +
            " " +
            (349 + t * 92) +
            " " +
            (310 + t * 240) +
            " " +
            (490 + s * 101) +
            " " +
            (-10 + t * 210) +
            " 640",
        );
        ctx.strokeStyle = c;
        ctx.globalAlpha = 0.16 + rand() * 0.65;
        ctx.lineWidth = 0.38 + rand() * 0.7;
        ctx.setLineDash(j % 4 ? [1, rand() * 5] : []);
        ctx.stroke(p);
        ctx.setLineDash([2, rand() * 95 + 15]);
        ctx.lineWidth = 2;
        ctx.stroke(p);
      }
    });
    ctx.setLineDash([]);
    const pts = Array.from({ length: 480 }, () => [rand() * 700, rand() * 600]);
    pts.forEach(([x, y], i) => {
      ctx.fillStyle = ctx.strokeStyle = colors[i % 3];
      ctx.lineWidth = 0.6;
      ctx.globalAlpha = 0.32;
      if (i % 4 === 0)
        for (const [a, b] of pts)
          if (Math.hypot(a - x, b - y) < 62) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(a, b);
            ctx.stroke();
          }
      ctx.globalAlpha = rand();
      const r = i % 9 ? 2 : 5;
      ctx.fillRect(x, y, r, r);
    });
    ctx.globalAlpha = 1;
    ctx.shadowColor = "#c6ff00";
    ctx.shadowBlur = 32;
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.arc(335, 292, 7, 0, 7);
    ctx.fill();
  }, []);
  return (
    <div
      className="art"
      onPointerMove={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        if (art.current)
          art.current.style.translate =
            ((e.clientX - b.left) / b.width - 0.5) * 24 +
            "px " +
            ((e.clientY - b.top) / b.height - 0.5) * 20 +
            "px";
      }}
    >
      <canvas
        ref={art}
        width="1400"
        height="1200"
        aria-label="Three digital rivers meeting at the Sangam"
      />
      {[
        "{ AI }",
        "< Web3 />",
        "$ Open Source",
        "[ Design ]",
        "# Startups",
        "> DevOps_",
      ].map((v, i) => (
        <span
          key={v}
          style={{
            left: [24, 68, 60, 13, 71, 34][i] + "%",
            top: [17, 12, 40, 56, 74, 84][i] + "%",
            color: colors[[1, 0, 0, 1, 2, 0][i]],
          }}
        >
          {v}
        </span>
      ))}
    </div>
  );
}
