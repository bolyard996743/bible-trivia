// @vitest-environment happy-dom
import fs from "fs";
import path from "path";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { noopScriptureCache } from "@/lib/bible/scripture-cache";
import { MISSING_KEY_MESSAGE, NKJV_COPYRIGHT } from "@/lib/bible/notice";
import type { ChristmasVerseView } from "@/lib/christmas";
import { pickMascotLine } from "@/lib/game/mascot";
import { CHRISTMAS_GREETING_FALLBACK, CHRISTMAS_GREETINGS, seasonFor } from "@/lib/season";
import { WELCOME_BACK } from "@/lib/play/daily-streak";
import { createState, type StoredState } from "@/lib/storage";
import { MASCOT_IDS, MASCOTS, type MascotId, type MascotLine } from "@/lib/game/types";

const profile = vi.hoisted(() => ({
  state: null as StoredState | null,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: () => undefined, push: () => undefined }),
  usePathname: () => "/home",
}));

vi.mock("@/lib/use-profile", () => ({
  useProfile: () => ({ state: profile.state, ready: true, save: () => undefined }),
}));

import { ChristmasCross, ChristmasGarland, ChristmasSnow } from "@/components/ChristmasDecor";
import { HomeClient } from "@/components/HomeClient";
import { KnowledgePathPanel } from "@/components/KnowledgePathPanel";
import { loadChristmasVerse } from "@/lib/christmas-verse";
import { useSeasonNow } from "@/lib/use-season";

const DECEMBER = "2026-12-15T18:00:00.000Z";
const BANNED =
  /\b(shame|stupid|behind|difficulty|easy|hard|age|child|teen|adult|older|seed|sprout|rooted|growing|established|fruitful)\b/i;

const fetchedVerse: ChristmasVerseView = {
  reference: "Luke 2:10-11",
  verses: [
    { verse: 10, text: "Fetched line ten." },
    { verse: 11, text: "Fetched line eleven." },
  ],
  message: null,
  copyright: NKJV_COPYRIGHT,
  fumsToken: "fums-christmas-test",
};

function placed(mascot: MascotId): StoredState {
  const state = createState("adult", mascot);
  state.placementComplete = true;
  state.placement = { cycle: 1, tier: "foundation", earned: 1, possible: 1, stage: "Seed" };
  return state;
}

function visible(html: string) {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  return holder.textContent ?? "";
}

function home(iso: string, extras: { verse?: ChristmasVerseView | null; reducedMotion?: boolean; accountDeleted?: boolean } = {}) {
  return renderToStaticMarkup(
    createElement(HomeClient, {
      questions: [],
      nowIso: iso,
      verse: extras.verse === undefined ? fetchedVerse : extras.verse,
      reducedMotion: extras.reducedMotion ?? true,
      accountDeleted: extras.accountDeleted,
    }),
  );
}

function Clock() {
  const now = useSeasonNow();
  return createElement(
    "div",
    null,
    createElement("p", { "data-testid": "season-clock" }, seasonFor(now)),
    createElement(ChristmasGarland, { now }),
    createElement(ChristmasCross, { now }),
  );
}

let root: Root | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  profile.state = null;
});

describe("Christmas greetings", () => {
  it("has one wholesome line for each guide and a neutral fallback", () => {
    expect(Object.keys(CHRISTMAS_GREETINGS).sort()).toEqual([...MASCOT_IDS].sort());
    const lines = Object.values(CHRISTMAS_GREETINGS);
    expect(new Set(lines).size).toBe(MASCOT_IDS.length);
    expect(lines).not.toContain(CHRISTMAS_GREETING_FALLBACK);
    for (const line of [...lines, CHRISTMAS_GREETING_FALLBACK]) {
      expect(line.length).toBeGreaterThan(20);
      expect(line).not.toMatch(BANNED);
    }
    expect(seasonFor(new Date(DECEMBER))).toBe("christmas");
  });
});

