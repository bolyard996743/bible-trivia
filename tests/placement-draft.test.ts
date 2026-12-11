// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearStoredProgress } from "@/lib/account/session";
import { createLocalPlayerRepository, setPlayerRepository } from "@/lib/account/repository";
import {
  PLACEMENT_DRAFT_KEY,
  parsePlacementDraft,
  readPlacementDraft,
  restartPlacement,
  restorePlacementSession,
  writePlacementDraft,
} from "@/lib/game/placement-draft";
import { createState, writeLocalState, type LocalBucket } from "@/lib/storage";
import type { Question } from "@/lib/game/types";

const push = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  usePathname: () => "/placement",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/FetchedPassage", () => ({
  FetchedPassage: () => null,
}));

vi.mock("@/lib/bible/passage-client", () => ({
  prefetchPassages: () => undefined,
  peekPassage: () => null,
  loadPassageCached: () => Promise.resolve({ ok: false, message: "" }),
}));

import { PlacementClient } from "@/components/PlacementClient";
import { RETURN_PATH_KEY } from "@/lib/onboarding-return";

function question(id: string, prompt: string): Question {
  return {
    id,
    cycle: 1,
    tier: "foundation",
    testament: "OT",
    book: "Genesis",
    section: "Creation",
    topics: ["sample"],
    placement_eligible: true,
    type: "multiple_choice",
    prompt: { adult: prompt },
    choices: [
      { id: "a", text: "A neighbor" },
      { id: "b", text: "God" },
    ],
    answer: "b",
    teaching: {
      verses: [{ ref: "Genesis 1:1", text: "", translation: "NKJV" }],
      explanation: { adult: "The verse tells the story." },
      takeaway: "God made the world.",
    },
    review: { status: "draft", notes: "" },
  };
}

const first = question("q1", "Who made the world?");
const second = question("q2", "Who made the light?");
const quiz = [first, second];

function memory(seed: Record<string, string> = {}): Required<Pick<LocalBucket, "getItem" | "setItem" | "removeItem">> & {
  snapshot(): Record<string, string>;
} {
  const data = new Map(Object.entries(seed));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    snapshot: () => Object.fromEntries(data),
  };
}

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

