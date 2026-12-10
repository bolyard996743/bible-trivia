// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGE_GATE_KEY } from "@/lib/account/age-gate";
import { createLocalPlayerRepository, setPlayerRepository } from "@/lib/account/repository";
import { PREVIEW_BOARD } from "@/lib/challenge/preview";
import { formatChallengeScore } from "@/lib/challenge/board";
import type { ChallengeAsk, ChallengePickerOptions, CreateChallengeInput } from "@/lib/challenge/types";
import { createState, writeLocalState, type StoredState } from "@/lib/storage";

const push = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());
const authHolder = vi.hoisted(() => ({
  configured: false,
  email: null as string | null,
  token: null as string | null,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  usePathname: () => "/challenge/ab12cd34",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/account/supabase", () => ({
  isSupabaseConfigured: () => authHolder.configured,
  getSupabaseBrowserClient: () =>
    authHolder.configured
      ? {
          auth: {
            getSession: async () => ({
              data: {
                session: authHolder.token
                  ? { access_token: authHolder.token, user: { email: authHolder.email } }
                  : null,
              },
            }),
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
          },
        }
      : null,
}));

vi.mock("@/app/challenge/actions", () => ({
  createChallengeAction: vi.fn(),
  openChallengeAction: vi.fn(),
  gradeChallengeAction: vi.fn(),
  submitChallengeAction: vi.fn(),
}));

vi.mock("@/lib/bible/passage-client", () => ({
  prefetchPassages: () => {},
  peekPassage: () => null,
  loadPassageCached: async (ref: string) => ({
    ok: true,
    data: {
      ref,
      bookId: "GEN",
      chapter: 1,
      verseStart: 1,
      verseEnd: 1,
      copyright: "NKJV",
      fumsToken: null,
      verses: [{ bookId: "GEN", chapter: 1, verse: 1, text: "In the beginning God created the heavens and the earth." }],
    },
  }),
}));

import { ChallengeBoard } from "@/components/ChallengeBoard";
import { ChallengeCreate } from "@/components/ChallengeCreate";
import { ChallengePlay } from "@/components/ChallengePlay";
import { MainNav } from "@/components/MainNav";

const HARSH = /\b(shame|stupid|fail|failed|behind|scold|you missed|bad job|sign in|create account|google)\b/i;
const SECRET_EMAIL = "hidden@example.com";

let root: Root | null = null;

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
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function click(container: ParentNode, testId: string) {
  const node = container.querySelector(`[data-testid="${testId}"]`);
  if (!(node instanceof HTMLElement)) throw new Error(`missing ${testId}`);
  act(() => {
    node.click();
  });
}

function place(age: StoredState["ageGroup"] = "adult", username?: string) {
  const state = createState(age, "judah");
  state.placementComplete = true;
  state.soundOn = false;
  state.showDifficulty = false;
  state.placement = { cycle: 1, tier: "foundation", earned: 1, possible: 1, stage: "Seed" };
  if (username) state.username = username;
  writeLocalState(state, window.localStorage);
  window.localStorage.setItem(
    AGE_GATE_KEY,
    JSON.stringify({ version: 1, bracket: age, under13: age === "child" }),
  );
}

const options: ChallengePickerOptions = {
  mixedAvailable: 40,
  books: [
    { id: "Genesis", label: "Genesis", available: 3 },
    { id: "John", label: "John", available: 12 },
  ],
  topics: [{ id: "creation", label: "Creation", available: 4 }],
  badges: [{ id: "custom-passage", label: "Creation", section: "Genesis 1", available: 3 }],
};