describe("Christmas home", () => {
  it("shows light snow on home in December and each guide's greeting on the play path", () => {
    for (const id of MASCOT_IDS) {
      profile.state = placed(id);
      const html = home(DECEMBER);
      expect(visible(html)).not.toContain(CHRISTMAS_GREETINGS[id]);
      expect(html).not.toContain("christmas-greeting");
      expect(visible(html)).not.toContain("Fetched line ten.");
      expect(html).not.toContain("Your Knowledge Path");
      expect(html).toContain('data-testid="christmas-snow"');
      expect(html).toContain('data-testid="badge-shelf"');
      expect(html).toContain("pointer-events-none");
      expect(html.match(/data-testid="christmas-flake"/g)).toHaveLength(6);

      const path = renderToStaticMarkup(
        createElement(KnowledgePathPanel, {
          questions: [],
          lines: [] as MascotLine[],
          nowIso: DECEMBER,
          reducedMotion: true,
        }),
      );
      expect(visible(path)).toContain(CHRISTMAS_GREETINGS[id]);
      expect(visible(path)).toContain(MASCOTS[id].name);
      expect(path).toContain('data-celebration="still"');
      expect(path).not.toMatch(/mascot-(roar|flutter|splash|hop|soar|bounce)/);
    }
  });

  it("keeps snow still when reduced motion is requested", () => {
    profile.state = placed("judah");
    const still = home(DECEMBER, { reducedMotion: true });
    expect(still).toContain('data-motion="still"');
    expect(still.match(/christmas-flake-still/g)).toHaveLength(6);
    const drifting = home(DECEMBER, { reducedMotion: false });
    expect(drifting).toContain('data-motion="drift"');
    expect(drifting).not.toContain("christmas-flake-still");

    const css = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
    const reduced = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain(".christmas-flake");
    expect(reduced).toContain("animation: none");
    expect(css).toContain(".christmas-flake-still");
    const decor = fs.readFileSync(path.join(process.cwd(), "src/components/ChristmasDecor.tsx"), "utf8");
    expect(decor).not.toContain("canvas");
    expect(decor).not.toContain("audio");
  });

  it("hides the greeting, snow, and verse on Nov 30, Jan 1, and a June day", () => {
    profile.state = placed("agnes");
    for (const iso of ["2026-11-30T18:00:00.000Z", "2027-01-01T18:00:00.000Z", "2026-06-15T17:00:00.000Z"]) {
      const html = home(iso);
      expect(html).not.toContain("christmas-greeting");
      expect(html).not.toContain("christmas-snow");
      expect(html).not.toContain("christmas-verse");
      expect(visible(html)).not.toContain("Fetched line ten.");
      expect(visible(html)).not.toContain(CHRISTMAS_GREETINGS.agnes);
      expect(html).toContain('data-season="none"');
    }
  });

  it("uses the neutral line when no guide has been chosen", () => {
    profile.state = null;
    const html = home(DECEMBER, { accountDeleted: true, verse: null });
    expect(visible(html)).toContain(CHRISTMAS_GREETING_FALLBACK);
    expect(visible(html)).not.toContain(CHRISTMAS_GREETINGS.judah);
    expect(html).toContain('data-testid="account-deleted"');
    const june = home("2026-06-15T17:00:00.000Z", { accountDeleted: true, verse: fetchedVerse });
    expect(visible(june)).not.toContain(CHRISTMAS_GREETING_FALLBACK);
    expect(visible(june)).not.toContain("Fetched line ten.");
  });

  it("draws the wooden cross and pine garland only in December and lets clicks through", () => {
    const onGarland = renderToStaticMarkup(createElement(ChristmasGarland, { now: new Date(DECEMBER) }));
    const onCross = renderToStaticMarkup(createElement(ChristmasCross, { now: new Date(DECEMBER) }));
    for (const on of [onGarland, onCross]) {
      expect(on).toContain("pointer-events-none");
      expect(on).toContain('aria-hidden="true"');
      expect(on).toContain('focusable="false"');
    }
    expect(onGarland).toContain('data-testid="christmas-garland"');
    expect(onGarland).toContain('id="christmas-pine-swag"');
    expect(onGarland).toContain('width="72"');
    expect(onGarland.match(/<circle /g)?.length ?? 0).toBeGreaterThanOrEqual(8);
    expect(onCross).toContain('data-testid="christmas-cross"');
    expect(onCross).toContain("christmas-wood-upright");
    expect(onCross).toContain("christmas-wood-bar");
    expect(onCross.match(/<circle /g)?.length ?? 0).toBeGreaterThanOrEqual(8);
    expect(onCross).toContain("<line ");

    for (const iso of ["2026-11-30T18:00:00.000Z", "2027-01-02T18:00:00.000Z"]) {
      expect(renderToStaticMarkup(createElement(ChristmasGarland, { now: new Date(iso) }))).toBe("");
      expect(renderToStaticMarkup(createElement(ChristmasCross, { now: new Date(iso) }))).toBe("");
    }
    const snow = renderToStaticMarkup(createElement(ChristmasSnow, { now: new Date("2027-01-01T18:00:00.000Z") }));
    expect(snow).toBe("");
  });
});

