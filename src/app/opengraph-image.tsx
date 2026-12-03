import { ImageResponse } from "next/og";

export const alt = "Sanjeewa Liyanage — Full-Stack Developer";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        alignItems: "center",
        background:
          "radial-gradient(circle at 20% 20%, #063b46 0%, #020208 42%, #080016 100%)",
        color: "white",
        display: "flex",
        height: "100%",
        padding: "76px",
        width: "100%",
      }}
    >
      <div
        style={{
          border: "2px solid rgba(0, 243, 255, 0.35)",
          borderRadius: "28px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          height: "100%",
          padding: "64px",
          width: "100%",
        }}
      >
        <div
          style={{
            color: "#00f3ff",
            display: "flex",
            fontSize: 24,
            letterSpacing: 8,
            marginBottom: 30,
          }}
        >
          PORTFOLIO // SRI LANKA
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 74,
            fontWeight: 800,
            letterSpacing: -3,
            lineHeight: 1,
          }}
        >
          Sanjeewa Liyanage
        </div>
        <div
          style={{
            color: "#5fffb1",
            display: "flex",
            fontSize: 36,
            marginTop: 28,
          }}
        >
          Full-Stack Developer
        </div>
        <div
          style={{
            color: "#aab4c4",
            display: "flex",
            fontSize: 24,
            marginTop: 42,
          }}
        >
          Next.js · NestJS · Laravel · Java
        </div>
      </div>
    </div>,
    size,
  );
}