async function flush() {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function placeGuest() {
  const state = createState("adult", "judah");
  writeLocalState(state, window.localStorage);
  setPlayerRepository(createLocalPlayerRepository(window.localStorage));
}

function renderQuiz() {
  return mount(createElement(PlacementClient, { questions: quiz, lines: [], audioFiles: [] }));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  push.mockClear();
  replace.mockClear();
  vi.stubGlobal(
    "Audio",
    class {
      play() {
        return Promise.resolve();
      }
      pause() {}
    },
  );
  placeGuest();
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("placement draft storage", () => {
  it("restores the same question order, index, and answers", () => {
    const storage = memory();
    writePlacementDraft(storage, {
      started: true,
      index: 1,
      questions: [second, first],
      attempts: [{ questionId: "q2", tier: "foundation", firstAttemptCorrect: false }],
      missCounts: { q2: 2 },
    });
    const draft = readPlacementDraft(storage);
    const session = draft ? restorePlacementSession(quiz, draft) : null;
    expect(session?.questions.map((item) => item.id)).toEqual(["q2", "q1"]);
    expect(session?.index).toBe(1);
    expect(session?.attempts).toEqual([{ questionId: "q2", tier: "foundation", firstAttemptCorrect: false }]);
    expect(session?.missCounts).toEqual({ q2: 2 });
  });

  it("ignores corrupt, stale, and unknown-question drafts", () => {
    expect(parsePlacementDraft("not-json")).toBeNull();
    expect(parsePlacementDraft(null)).toBeNull();
    expect(parsePlacementDraft(JSON.stringify({ version: 1, started: true, index: 0, questionIds: [], attempts: [], missCounts: {} }))).toBeNull();
    expect(
      parsePlacementDraft(
        JSON.stringify({
          version: 1,
          started: true,
          index: 3,
          questionIds: ["q1"],
          attempts: [],
          missCounts: {},
        }),
      ),
    ).toBeNull();
    const storage = memory({
      [PLACEMENT_DRAFT_KEY]: JSON.stringify({
        version: 1,
        started: true,
        index: 0,
        questionIds: ["missing"],
        attempts: [],
        missCounts: {},
      }),
    });
    const draft = readPlacementDraft(storage);
    expect(draft).not.toBeNull();
    expect(restorePlacementSession(quiz, draft!)).toBeNull();
    storage.setItem(PLACEMENT_DRAFT_KEY, "{");
    expect(readPlacementDraft(storage)).toBeNull();
  });

  it("clears on restart and when stored progress is cleared", () => {
    const storage = memory({
      [PLACEMENT_DRAFT_KEY]: JSON.stringify({
        version: 1,
        started: true,
        index: 0,
        questionIds: ["q1"],
        attempts: [],
        missCounts: {},
      }),
      [RETURN_PATH_KEY]: "/song/1",
      "bible-trivia-v1": "{}",
    });
    restartPlacement(storage);
    expect(storage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
    clearStoredProgress(storage);
    expect(storage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
    expect(storage.getItem(RETURN_PATH_KEY)).toBeNull();
    expect(storage.getItem("bible-trivia-v1")).toBeNull();
  });
});

describe("placement screen resume", () => {
  it("resumes the saved question and answers after a reload", async () => {
    window.localStorage.setItem(
      PLACEMENT_DRAFT_KEY,
      JSON.stringify({
        version: 1,
        started: true,
        index: 1,
        questionIds: ["q1", "q2"],
        attempts: [{ questionId: "q1", tier: "foundation", firstAttemptCorrect: true }],
        missCounts: { q1: 0 },
      }),
    );
    const view = renderQuiz();
    await flush();
    expect(view.textContent).toContain("Placement 2 of 2");
    expect(view.textContent).toContain("Who made the light?");
    expect(view.textContent).not.toContain("I'm ready to begin");
    const saved = JSON.parse(window.localStorage.getItem(PLACEMENT_DRAFT_KEY) ?? "{}") as {
      attempts: { questionId: string }[];
    };
    expect(saved.attempts.map((attempt) => attempt.questionId)).toEqual(["q1"]);

    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    const again = renderQuiz();
    await flush();
    expect(again.textContent).toContain("Placement 2 of 2");
    expect(again.textContent).toContain("Who made the light?");
    expect(replace).not.toHaveBeenCalled();
  });

  it("answers question 1, reloads at question 2, and clears when placement finishes or restarts", async () => {
    const view = renderQuiz();
    await flush();
    const begin = [...view.querySelectorAll("button")].find((button) => button.textContent === "I'm ready to begin");
    expect(begin).toBeTruthy();
    act(() => {
      begin?.click();
    });
    expect(view.textContent).toContain("Placement 1 of 2");
    expect(view.textContent).toContain("Who made the world?");

    await wait(650);
    const choice = view.querySelector<HTMLButtonElement>("[data-testid=choice-b]");
    act(() => {
      choice?.click();
    });
    await wait(20);
    const goOn = view.querySelector<HTMLButtonElement>("[data-testid=continue-button]");
    expect(goOn).toBeTruthy();
    act(() => {
      goOn?.click();
    });
    await wait(550);

    expect(view.textContent).toContain("Placement 2 of 2");
    expect(view.textContent).toContain("Who made the light?");
    const mid = JSON.parse(window.localStorage.getItem(PLACEMENT_DRAFT_KEY) ?? "{}") as {
      index: number;
      attempts: { questionId: string; firstAttemptCorrect: boolean }[];
    };
    expect(mid.index).toBe(1);
    expect(mid.attempts).toEqual([{ questionId: "q1", tier: "foundation", firstAttemptCorrect: true }]);

    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    const reloaded = renderQuiz();
    await flush();
    expect(reloaded.textContent).toContain("Placement 2 of 2");
    expect(reloaded.textContent).toContain("Who made the light?");
    expect(reloaded.textContent).not.toContain("I'm ready to begin");

    window.localStorage.setItem(RETURN_PATH_KEY, "/song/1");
    await wait(650);
    act(() => {
      reloaded.querySelector<HTMLButtonElement>("[data-testid=choice-b]")?.click();
    });
    await wait(20);
    act(() => {
      reloaded.querySelector<HTMLButtonElement>("[data-testid=continue-button]")?.click();
    });
    await wait(550);
    expect(window.localStorage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
    expect(window.localStorage.getItem(RETURN_PATH_KEY)).toBe("/song/1");
    expect(push).toHaveBeenCalledWith("/song/1");
    expect(push.mock.calls.some((call) => call[0] === "/results")).toBe(false);

    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    placeGuest();
    window.localStorage.setItem(
      PLACEMENT_DRAFT_KEY,
      JSON.stringify({
        version: 1,
        started: true,
        index: 1,
        questionIds: ["q1", "q2"],
        attempts: [{ questionId: "q1", tier: "foundation", firstAttemptCorrect: true }],
        missCounts: {},
      }),
    );
    restartPlacement(window.localStorage);
    const restarted = renderQuiz();
    await flush();
    expect(restarted.textContent).toContain("I'm ready to begin");
    expect(restarted.textContent).not.toContain("Placement 2 of 2");

    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    window.localStorage.setItem(
      PLACEMENT_DRAFT_KEY,
      JSON.stringify({
        version: 1,
        started: true,
        index: 0,
        questionIds: ["q1", "q2"],
        attempts: [],
        missCounts: {},
      }),
    );
    clearStoredProgress(window.localStorage);
    placeGuest();
    const cleared = renderQuiz();
    await flush();
    expect(window.localStorage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
    expect(cleared.textContent).toContain("I'm ready to begin");
  });

  it("drops a corrupt draft and shows the introduction", async () => {
    window.localStorage.setItem(PLACEMENT_DRAFT_KEY, "{not-json");
    const view = renderQuiz();
    await flush();
    expect(view.textContent).toContain("I'm ready to begin");
    expect(window.localStorage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
    expect(view.textContent).not.toContain("Opening…");
  });
});