describe("Christmas verse loading", () => {
  it("fetches Luke 2 through API.Bible in December and skips the fetch outside it", async () => {
    const calls: string[] = [];
    const fetchImpl = async (input: string, init?: RequestInit) => {
      calls.push(String(input));
      expect((init?.headers as Record<string, string>)["api-key"]).toBe("test-key");
      const body = {
        data: {
          content: [
            {
              name: "para",
              type: "tag",
              items: [
                { name: "verse", type: "tag", attrs: { number: "10" }, items: [{ type: "text", text: "10" }] },
                { type: "text", text: "Fetched line ten. ", attrs: { verseId: "LUK.2.10" } },
                { name: "verse", type: "tag", attrs: { number: "11" }, items: [{ type: "text", text: "11" }] },
                { type: "text", text: "Fetched line eleven.", attrs: { verseId: "LUK.2.11" } },
              ],
            },
          ],
          copyright:
            "Scripture taken from the New King James Version. Copyright © 1982 by Thomas Nelson. Used by permission. All rights reserved.",
        },
        meta: { fumsToken: "fums-christmas-test" },
      };
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    const deps = { fetch: fetchImpl, key: "test-key", cache: noopScriptureCache };

    expect(await loadChristmasVerse(new Date("2026-11-30T18:00:00.000Z"), deps)).toBeNull();
    expect(await loadChristmasVerse(new Date("2027-01-01T18:00:00.000Z"), deps)).toBeNull();
    expect(calls).toHaveLength(0);

    for (const iso of ["2026-12-01T06:00:00.000Z", "2026-12-15T18:00:00.000Z", "2026-12-31T18:00:00.000Z"]) {
      const loaded = await loadChristmasVerse(new Date(iso), deps);
      expect(loaded?.reference).toBe("Luke 2:10-11");
      expect(loaded?.verses.map((verse) => verse.text)).toEqual(["Fetched line ten.", "Fetched line eleven."]);
      expect(loaded?.fumsToken).toBe("fums-christmas-test");
      expect(loaded?.copyright).toContain("Thomas Nelson");
      expect(loaded?.message).toBeNull();
    }
    expect(calls).toHaveLength(3);
    expect(calls.every((url) => url.includes("/chapters/LUK.2") && url.includes("fums-version=3"))).toBe(true);

    const missing = await loadChristmasVerse(new Date(DECEMBER), {
      key: null,
      cache: noopScriptureCache,
      fetch: async () => {
        throw new Error("should not fetch");
      },
    });
    expect(missing?.verses).toEqual([]);
    expect(missing?.message).toBe(MISSING_KEY_MESSAGE);
    expect(missing?.fumsToken).toBeNull();

    const loader = fs.readFileSync(path.join(process.cwd(), "src/lib/christmas-verse.ts"), "utf8");
    const view = fs.readFileSync(path.join(process.cwd(), "src/components/ChristmasVerse.tsx"), "utf8");
    const page = fs.readFileSync(path.join(process.cwd(), "src/app/home/page.tsx"), "utf8");
    expect(loader).toContain("loadPassage");
    expect(loader).not.toMatch(/text:\s*["'`]/);
    expect(view).toContain("FumsTrack");
    expect(view).toContain("ScriptureNotice");
    expect(page).toContain("loadChristmasVerse");
    const shell = fs.readFileSync(path.join(process.cwd(), "src/components/Shell.tsx"), "utf8");
    expect(shell).toContain("<ChristmasGarland");
    expect(shell).toContain("<ChristmasCross");
    expect(shell.indexOf("<ChristmasCross")).toBeGreaterThan(shell.indexOf("<SiteLogo"));
    expect(shell.indexOf("<ChristmasCross")).toBeLessThan(shell.indexOf("<AppMenu"));
    expect(fs.readFileSync(path.join(process.cwd(), "src/components/PathClient.tsx"), "utf8")).toContain("useSeasonNow");
  });
});

describe("injected seasonal clock", () => {
  it("reads ?asOf= as a Chicago day for the header and the stage map", async () => {
    for (const [day, season] of [
      ["2026-12-01", "christmas"],
      ["2026-12-15", "christmas"],
      ["2026-12-31", "christmas"],
      ["2026-11-30", "none"],
      ["2027-01-01", "none"],
    ] as const) {
      window.history.replaceState(null, "", `/path?asOf=${day}`);
      const container = document.createElement("div");
      document.body.appendChild(container);
      root = createRoot(container);
      await act(async () => {
        root?.render(createElement(Clock));
      });
      expect(container.querySelector("[data-testid=season-clock]")?.textContent).toBe(season);
      const garland = container.querySelector("[data-testid=christmas-garland]");
      const cross = container.querySelector("[data-testid=christmas-cross]");
      if (season === "christmas") {
        expect(garland?.getAttribute("aria-hidden")).toBe("true");
        expect(cross?.getAttribute("aria-hidden")).toBe("true");
        expect(cross?.getAttribute("focusable")).toBe("false");
      } else {
        expect(garland).toBeNull();
        expect(cross).toBeNull();
      }
      act(() => root?.unmount());
      root = null;
    }
  });

  it("shows the header decorations for asOf=2026-12-15 and hides them for asOf=2027-01-02", async () => {
    for (const [day, present] of [
      ["2026-12-15", true],
      ["2027-01-02", false],
    ] as const) {
      window.history.replaceState(null, "", `/home?asOf=${day}`);
      const container = document.createElement("div");
      document.body.appendChild(container);
      root = createRoot(container);
      await act(async () => {
        root?.render(createElement(Clock));
      });
      expect(Boolean(container.querySelector("[data-testid=christmas-garland]"))).toBe(present);
      expect(Boolean(container.querySelector("[data-testid=christmas-cross]"))).toBe(present);
      act(() => root?.unmount());
      root = null;
    }
  });
});

/** Rest-of-year line. It replaces daily-return-027 and keeps that id. */
const WELCOME_BACK_LINES: Record<MascotId, string> = {
  agnes: "Welcome back, friend! I'm so glad to see you again. Let's open God's Word together.",
  hunter: "Welcome back, friend. I'm glad you came back. Let's open the Word and pick up right where you left off.",
  judah: "Welcome back, friend! This lion is glad to see you, so let's dig into God's Word together.",
  shalom: "Welcome back, friend. It's good to see you again, so take a slow breath and let's spend some quiet time in God's Word.",
  zion: "Welcome back! It's good to see you again. Let's open God's Word together and find new strength today.",
};

const DECEMBER_LINES: Record<MascotId, string> = {
  agnes: "Merry Christmas, and welcome back! I'm so glad you're here as we remember the Savior who was born for us.",
  hunter: "Merry Christmas, and welcome back! Jesus, the true Light, has come into the world, so let's keep learning about Him together.",
  judah: "Merry Christmas, and welcome back, friend! The King was born in Bethlehem, in the land of Judah, so let's open His Word together again.",
  shalom:
    "Merry Christmas, and welcome back, friend. The angels sang of peace on earth when Jesus was born, so let's rest in His Word together again.",
  zion: "Merry Christmas, and welcome back! Jesus came to bring us hope, so let's rise together and learn more from God's Word.",
};

/** Chicago midnight boundaries. December is Dec 1 00:00 through Dec 31 23:59. */
const BEFORE_DEC_1 = "2026-12-01T05:59:00.000Z";
const DEC_1 = "2026-12-01T06:00:00.000Z";
const END_OF_DEC_31 = "2027-01-01T05:59:00.000Z";
const JAN_1 = "2027-01-01T06:00:00.000Z";
const JUNE = "2026-06-15T17:00:00.000Z";

const UNCHANGED_DAILY_RETURN_028: Record<MascotId, string> = {
  agnes: "Welcome back, friend. We can begin softly.",
  hunter: "You surfaced today. That counts.",
  judah: "Welcome back. We can pick up right where the story left off.",
  shalom: "You returned. That is enough for today to be a good day of learning.",
  zion: "Welcome back. The path is right where you left it.",
};

let guideLinesCache: MascotLine[] | null = null;

function guideLines(): MascotLine[] {
  if (guideLinesCache) return guideLinesCache;
  const lines: MascotLine[] = [];
  for (const id of MASCOT_IDS) {
    const batch = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "content/mascots", `${id}-001.json`), "utf8"),
    ) as { lines: Omit<MascotLine, "mascot">[] };
    for (const line of batch.lines) lines.push({ ...line, mascot: id });
  }
  guideLinesCache = lines;
  return lines;
}

