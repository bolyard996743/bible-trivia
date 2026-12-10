// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BadgeEarnedDialog } from "@/components/BadgeEarnedDialog";
import { ShareResultButton } from "@/components/ShareResultButton";
import { PRODUCTION_ORIGIN } from "@/lib/site-url";
import {
  badgeShareText,
  dailyVerseShareText,
  readShareAdapters,
  shareResultText,
  SHARE_SITE_URL,
} from "@/lib/share/result-share";

const SPOILERS = [
  "Alpha Unique Choice",
  "Beta Other Choice",
  "Adult prompt",
  "Jesus wept",
  "player@example.com",
  "display name",
  "foundation",
  "intermediate",
  "advanced",
  "expert",
  "under 13",
];

let root: Root | null = null;

function mount(node: ReactNode) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return container;
}

function closedShare(): Error {
  const error = new Error("closed");
  error.name = "AbortError";
  return error;
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("spoiler-free share text", () => {
  it("shares a finished daily challenge and an optional streak, with the site link", () => {
    expect(SHARE_SITE_URL).toBe("https://noble-bereans.vercel.app");
    expect(SHARE_SITE_URL).toBe(PRODUCTION_ORIGIN);
    const quiet = dailyVerseShareText(0);
    const active = dailyVerseShareText(4);
    expect(quiet).toBe("I completed today's Daily Verse Challenge. https://noble-bereans.vercel.app");
    expect(active).toBe(
      "I completed today's Daily Verse Challenge. 4 days in a row. https://noble-bereans.vercel.app",
    );
    expect(dailyVerseShareText(1)).toContain("1 day in a row.");
    for (const line of [quiet, active, dailyVerseShareText(Number.NaN)]) {
      for (const secret of SPOILERS) expect(line).not.toContain(secret);
      expect(line).not.toMatch(/@/);
      expect(line).not.toMatch(/\b(child|teen|adult|older)\b/i);
    }
  });

  it("shares a badge name and the site link, and nothing personal", () => {
    expect(badgeShareText("Creation")).toBe("I earned the Creation badge! https://noble-bereans.vercel.app");
    expect(badgeShareText("the Ark")).toBe("I earned the Ark badge! https://noble-bereans.vercel.app");
    expect(badgeShareText("  \n ")).toBe("I earned a badge! https://noble-bereans.vercel.app");
    const line = badgeShareText("Creation\nAlpha Unique Choice");
    expect(line).not.toContain("\n");
    expect(line.startsWith("I earned the Creation")).toBe(true);
    expect(line).toContain(SHARE_SITE_URL);
    for (const secret of SPOILERS) {
      if (secret === "Alpha Unique Choice") continue;
      expect(badgeShareText("Creation")).not.toContain(secret);
    }
  });

  it("keeps the share copy warm", () => {
    const copy = `${dailyVerseShareText(2)} ${badgeShareText("Noah")}`;
    expect(copy).not.toMatch(/shame|guilt|broke|broken|failed|you missed|hurry|lazy|oops|too bad/i);
  });
});

describe("share behavior", () => {
  const line = dailyVerseShareText(3);

  it("uses the system sheet on a phone and stays quiet when it is closed", async () => {
    const writeText = vi.fn();
    const share = vi.fn().mockResolvedValue(undefined);
    await expect(shareResultText(line, { share, writeText })).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: "Noble Bereans", text: line });
    expect(writeText).not.toHaveBeenCalled();

    writeText.mockClear();
    await expect(shareResultText(line, { share: async () => { throw closedShare(); }, writeText })).resolves.toBe("cancelled");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("copies when there is no share sheet", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    await expect(shareResultText(line, { writeText })).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith(line);
  });

  it("tries another copy when the clipboard is blocked, then leaves the line", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("NotAllowedError"));
    const copyWithCommand = vi.fn().mockReturnValue(true);
    await expect(shareResultText(line, { writeText, copyWithCommand })).resolves.toBe("copied");
    expect(copyWithCommand).toHaveBeenCalledWith(line);

    await expect(
      shareResultText(line, { writeText, copyWithCommand: () => false }),
    ).resolves.toBe("unavailable");
  });

  it("copies on a desktop browser even when a share function exists", () => {
    const share = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      share,
      clipboard: { writeText },
    });
    const adapters = readShareAdapters();
    expect(adapters.share).toBeUndefined();
    expect(adapters.writeText).toBeTypeOf("function");
  });

  it("offers the system sheet on a phone", () => {
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      share: vi.fn(),
      clipboard: { writeText: vi.fn() },
    });
    expect(readShareAdapters().share).toBeTypeOf("function");
  });
});

describe("share button", () => {
  it("shows Copied! after a clipboard copy", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (Macintosh)",
      clipboard: { writeText },
    });
    const text = dailyVerseShareText(2);
    const container = mount(createElement(ShareResultButton, { text, testId: "share-daily" }));
    const button = container.querySelector<HTMLButtonElement>("[data-testid='share-daily']");
    expect(button?.textContent).toBe("Share");
    await act(async () => {
      button?.click();
    });
    expect(writeText).toHaveBeenCalledWith(text);
    expect(button?.textContent).toBe("Copied!");
    expect(button?.getAttribute("data-state")).toBe("copied");
    expect(container.textContent).not.toMatch(/error|failed|unable/i);
    for (const secret of SPOILERS) expect(container.textContent).not.toContain(secret);
  });

  it("stays quiet when the share sheet is closed", async () => {
    const writeText = vi.fn();
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      share: vi.fn().mockRejectedValue(closedShare()),
      clipboard: { writeText },
    });
    const container = mount(createElement(ShareResultButton, { text: badgeShareText("Creation"), testId: "share-badge" }));
    const button = container.querySelector<HTMLButtonElement>("[data-testid='share-badge']");
    await act(async () => {
      button?.click();
    });
    expect(writeText).not.toHaveBeenCalled();
    expect(button?.textContent).toBe("Share");
    expect(container.querySelector("[data-testid='share-manual']")).toBeNull();
    expect(container.textContent).not.toMatch(/error|failed|cancelled/i);
  });

  it("leaves the line when copying is blocked", async () => {
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (Macintosh)",
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("blocked")) },
    });
    document.execCommand = () => false;
    const text = dailyVerseShareText(0);
    const container = mount(createElement(ShareResultButton, { text }));
    await act(async () => {
      container.querySelector<HTMLButtonElement>("button")?.click();
    });
    const manual = container.querySelector("[data-testid='share-manual']");
    expect(manual?.textContent).toContain("You can copy this.");
    expect(manual?.textContent).toContain(text);
    expect(manual?.textContent).not.toMatch(/error|failed/i);
  });

  it("puts a share button on the badge celebration without the answer", () => {
    const html = renderToStaticMarkup(
      createElement(BadgeEarnedDialog, {
        name: "Creation",
        topic: "creation",
        slug: "seed-creation",
        mascot: "judah",
        onContinue: () => undefined,
      }),
    );
    expect(html).toContain('data-testid="share-badge"');
    expect(html).toContain("Share");
    expect(html).toContain("Well done! You earned the Creation badge.");
    expect(html).not.toContain("Alpha Unique Choice");
    expect(html).not.toContain("@");
    expect(html.toLowerCase()).not.toMatch(/\b(foundation|intermediate|advanced|expert|child|teen)\b/);
  });
});
