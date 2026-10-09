import { ImageResponse } from "next/og";
import { shareImage } from "../lib/metadata";

export const alt = shareImage.alt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function ShareImage() {
  return new ImageResponse(
    <div style={{
      width: "100%", height: "100%", display: "flex", flexDirection: "column",
      padding: "64px 80px", background: "linear-gradient(145deg, #c2d8d3, #e4efec 55%, #c2d8d3)",
      color: "#203b37",
    }}>
      <div style={{ display: "flex", fontSize: 112, fontWeight: 700, letterSpacing: "-8px", lineHeight: 1 }}>
        nuska<span style={{ color: "#196457" }}>.</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: 42, fontSize: 58, lineHeight: 1.2, fontWeight: 700 }}>
        <span>Write Markdown.</span>
        <span>Share the link.</span>
      </div>
      <div style={{ display: "flex", marginTop: "auto", paddingTop: 24, borderTop: "2px solid #bdcec7", fontSize: 26, color: "#425e56", justifyContent: "space-between" }}>
        <span>Code, tables, math, and diagrams</span>
        <span>No account needed.</span>
      </div>
    </div>,
    size,
  );
}
