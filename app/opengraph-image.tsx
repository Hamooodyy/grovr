/**
 * The preview card shown when grovr.app is shared (LinkedIn, iMessage, Slack, X).
 * Next.js renders this to a 1200x630 PNG and adds the og:image / twitter:image tags.
 */

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Grovr: cook from what you already have. Pick up only what's missing.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// From DESIGN.md
const PAGE = "#f5ead8";
const INK = "#201e1d";
const MUTED = "#645c50";

const TITLE = "Grovr";
const TAGLINE = "Cook from what you already have. Pick up only what's missing.";

/** Instrument Sans (the site's font) at one weight, only the letters used. Null if it can't be fetched. */
async function loadFont(weight: number, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (
      await fetch(
        `https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@${weight}&text=${encodeURIComponent(text)}`
      )
    ).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

export default async function Image() {
  const logo = await readFile(join(process.cwd(), "public/logo.svg"));
  const logoSrc = `data:image/svg+xml;base64,${logo.toString("base64")}`;

  const [bold, regular] = await Promise.all([loadFont(600, TITLE), loadFont(400, TAGLINE)]);
  const fonts = [
    ...(bold ? [{ name: "Instrument Sans", data: bold, weight: 600 as const, style: "normal" as const }] : []),
    ...(regular ? [{ name: "Instrument Sans", data: regular, weight: 400 as const, style: "normal" as const }] : []),
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 64,
          padding: "0 96px",
          background: PAGE,
          fontFamily: fonts.length ? "Instrument Sans" : undefined,
        }}
      >
        <img src={logoSrc} width={260} height={260} alt="" />
        <div style={{ display: "flex", flexDirection: "column", gap: 20, flex: 1 }}>
          <div style={{ fontSize: 112, fontWeight: 600, color: INK, letterSpacing: -2, lineHeight: 1 }}>
            {TITLE}
          </div>
          {/* One sentence per line */}
          <div style={{ display: "flex", flexDirection: "column", fontSize: 40, fontWeight: 400, color: MUTED, lineHeight: 1.3 }}>
            {TAGLINE.split(". ").map((s, i, all) => (
              <div key={i}>{i < all.length - 1 ? `${s}.` : s}</div>
            ))}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts }
  );
}