function lineById(id: string): MascotLine {
  const line = guideLines().find((item) => item.id === id);
  if (!line) throw new Error(id);
  return line;
}

function visit(mascot: MascotId, returning: boolean, gap = false) {
  const state = placed(mascot);
  state.lastVisitedOn = returning ? "2020-01-01" : null;
  if (gap) {
    state.dailyPlay = { lastPlayedOn: "2020-01-01", streak: 4, best: 4, welcomeOn: null };
  }
  profile.state = state;
}

function pathHtml(iso: string) {
  return renderToStaticMarkup(
    createElement(KnowledgePathPanel, {
      questions: [],
      lines: guideLines(),
      nowIso: iso,
      reducedMotion: true,
    }),
  );
}

function pathDom(iso: string) {
  const holder = document.createElement("div");
  holder.innerHTML = pathHtml(iso);
  return holder;
}

function speechOf(holder: HTMLElement) {
  const speech = holder.querySelector("[data-testid=mascot-speech]");
  if (!(speech instanceof HTMLElement)) throw new Error("missing mascot speech");
  return speech;
}

describe("Knowledge Path mascot line", () => {
  it("stores the December lines on the season greetings and only rewrites daily-return-027", () => {
    expect(CHRISTMAS_GREETINGS).toEqual(DECEMBER_LINES);
    expect(CHRISTMAS_GREETING_FALLBACK).toBe("Merry Christmas. A Savior has been born, and the news is glad.");
    for (const id of MASCOT_IDS) {
      const returned = lineById(`${id}-daily-return-027`);
      expect(returned.text).toBe(WELCOME_BACK_LINES[id]);
      expect(returned.moment).toBe("daily_return");
      expect(returned.audience).toBe("all");
      expect(returned.audio_file).toBeNull();
      expect(returned.question_id).toBeNull();
      expect(lineById(`${id}-daily-return-028`).text).toBe(UNCHANGED_DAILY_RETURN_028[id]);
      const encouragement = lineById(`${id}-encouragement-general-029`);
      expect(pickMascotLine(guideLines(), id, "encouragement_general", "adult", { random: () => 0 })?.id).toBe(
        encouragement.id,
      );
      expect(pickMascotLine(guideLines(), id, "daily_return", "adult", { random: () => 0 })?.id).toBe(returned.id);
    }
  });

  it("shows only the December line in Chicago December, for returning and new players", () => {
    for (const id of MASCOT_IDS) {
      for (const returning of [true, false]) {
        for (const iso of [DECEMBER, DEC_1, END_OF_DEC_31]) {
          visit(id, returning);
          const holder = pathDom(iso);
          const speech = speechOf(holder);
          const greetings = speech.querySelectorAll("[data-testid=christmas-greeting]");
          expect(greetings).toHaveLength(1);
          expect(greetings[0]?.textContent).toBe(DECEMBER_LINES[id]);
          expect(speech.textContent).toBe(`${MASCOTS[id].name}${DECEMBER_LINES[id]}`);
          expect(holder.textContent?.split(DECEMBER_LINES[id])).toHaveLength(2);
          for (const line of guideLines().filter(
            (item) => item.mascot === id && (item.moment === "daily_return" || item.moment === "encouragement_general"),
          )) {
            expect(speech.textContent).not.toContain(line.text);
            expect(holder.textContent).not.toContain(line.text);
          }
          expect(holder.querySelector("[data-testid=welcome-back]")).toBeNull();
        }
      }
    }
  });

  it("shows the welcome-back line to a returning player and encouragement otherwise, with no greeting", () => {
    for (const id of MASCOT_IDS) {
      const encouragement = lineById(`${id}-encouragement-general-029`).text;
      const otherDaily = lineById(`${id}-daily-return-028`).text;
      for (const iso of [JUNE, BEFORE_DEC_1, JAN_1, "2026-11-30T18:00:00.000Z", "2027-01-01T18:00:00.000Z"]) {
        visit(id, true);
        const returning = pathDom(iso);
        const returningSpeech = speechOf(returning);
        expect(returning.querySelector("[data-testid=christmas-greeting]")).toBeNull();
        expect(returning.textContent).not.toContain(DECEMBER_LINES[id]);
        expect(returningSpeech.textContent).toBe(`${MASCOTS[id].name}${WELCOME_BACK_LINES[id]}`);
        expect(returningSpeech.textContent).not.toContain(encouragement);
        expect(returningSpeech.textContent).not.toContain(otherDaily);

        visit(id, false);
        const first = pathDom(iso);
        const firstSpeech = speechOf(first);
        expect(first.querySelector("[data-testid=christmas-greeting]")).toBeNull();
        expect(first.textContent).not.toContain(DECEMBER_LINES[id]);
        expect(firstSpeech.textContent).toBe(`${MASCOTS[id].name}${encouragement}`);
        expect(firstSpeech.textContent).not.toContain(WELCOME_BACK_LINES[id]);
        expect(firstSpeech.textContent).not.toContain(otherDaily);
      }
    }
  });

  it("keeps the streak Welcome back label separate from the mascot line", () => {
    expect(WELCOME_BACK).toBe("Welcome back");
    for (const id of MASCOT_IDS) {
      for (const iso of [DECEMBER, JUNE]) {
        visit(id, true, true);
        const holder = pathDom(iso);
        const label = holder.querySelector("[data-testid=welcome-back]");
        expect(label?.textContent).toBe("Welcome back");
        expect(speechOf(holder).contains(label)).toBe(false);
        expect(speechOf(holder).textContent).not.toBe("Welcome back");
        if (iso === DECEMBER) {
          expect(speechOf(holder).textContent).toBe(`${MASCOTS[id].name}${DECEMBER_LINES[id]}`);
        } else {
          expect(speechOf(holder).textContent).toBe(`${MASCOTS[id].name}${WELCOME_BACK_LINES[id]}`);
        }
      }
    }
  });
});
