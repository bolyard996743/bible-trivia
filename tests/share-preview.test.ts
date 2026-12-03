import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { PRODUCTION_ORIGIN } from "@/lib/site-url";

const root = process.cwd();
const imagePath = path.join(root, "public/og/noble-bereans.png");
const shareImageUrl = `${PRODUCTION_ORIGIN}/og/noble-bereans.png`;
/** SHA-256 of the approved logo-only picture. */
const approvedSha256 = "50d012921dcc25b0ffa0a862acaf1a70bcab4c0d7d1c6a29726990322e497d96";

describe("link preview", () => {
  it("keeps the approved 1200x630 picture byte for byte", () => {
    const bytes = fs.readFileSync(imagePath);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(approvedSha256);
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
  });

  it("points Open Graph and Twitter cards at that picture", () => {
    const layout = fs.readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");
    expect(layout).toContain('title: "Noble Bereans"');
    expect(layout).toContain(
      'description: "Noble Bereans teaches from Scripture and waits until you know the answer."',
    );
    expect(layout).toContain("url: `${PRODUCTION_ORIGIN}/og/noble-bereans.png`");
    expect(shareImageUrl).toBe("https://noble-bereans.vercel.app/og/noble-bereans.png");
    expect(layout).toContain("width: 1200");
    expect(layout).toContain("height: 630");
    expect(layout).toContain('alt: "Noble Bereans"');
    expect(layout).toContain('card: "summary_large_image"');
    expect(layout).toContain('url: "/favicon.ico"');
    expect(layout).toContain('url: "/apple-touch-icon.png"');
  });
});
