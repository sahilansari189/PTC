/* eslint-disable @next/next/no-img-element -- ImageResponse renders embedded PNGs outside the browser. */
import { logoSource } from "./logo-source";
import { ImageResponse } from "next/og";
export default async function Image() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        background: "#09090b",
        color: "white",
        width: "100%",
        height: "100%",
        padding: 70,
        fontSize: 92,
        fontWeight: 900,
      }}
    >
      <span style={{ display: "flex", alignItems: "center", fontSize: 38, marginBottom: 34 }}>
        <img alt="" src={await logoSource()} width={150} height={150} style={{marginRight: 24, borderRadius: 20}} />
        Prayagraj Tech Community
      </span>
      WHERE PRAYAGRAJ<span style={{ color: "#c6ff00" }}>BUILDS._</span>
    </div>,
  );
}

