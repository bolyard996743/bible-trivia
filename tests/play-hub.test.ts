// @vitest-environment happy-dom
import fs from "fs";
import path from "path";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGE_GATE_KEY } from "@/lib/account/age-gate";
import { createLocalPlayerRepository, setPlayerRepository } from "@/lib/account/repository";
import { loadCatalog } from "@/lib/content/load";
import { findPathBadge } from "@/lib/game/path";
import type { MascotLine, Question } from "@/lib/game/types";
import { LIGHTNING_SECONDS, lightningQuestions, lightningSummary, missedQuestions, questionsForBook, questionsForTopic, REVIEW_EMPTY } from "@/lib/play/more-ways";
import { stageRank } from "@/lib/curriculum";
import { createState, readLocalState, todayKey, writeLocalState, type StoredState } from "@/lib/storage";

const replace = vi.hoisted(() => vi.fn());
const badgeHolder = vi.hoisted(() => ({ questions: [] as Question[] }));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/image", () => ({
  default: (props: { alt?: string }) => createElement("img", { alt: props.alt ?? "" }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/play",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/app/play/open-badge", () => ({
  openBadgeRunAction: async () => ({
    status: "ready" as const,
    id: "seed-creation",
    name: "Creation",
    art: "lamp",
    questions: badgeHolder.questions,
    lines: [],
  }),
}));

import { AppMenu } from "@/components/AppMenu";
import { DailyDevotionCard } from "@/components/DailyDevotionCard";
import { HomeClient } from "@/components/HomeClient";
import { HomeWithInstall } from "@/components/HomeWithInstall";
import { MainNav } from "@/components/MainNav";
import { PlayClient } from "@/components/PlayClient";
import { SongOfWeekCard } from "@/components/SongOfWeekCard";
import { VerseChallengeCard } from "@/components/VerseChallengeCard";
import type { DailyDevotionView } from "@/lib/devotion/types";
import type { SongOfWeek } from "@/lib/song/types";

const HARSH = /\b(shame|stupid|fail|failed|behind|scold|you missed|bad job)\b/i;
const PICKER_BANNED = /\b(foundation|intermediate|advanced|expert|difficulty|easy|child|teen|adult|older|seed|sprout|rooted|growing|established|fruitful|deep roots|years old)\b/i;

let root: Root | null = null;

function question(overrides: Partial<Question> & Pick<Question, "id" | "book">): Question {
  return {
    cycle: 1,
    tier: "foundation",
    stage: "Seed",
    testament: overrides.book === "John" ? "NT" : "OT",
    section: overrides.book === "John" ? "John 1" : "Genesis 1",
    topics: overrides.book === "John" ? ["miracles"] : ["creation"],
    placement_eligible: true,
    type: "multiple_choice",
    prompt: { adult: `Adult ${overrides.id}`, child: `Child ${overrides.id}` },
    choices: [
      { id: "a", text: "The right words" },
      { id: "b", text: "Another idea" },
      { id: "c", text: "A third idea" },
      { id: "d", text: "A fourth idea" },
    ],
    answer: "a",
    teaching: {
      verses: [
        { ref: "Genesis 1:1", text: "In the beginning God created the heavens and the earth.", translation: "NKJV" },
        { ref: "John 1:1", text: "In the beginning was the Word.", translation: "NKJV" },
      ],
      explanation: { adult: "God made all things.", child: "God made the world." },
      takeaway: "God made all things.",
    },
    review: { status: "approved", notes: "" },
    ...overrides,
  };
}

const missLine: MascotLine = {
  id: "miss-line",
  moment: "wrong_intro",
  audience: "all",
  text: "Let's look at the verse together.",
  audio_file: null,
  question_id: null,
  mascot: "judah",
};

function place(age: StoredState["ageGroup"] = "adult", progress: Partial<StoredState["progress"]> = {}): StoredState {
  const state = createState(age, "judah");
  state.placementComplete = true;
  state.soundOn = false;
  state.showDifficulty = false;
  state.placement = { cycle: 1, tier: "foundation", earned: 1, possible: 1, stage: "Seed" };
  state.progress = { ...state.progress, stage: "Seed", streak: 4, ...progress };
  state.lastVisitedOn = "2020-01-01";
  writeLocalState(state, window.localStorage);
  return state;
}

