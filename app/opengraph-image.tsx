import { ImageResponse } from "next/og";
export default function Image() {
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
        fontSize: 100,
        fontWeight: 900,
      }}
    >
      <span style={{ fontSize: 38, marginBottom: 50 }}>
        PTC / Prayagraj Tech Community
      </span>
      WHERE PRAYAGRAJ<span style={{ color: "#c6ff00" }}>BUILDS._</span>
    </div>,
  );
}