const ask: ChallengeAsk = {
  id: "q1",
  prompt: "Who made the world?",
  choices: [
    { id: "a", text: "CorrectChoiceToken" },
    { id: "b", text: "Another idea" },
  ],
  index: 0,
  total: 1,
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  push.mockClear();
  replace.mockClear();
  authHolder.configured = false;
  authHolder.email = null;
  authHolder.token = null;
  setPlayerRepository(createLocalPlayerRepository(window.localStorage));
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

describe("create challenge screen", () => {
  it("offers mixed scripture, book or topic, and badge or passage, with 5 and 10 questions", async () => {
    const create = vi.fn(async (input: CreateChallengeInput) => ({
      ok: true as const,
      code: "ab12cd34",
      questionCount: input.length === 10 ? 3 : input.length,
      label: "Mixed Scripture",
      capped: input.length === 10,
    }));
    const view = mount(createElement(ChallengeCreate, { options, create }));
    expect(view.querySelector("[data-testid=length-5]")?.getAttribute("aria-pressed")).toBe("true");
    expect(view.querySelector("[data-testid=length-10]")?.getAttribute("aria-pressed")).toBe("false");
    expect(view.textContent).toContain("Mixed Scripture");
    expect(view.textContent).toContain("Book or topic");
    expect(view.textContent).toContain("Badge or passage");
    const mixed = view.querySelector("[data-testid=source-mixed]");
    const book = view.querySelector("[data-testid=source-book]");
    const badge = view.querySelector("[data-testid=source-badge]");
    expect(mixed && book && mixed.compareDocumentPosition(book) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(book && badge && book.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(view.scrollWidth).toBeLessThanOrEqual(375);

    click(view, "source-mixed");
    await flush();
    expect(create).toHaveBeenCalledWith({ source: "mixed", length: 5 });
    expect(push).toHaveBeenCalledWith("/challenge/ab12cd34");

    click(view, "length-10");
    expect(view.querySelector("[data-testid=length-10]")?.getAttribute("aria-pressed")).toBe("true");
    click(view, "source-book");
    expect(view.textContent).toContain("Genesis");
    expect(view.textContent).toContain("This one has 3 questions, so the round will be 3.");
    click(view, "book-genesis");
    await flush();
    expect(create).toHaveBeenCalledWith({ source: "book", book: "Genesis", length: 10 });

    click(view, "challenge-back");
    click(view, "source-badge");
    expect(view.textContent).toContain("Creation");
    expect(view.textContent).toContain("Genesis 1");
    expect(view.textContent).not.toMatch(/\b(Seed|Sprout|difficulty|years old)\b/);
    click(view, "badge-custom-passage");
    await flush();
    expect(create).toHaveBeenCalledWith({ source: "badge", badgeId: "custom-passage", length: 10 });
    expect(view.textContent).not.toMatch(HARSH);
  });
});

describe("challenge play privacy", () => {
  const open = vi.fn(async () => ({
    status: "ready" as const,
    code: "ab12cd34",
    label: "Mixed Scripture",
    questionCount: 1,
    asks: [ask],
    board: PREVIEW_BOARD,
    boardFirst: false,
  }));

  async function answer(view: HTMLElement, choice: "a" | "b") {
    await flush();
    expect(view.querySelector("[data-testid=challenge-timer]")).toBeNull();
    expect(view.textContent).not.toMatch(/seconds left|countdown/i);
    click(view, `choice-${choice}`);
    await flush();
  }

  async function finish(view: HTMLElement) {
    click(view, "challenge-continue");
    await flush();
  }

  it("lets a child play and compare a private score without posting or asking for an account", async () => {
    authHolder.configured = true;
    authHolder.email = SECRET_EMAIL;
    authHolder.token = "secret-token";
    place("child", "KidName");
    const submit = vi.fn();
    const grade = vi.fn(async () => ({ correct: false, refs: ["Genesis 1:1"] }));
    const view = mount(
      createElement(ChallengePlay, {
        code: "ab12cd34",
        ports: { open, grade, submit },
      }),
    );
    await answer(view, "b");
    expect(view.querySelector("[data-testid=challenge-miss]")).not.toBeNull();
    expect(view.textContent).toContain("Here is the verse");
    expect(view.textContent).not.toContain("CorrectChoiceToken");
    expect(view.textContent).not.toMatch(/the answer is/i);
    await finish(view);
    expect(submit).not.toHaveBeenCalled();
    expect(view.querySelector("[data-testid=challenge-private]")).not.toBeNull();
    expect(view.textContent).toContain("This stays on this device.");
    expect(view.textContent).toContain("4/5 · 2m 14s");
    expect(view.textContent).not.toContain(SECRET_EMAIL);
    expect(view.textContent).not.toContain("secret-token");
    expect(view.textContent).not.toMatch(HARSH);
    expect(view.querySelector("[data-testid=challenge-share]")).not.toBeNull();
    expect(view.querySelector("[data-testid=challenge-new]")?.getAttribute("href")).toBe("/challenge");
    expect(view.scrollWidth).toBeLessThanOrEqual(375);
  });

  it("lets a guest play without posting", async () => {
    place("adult");
    const submit = vi.fn();
    const grade = vi.fn(async () => ({ correct: true, refs: ["Genesis 1:1"] }));
    const view = mount(createElement(ChallengePlay, { code: "ab12cd34", ports: { open, grade, submit } }));
    await answer(view, "a");
    expect(view.querySelector("[data-testid=challenge-correct]")).not.toBeNull();
    await finish(view);
    expect(submit).not.toHaveBeenCalled();
    expect(view.textContent).toContain("On this device");
    expect(view.textContent).not.toMatch(HARSH);
  });

  it("posts one score for a signed-in player with a username", async () => {
    authHolder.configured = true;
    authHolder.email = SECRET_EMAIL;
    authHolder.token = "secret-token";
    place("adult", "Caleb");
    const submit = vi.fn(
      async (input: { accessToken: string | null; elapsedMs: number; answers: { questionId: string }[] }) => {
        void input;
        return {
          posted: true,
          reason: "posted" as const,
          correctFirstTry: 1,
          board: PREVIEW_BOARD,
        };
      },
    );
    const grade = vi.fn(async () => ({ correct: true, refs: ["Genesis 1:1"] }));
    const view = mount(createElement(ChallengePlay, { code: "ab12cd34", ports: { open, grade, submit } }));
    await answer(view, "a");
    await finish(view);
    expect(submit).toHaveBeenCalledTimes(1);
    const payload = submit.mock.calls[0]![0];
    expect(payload.accessToken).toBe("secret-token");
    expect(payload.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(payload.answers.map((answer) => answer.questionId)).toEqual(["q1"]);
    expect(JSON.stringify(payload)).not.toContain(SECRET_EMAIL);
    expect(view.textContent).toContain("Your score is on the list as Caleb.");
    expect(view.textContent).not.toContain(SECRET_EMAIL);
    expect(view.querySelector("[data-testid=challenge-private]")).toBeNull();
  });
});

describe("challenge scoreboard view", () => {
  it("shows ranked scores, share, and a new challenge", () => {
    const view = mount(
      createElement(ChallengeBoard, {
        entries: PREVIEW_BOARD,
        privateResult: null,
        shareText: "Join my Bible challenge. https://noble-bereans.vercel.app/challenge/family01",
      }),
    );
    const rows = [...view.querySelectorAll("[data-testid=challenge-row]")].map((row) => row.textContent ?? "");
    expect(rows[0]).toContain("Hannah");
    expect(rows[0]).toContain("5/5 · 1m 40s");
    expect(rows[1]).toContain("Caleb");
    expect(rows[1]).toContain("4/5 · 2m 14s");
    expect(rows[2]).toContain("Ezra");
    expect(rows[2]).toContain("4/5 · 2m 14s");
    expect(rows[3]).toContain("Ruth");
    expect(rows[3]).toContain("4/5 · 3m 00s");
    expect(view.textContent).toContain(formatChallengeScore(4, 5, 134_000));
    expect(view.querySelector("[data-testid=challenge-share]")?.textContent).toContain("Share");
    expect(view.querySelector("[data-testid=challenge-new]")?.getAttribute("href")).toBe("/challenge");
    expect(view.textContent).not.toMatch(/@|user-id|difficulty/i);
    expect(view.scrollWidth).toBeLessThanOrEqual(375);
  });

  it("keeps the four tabs", () => {
    const view = mount(createElement(MainNav));
    const labels = [...view.querySelectorAll("#main-nav a")].map((link) => link.textContent);
    expect(labels).toEqual(["Home", "Play", "Bible", "My Verses"]);
    expect(view.scrollWidth).toBeLessThanOrEqual(375);
  });
});