function mount(node: ReactNode, width = 375) {
  const container = document.createElement("div");
  container.style.width = `${width}px`;
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return container;
}

async function flush() {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function pastGuard() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 700));
  });
}

function follows(earlier: Element | null, later: Element | null) {
  expect(earlier).not.toBeNull();
  expect(later).not.toBeNull();
  expect(earlier!.compareDocumentPosition(later!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}

function click(container: ParentNode, testId: string) {
  const node = container.querySelector(`[data-testid="${testId}"]`);
  if (!(node instanceof HTMLElement)) throw new Error(`missing ${testId}`);
  act(() => {
    node.click();
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  replace.mockClear();
  badgeHolder.questions = [];
  setPlayerRepository(createLocalPlayerRepository(window.localStorage));
});

afterEach(() => {
  vi.useRealTimers();
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  window.localStorage.clear();
});

const devotion: DailyDevotionView = {
  id: "sample",
  date: "2026-12-10",
  label: "Joshua 1:8 NKJV",
  imageSrc: "/devotion/coast.webp",
  imageAlt: "A quiet coast",
  bibleHref: "/bible?book=Joshua&chapter=1",
  text: "This Book of the Law shall not depart from your mouth.",
  copyright: "Scripture taken from the New King James Version.",
  fumsToken: null,
};

const song: SongOfWeek = {
  weekNumber: 1,
  weekStart: "2026-12-07",
  title: "Fire on the Mountain",
  artist: "A musician",
  reference: "1 Kings 18",
  story: "A story about the mountain.",
  spotifyUrl: "",
  trackId: "",
  embedUrl: "",
  hasStudy: false,
};

describe("home keeps four sections", () => {
  it("renders devotion, the verse challenge, the song, and the badge shelf, and leaves play off the page", async () => {
    const page = fs.readFileSync(path.join(process.cwd(), "src/app/home/page.tsx"), "utf8");
    const frame = page.indexOf("<HomeWithInstall>");
    const devotionAt = page.indexOf("<DailyDevotionCard");
    const challengeAt = page.indexOf("<VerseChallengeCard");
    const songAt = page.indexOf("<SongOfWeekCard");
    const clientAt = page.indexOf("<HomeClient");
    expect(frame).toBeGreaterThan(-1);
    expect(frame).toBeLessThan(devotionAt);
    expect(devotionAt).toBeLessThan(challengeAt);
    expect(challengeAt).toBeLessThan(songAt);
    expect(songAt).toBeLessThan(clientAt);
    expect(page).not.toContain("Your Knowledge Path");
    expect(page).not.toContain("Stage map");
    expect(page).not.toContain("Daily question");

    place();
    const view = mount(
      createElement(
        HomeWithInstall,
        null,
        createElement(DailyDevotionCard, { devotion }),
        createElement(VerseChallengeCard),
        createElement(SongOfWeekCard, { song }),
        createElement(HomeClient, { questions: [], nowIso: "2026-06-01T12:00:00.000Z", reducedMotion: true }),
      ),
    );
    await flush();
    follows(view.querySelector("[data-testid=daily-devotion]"), view.querySelector("[data-testid=verse-challenge-card]"));
    follows(view.querySelector("[data-testid=verse-challenge-card]"), view.querySelector("[data-testid=song-of-the-week]"));
    follows(view.querySelector("[data-testid=song-of-the-week]"), view.querySelector("[data-testid=badge-shelf]"));
    expect(view.textContent).toContain("Daily Devotion");
    expect(view.textContent).toContain("Daily verse challenge");
    expect(view.textContent).toContain("Fire on the Mountain");
    expect(view.textContent).toContain("Badge shelf");
    expect(view.textContent).not.toContain("Your Knowledge Path");
    expect(view.textContent).not.toContain("Stage map");
    expect(view.textContent).not.toContain("Daily question");
    expect(view.querySelector("[data-testid=play-start]")).toBeNull();
    expect(view.querySelector("[data-testid=stage-map-link]")).toBeNull();
    expect(view.querySelector("[data-testid=daily-link]")).toBeNull();
    expect(view.querySelector("a[href='/play']")).toBeNull();
    expect(view.scrollWidth).toBeLessThanOrEqual(375);

    expect(readLocalState(window.localStorage)?.lastVisitedOn).toBe(todayKey());
  });
});

describe("play hub", () => {
  const pathQuestion = question({ id: "path-1", book: "Genesis", prompt: { adult: "Who was in the beginning?", child: "Who made the world?" } });

  it("stacks the path, Play, the stage map, the daily question, and more ways, then Play starts trivia", async () => {
    place();
    const view = mount(
      createElement(PlayClient, { questions: [pathQuestion], lines: [missLine], audioFiles: [], badgeId: null }),
    );
    await flush();
    const hub = view.querySelector("[data-testid=play-hub]");
    expect(hub).not.toBeNull();
    expect(hub?.className).not.toContain("grid-cols-2");
    follows(view.querySelector("[data-testid=knowledge-path]"), view.querySelector("[data-testid=play-start]"));
    follows(view.querySelector("[data-testid=play-start]"), view.querySelector("[data-testid=stage-map-link]"));
    follows(view.querySelector("[data-testid=stage-map-link]"), view.querySelector("[data-testid=daily-link]"));
    follows(view.querySelector("[data-testid=daily-link]"), view.querySelector("[data-testid=more-ways]"));
    follows(view.querySelector("[data-testid=review-missed]"), view.querySelector("[data-testid=book-topic]"));
    follows(view.querySelector("[data-testid=book-topic]"), view.querySelector("[data-testid=lightning-round]"));
    follows(view.querySelector("[data-testid=lightning-round]"), view.querySelector("[data-testid=group-challenge]"));
    expect(view.querySelector("[data-testid=group-challenge]")?.getAttribute("href")).toBe("/challenge");
    expect(view.querySelector("[data-testid=more-ways] [data-testid=group-challenge]")).not.toBeNull();
    expect(view.querySelector("[data-testid=stage-map-link]")?.getAttribute("href")).toBe("/path");
    expect(view.querySelector("[data-testid=daily-link]")?.getAttribute("href")).toBe("/daily");
    expect(view.textContent).toContain("Your Knowledge Path");
    expect(view.textContent).toContain("More ways to play");
    expect(view.textContent).toContain("Optional");
    expect(view.scrollWidth).toBeLessThanOrEqual(375);
    expect(view.querySelector("[data-testid=play-start] svg")?.getAttribute("aria-hidden")).toBe("true");

    click(view, "play-start");
    expect(view.querySelector("[data-testid=play-hub]")).toBeNull();
    expect(view.querySelector("[data-testid=question-screen]")).not.toBeNull();
    expect(view.querySelector("[data-testid=prompt]")?.textContent).toContain("Who was in the beginning?");
    expect(view.querySelector("[data-testid=difficulty-label]")).toBeNull();

    click(view, "back-to-hub");
    expect(view.querySelector("[data-testid=play-hub]")).not.toBeNull();
    expect(view.querySelector("[data-testid=question-screen]")).toBeNull();

    click(view, "play-start");
    expect(view.querySelector("[data-testid=prompt]")?.textContent).toContain("Who was in the beginning?");
    const nav = document.createElement("nav");
    nav.id = "main-nav";
    const link = document.createElement("a");
    link.href = "/play";
    link.textContent = "Play";
    nav.appendChild(link);
    document.body.appendChild(nav);
    act(() => {
      link.click();
    });
    expect(view.querySelector("[data-testid=play-hub]")).not.toBeNull();
    expect(view.querySelector("[data-testid=question-screen]")).toBeNull();
  });

  it("draws an inline icon on all seven hub buttons and keeps the 1–7 stack", async () => {
    const order = [
      ["play-start", "play"],
      ["stage-map-link", "map"],
      ["daily-link", "daily"],
      ["review-missed", "review"],
      ["book-topic", "book"],
      ["lightning-round", "lightning"],
      ["group-challenge", "group"],
    ] as const;

    for (const width of [375, 390]) {
      act(() => root?.unmount());
      root = null;
      document.body.innerHTML = "";
      place();
      const view = mount(
        createElement(PlayClient, { questions: [pathQuestion], lines: [missLine], audioFiles: [], badgeId: null }),
        width,
      );
      await flush();

      let earlier: Element | null = null;
      for (const [testId, icon] of order) {
        const button = view.querySelector(`[data-testid="${testId}"]`);
        const svg = button?.querySelector("svg");
        expect(svg?.getAttribute("aria-hidden")).toBe("true");
        expect(svg?.getAttribute("data-icon")).toBe(icon);
        expect(svg?.getAttribute("stroke-width")).toBe("1.8");
        expect(svg?.getAttribute("fill")).toBe("none");
        expect(svg?.querySelector("path")).not.toBeNull();
        if (earlier) follows(earlier, button);
        earlier = button;
      }

      const bolt = view.querySelector("[data-testid=lightning-round] svg path");
      expect(bolt?.getAttribute("d")).toBe("M13.2 2.8 6.6 13h4.6L10 21.2 17.6 10.8h-4.6L13.2 2.8z");
      const groupIcon = view.querySelector("[data-testid=group-challenge] svg");
      expect(groupIcon?.getAttribute("data-icon")).toBe("group");
      expect(groupIcon?.getAttribute("stroke-width")).toBe("1.8");
      expect(groupIcon?.querySelector("path")?.getAttribute("d")).toBe("M8 10.2a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2z");
      follows(view.querySelector("[data-testid=lightning-round]"), view.querySelector("[data-testid=group-challenge]"));
      const lightning = view.querySelector("[data-testid=lightning-round]");
      expect(lightning?.textContent).toContain("Lightning round");
      expect(lightning?.textContent).toContain("Optional");
      follows(view.querySelector("[data-testid=daily-link]"), view.querySelector("[data-testid=more-ways]"));
      follows(view.querySelector("[data-testid=more-ways]"), view.querySelector("[data-testid=review-missed]"));
      expect(view.scrollWidth).toBeLessThanOrEqual(width);
    }
  });

  it("opens a badge without the hub", async () => {
    place();
    const badge = findPathBadge("seed-creation");
    const id = badge?.questionIds[0];
    expect(id).toBeTruthy();
    badgeHolder.questions = [question({ id: id!, book: "Genesis", prompt: { adult: "Badge prompt", child: "Badge prompt" } })];
    const view = mount(
      createElement(PlayClient, { questions: [], lines: [], audioFiles: [], badgeId: "seed-creation" }),
    );
    await flush();
    expect(view.querySelector("[data-testid=play-hub]")).toBeNull();
    expect(view.querySelector("[data-testid=more-ways]")).toBeNull();
    expect(view.querySelector("[data-testid=prompt]")?.textContent).toContain("Badge prompt");
  });

  it("sends an unplaced visitor to profile or placement", async () => {
    mount(createElement(PlayClient, { questions: [], lines: [], audioFiles: [], badgeId: null }));
    await flush();
    expect(replace).toHaveBeenCalledWith("/profile");

    replace.mockClear();
    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    const fresh = createState("adult", "judah");
    writeLocalState(fresh, window.localStorage);
    mount(createElement(PlayClient, { questions: [], lines: [], audioFiles: [], badgeId: null }));
    await flush();
    expect(replace).toHaveBeenCalledWith("/placement");
  });
});

describe("more ways to play", () => {
  const missed = question({ id: "miss-1", book: "Genesis" });
  const known = question({ id: "known-1", book: "Genesis" });
  const john = question({ id: "john-1", book: "John" });
  const later = question({ id: "later-1", book: "Revelation", stage: "Deep Roots", topics: ["revelation"] });

  it("reviews missed questions, encourages an empty list, and does not reveal the answer", async () => {
    expect(REVIEW_EMPTY).not.toMatch(HARSH);
    expect(missedQuestions([known, missed], { ...place().progress, missCounts: { "miss-1": 2 } }).map((item) => item.id)).toEqual([
      "miss-1",
    ]);

    place("adult", { missCounts: {} });
    const empty = mount(
      createElement(PlayClient, { questions: [known], lines: [missLine], audioFiles: [], badgeId: null }),
    );
    await flush();
    click(empty, "review-missed");
    expect(empty.querySelector("[data-testid=review-empty]")?.textContent).toContain(REVIEW_EMPTY);
    expect(empty.querySelector("[data-testid=review-empty]")?.textContent).not.toMatch(HARSH);
    expect(empty.querySelector("[data-testid=question-screen]")).toBeNull();

    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    place("adult", { missCounts: { "miss-1": 1 }, streak: 4 });
    const view = mount(
      createElement(PlayClient, { questions: [known, missed], lines: [missLine], audioFiles: [], badgeId: null }),
    );
    await flush();
    click(view, "review-missed");
    expect(view.querySelector("[data-testid=prompt]")?.textContent).toContain("Adult miss-1");
    expect(view.textContent).not.toContain("Adult known-1");
    await pastGuard();
    click(view, "choice-b");
    expect(view.querySelector("[data-testid=teaching]")).not.toBeNull();
    expect(view.querySelector("[data-testid=explanation]")?.textContent).toContain("God made all things.");
    const captions = [...view.querySelectorAll("figcaption")].map((node) => node.textContent);
    expect(captions.some((text) => text?.includes("Genesis 1:1") && text.includes("NKJV"))).toBe(true);
    expect(captions.some((text) => text?.includes("John 1:1") && text.includes("NKJV"))).toBe(true);
    expect(view.querySelector("[data-testid=choice-a]")).toBeNull();
    expect(view.textContent).not.toContain("The right words");
    expect(view.textContent).not.toMatch(/correct answer/i);
    expect(readLocalState(window.localStorage)?.progress.streak).toBe(4);
  });

  it("filters a book or topic and plays that round in the player's wording", async () => {
    const catalog = loadCatalog().questions;
    expect(catalog.length).toBeGreaterThan(1500);
    const books = new Set(catalog.map((item) => item.book));
    expect(books.has("Genesis")).toBe(true);
    expect(lightningQuestions(catalog, "Seed").every((item) => stageRank(item.stage ?? "Seed") <= stageRank("Seed"))).toBe(true);
    const six = ["a", "b", "c", "d", "e", "f"].map((id) => question({ id, book: "Genesis" }));
    expect(questionsForBook(six, "Genesis").map((item) => item.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(questionsForTopic([missed, john], "miracles").map((item) => item.id)).toEqual(["john-1"]);

    place("child", { streak: 4 });
    const view = mount(
      createElement(PlayClient, {
        questions: [missed, john, later],
        lines: [missLine],
        audioFiles: [],
        badgeId: null,
      }),
    );
    await flush();
    click(view, "book-topic");
    const picker = view.querySelector("[data-testid=book-topic-picker]");
    expect(picker).not.toBeNull();
    expect(picker?.textContent).not.toMatch(PICKER_BANNED);
    follows(view.querySelector("[data-testid=book-genesis]"), view.querySelector("[data-testid=book-john]"));
    expect(view.querySelector("[data-testid=book-revelation]")).not.toBeNull();
    expect(view.querySelector("[data-testid=topic-creation]")?.textContent).toBe("Creation");
    expect(view.querySelector("[data-testid=topic-miracles]")?.textContent).toBe("Miracles");
    expect(view.scrollWidth).toBeLessThanOrEqual(375);

    click(view, "topic-miracles");
    expect(view.querySelector("[data-testid=prompt]")?.textContent).toContain("Child john-1");
    expect(view.textContent).not.toContain("Adult john-1");
    expect(view.textContent).not.toContain("Child miss-1");
    expect(view.querySelector("[data-testid=difficulty-label]")).toBeNull();
    await pastGuard();
    click(view, "choice-b");
    expect(view.querySelector("[data-testid=explanation]")?.textContent).toContain("God made the world.");
    expect(view.textContent).not.toContain("The right words");
    expect(view.textContent).not.toMatch(/correct answer/i);
    expect(readLocalState(window.localStorage)?.progress.streak).toBe(4);
  });

  it("runs an optional lightning round without touching the streak", async () => {
    expect(lightningSummary(0, 0)).not.toMatch(HARSH);
    expect(lightningSummary(0, 2)).not.toMatch(HARSH);
    expect(lightningSummary(1, 2)).toContain("one question");
    expect(lightningSummary(1, 2)).toContain("streak stays as it was");
    expect(LIGHTNING_SECONDS).toBe(60);

    place("child", { streak: 4 });
    const empty = mount(
      createElement(PlayClient, { questions: [later], lines: [missLine], audioFiles: [], badgeId: null }),
    );
    await flush();
    click(empty, "lightning-round");
    expect(empty.querySelector("[data-testid=lightning-empty]")?.textContent).toMatch(/regular play/i);
    expect(empty.textContent).toContain("Optional");
    expect(readLocalState(window.localStorage)?.progress.streak).toBe(4);
    expect(readLocalState(window.localStorage)?.progress.missCounts?.["later-1"]).toBeUndefined();

    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: () => ({
        matches: true,
        media: "(prefers-reduced-motion: reduce)",
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        onchange: null,
        dispatchEvent() {
          return false;
        },
      }),
    });
    place("adult", { streak: 4, missCounts: { "miss-1": 1 } });
    const view = mount(
      createElement(PlayClient, { questions: [missed], lines: [missLine], audioFiles: [], badgeId: null }),
    );
    await flush();
    click(view, "lightning-round");
    const timer = view.querySelector("[data-testid=lightning-timer]");
    expect(timer?.getAttribute("data-seconds")).toBe("60");
    expect(timer?.getAttribute("data-reduced")).toBe("true");
    expect(timer?.className).not.toMatch(/animate|pulse/);
    expect(view.textContent).toContain("Your streak stays as it is.");
    await pastGuard();
    click(view, "choice-b");
    expect(view.querySelector("[data-testid=teaching]")).not.toBeNull();
    expect(view.querySelector("[data-testid=explanation]")?.textContent).toContain("God made all things.");
    expect(view.textContent).not.toContain("The right words");
    expect(readLocalState(window.localStorage)?.progress.streak).toBe(4);
    expect(readLocalState(window.localStorage)?.progress.missCounts).toEqual({ "miss-1": 1 });
  });

  it("ends the lightning round when the minute is up", async () => {
    vi.useFakeTimers();
    place("adult", { streak: 4 });
    const view = mount(
      createElement(PlayClient, { questions: [missed], lines: [missLine], audioFiles: [], badgeId: null }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30);
    });
    click(view, "lightning-round");
    expect(view.querySelector("[data-testid=lightning-timer]")?.textContent).toContain("60 seconds left");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    const summary = view.querySelector("[data-testid=lightning-summary]");
    expect(summary?.textContent).toContain("Time is up");
    expect(summary?.textContent).toContain("your path is unchanged");
    expect(summary?.textContent).not.toMatch(HARSH);
    expect(view.querySelector("[data-testid=question-screen]")).toBeNull();
    expect(readLocalState(window.localStorage)?.progress.streak).toBe(4);
  });
});

describe("navigation stays the same", () => {
  it("keeps the header menu and the four play tabs", async () => {
    const navSource = fs.readFileSync(path.join(process.cwd(), "src/components/MainNav.tsx"), "utf8");
    const menuSource = fs.readFileSync(path.join(process.cwd(), "src/components/AppMenu.tsx"), "utf8");
    expect(navSource).toContain('label: "Home"');
    expect(navSource).toContain('label: "Play"');
    expect(navSource).toContain('label: "Bible"');
    expect(navSource).toContain('label: "My Verses"');
    expect(navSource).not.toContain("More ways");
    expect(menuSource).toContain('label: "Leaderboards"');
    expect(menuSource).toContain('label: "Settings"');
    expect(menuSource).toContain('label: "Account"');
    expect(menuSource).toContain('data-testid="sound-toggle"');

    place();
    window.localStorage.setItem(AGE_GATE_KEY, JSON.stringify({ version: 1, bracket: "adult", under13: false }));
    const view = mount(createElement("div", null, createElement(AppMenu), createElement(MainNav)));
    await flush();
    const links = [...view.querySelectorAll("#main-nav a")].map((link) => link.textContent);
    expect(links).toEqual(["Home", "Play", "Bible", "My Verses"]);
    const menu = view.querySelector("[data-testid=nav-menu]");
    act(() => {
      if (menu instanceof HTMLElement) menu.click();
    });
    const panel = document.getElementById("app-menu");
    expect(panel?.textContent).toContain("Sound");
    expect(panel?.textContent).toContain("Leaderboards");
    expect(panel?.textContent).toContain("Settings");
    expect(panel?.textContent).toContain("Account");
    expect(panel?.textContent).not.toContain("More ways");
  });
});
