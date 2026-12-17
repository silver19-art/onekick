import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "One Kick. One field goal a day.";

export default async function Image() {
  const font = await readFile(join(process.cwd(), "assets/graduate-latin-400-normal.woff"));
  const bar = (s: object) => <div style={{ position: "absolute", background: "#ffce2b", borderRadius: 9, ...s }} />;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Graduate", color: "#f6f8ff", background: "linear-gradient(#10184f 0%, #4b3a86 48%, #f08a5d 71%, #2c8a4b 71.2%, #1c6a37 100%)" }}>
        {bar({ left: 400, top: 40, width: 18, height: 300 })}
        {bar({ left: 782, top: 40, width: 18, height: 300 })}
        {bar({ left: 400, top: 324, width: 400, height: 18 })}
        {bar({ left: 588, top: 340, width: 24, height: 110 })}
        <div style={{ position: "absolute", left: 560, top: 120, width: 80, height: 124, borderRadius: "50%", background: "#9a4d25", transform: "rotate(24deg)", display: "flex" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 452, display: "flex", justifyContent: "center", fontSize: 104 }}>One Kick</div>
        <div style={{ position: "absolute", left: 0, right: 0, top: 568, display: "flex", justifyContent: "center", fontSize: 32 }}>Make it, and tomorrow is a yard longer.</div>
      </div>
    ),
    { ...size, fonts: [{ name: "Graduate", data: font }] },
  );
}
