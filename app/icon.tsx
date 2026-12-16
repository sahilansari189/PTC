/* eslint-disable @next/next/no-img-element -- ImageResponse renders embedded PNGs outside the browser. */
import { ImageResponse } from "next/og";
import { logoSource } from "./logo-source";

export const size = { width: 96, height: 96 };
export const contentType = "image/png";

export default async function Icon() {
  return new ImageResponse(
    <div style={{ display: "flex", width: 96, height: 96, overflow: "hidden", background: "black" }}>
      <img alt="" src={await logoSource()} width={230} height={230}
        style={{ position: "absolute", left: -66, top: -45 }} />
    </div>, size
  );
}

