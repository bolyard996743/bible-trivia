import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  canPostChallengeScore,
  compareChallengeEntries,
  entriesFromBoardRows,
  formatChallengeScore,
  formatElapsed,
  placeLine,
  privatePlace,
  scoreboardProfile,
  sortChallengeEntries,
  submissionDecision,
  toPublicBoard,
} from "@/lib/challenge/board";
import { challengeShareText, createChallengeCode, shorterRoundNote } from "@/lib/challenge/copy";
import { gradeChallengeChoice, regradeChallenge, toChallengeAsk } from "@/lib/challenge/grade";
import { PREVIEW_BOARD, challengePreviewAllowed } from "@/lib/challenge/preview";
import { buildChallengeDraft, challengePickerOptions, isChallengeQuestion, parseCreateInput } from "@/lib/challenge/select";
import { ENTRY_WRITE_FIELDS, PROFILE_BOARD_COLUMNS, writeFailure } from "@/lib/challenge/store";
import { loadCatalog } from "@/lib/content/load";
import { findPathBadge, type KnowledgePathFile } from "@/lib/game/path";
import type { Question } from "@/lib/game/types";
import { SHARE_SITE_URL } from "@/lib/share/result-share";

const migration = fs.readFileSync(
  path.join(process.cwd(), "supabase/migrations/20261210120000_group_challenges.sql"),
  "utf8",
);

function question(overrides: Partial<Question> & Pick<Question, "id" | "book">): Question {
  return {
    cycle: 1,
    tier: "foundation",
    stage: "Seed",
    testament: "OT",
    section: "Genesis 1",
    topics: ["creation"],
    placement_eligible: true,
    type: "multiple_choice",
    prompt: { adult: `Prompt ${overrides.id}`, child: `Child ${overrides.id}` },
    choices: [
      { id: "a", text: "CorrectChoiceToken" },
      { id: "b", text: "Another idea" },
    ],
    answer: "a",
    teaching: {
      verses: [{ ref: "Genesis 1:1", text: "VerseHintToken", translation: "NKJV" }],
      explanation: { adult: "The verse says so." },
      takeaway: "God made all things.",
    },
    review: { status: "approved", notes: "" },
    ...overrides,
  };
}

const passagePath: KnowledgePathFile = {
  version: 1,
  advanceRule: "badges-with-questions",
  stages: [
    {
      stage: "Seed",
      books: ["Genesis"],
      badges: [{ id: "custom-passage", name: "Creation", art: "lamp", questionIds: ["q3", "q1"] }],
    },
  ],
};

describe("challenge scoreboard", () => {
  it("ranks by correct answers, then a faster finish, then an earlier post", () => {
    const faster = {
      username: "Ada",
      correctFirstTry: 4,
      questionCount: 5,
      elapsedMs: 120_000,
      createdAt: "2026-12-10T18:00:00.000Z",
    };
    const slower = {
      username: "Bo",
      correctFirstTry: 4,
      questionCount: 5,
      elapsedMs: 180_000,
      createdAt: "2026-12-10T12:00:00.000Z",
    };
    expect(compareChallengeEntries(faster, slower)).toBeLessThan(0);
    expect(sortChallengeEntries([slower, faster]).map((entry) => entry.username)).toEqual(["Ada", "Bo"]);
    expect(formatChallengeScore(4, 5, 120_000)).toBe("4/5 · 2m 00s");
    expect(formatChallengeScore(4, 5, 180_000)).toBe("4/5 · 3m 00s");
    expect(formatChallengeScore(4, 5, 134_000)).toBe("4/5 · 2m 14s");
    expect(formatElapsed(45_000)).toBe("0m 45s");

    const ranked = sortChallengeEntries(PREVIEW_BOARD);
    expect(ranked.map((entry) => entry.username)).toEqual(["Hannah", "Caleb", "Ezra", "Ruth"]);
    expect(formatChallengeScore(ranked[1]!.correctFirstTry, ranked[1]!.questionCount, ranked[1]!.elapsedMs)).toBe("4/5 · 2m 14s");
    expect(formatChallengeScore(ranked[2]!.correctFirstTry, ranked[2]!.questionCount, ranked[2]!.elapsedMs)).toBe("4/5 · 2m 14s");
    expect(ranked[1]!.createdAt < ranked[2]!.createdAt).toBe(true);
    expect(formatChallengeScore(ranked[3]!.correctFirstTry, ranked[3]!.questionCount, ranked[3]!.elapsedMs)).toBe("4/5 · 3m 00s");
  });

  it("keeps a private result beside the list without inserting it", () => {
    const board = sortChallengeEntries(PREVIEW_BOARD);
    expect(privatePlace(board, { correctFirstTry: 4, elapsedMs: 120_000 }, "9999-12-31T00:00:00.000Z")).toBe(2);
    expect(placeLine(2, board.length)).toBe("That would be second on this list.");
    expect(placeLine(1, 0)).toBe("Your score stays on this device.");
    expect(board).toHaveLength(PREVIEW_BOARD.length);
  });

  it("shows usernames only and drops children, guests, and raw ids", () => {
    const board = toPublicBoard(
      [
        {
          user_id: "user-caleb",
          correct_first_try: 4,
          question_count: 5,
          elapsed_ms: 134_000,
          created_at: "2026-12-10T15:03:00.000Z",
        },
        {
          user_id: "user-child",
          correct_first_try: 5,
          question_count: 5,
          elapsed_ms: 1_000,
          created_at: "2026-12-10T15:01:00.000Z",
        },
      ],
      [
        { user_id: "user-caleb", username: "Caleb", age_group: "adult" },
        { user_id: "user-child", username: "KidName", age_group: "child" },
      ],
    );
    expect(board).toEqual([
      {
        username: "Caleb",
        correctFirstTry: 4,
        questionCount: 5,
        elapsedMs: 134_000,
        createdAt: "2026-12-10T15:03:00.000Z",
      },
    ]);
    expect(JSON.stringify(board)).not.toContain("user-caleb");
    expect(JSON.stringify(board)).not.toContain("@");
    expect(formatChallengeScore(board[0]!.correctFirstTry, board[0]!.questionCount, board[0]!.elapsedMs)).toBe("4/5 · 2m 14s");
  });
});

describe("challenge privacy", () => {
  it("lets a signed-in 13+ username post, and keeps guests and children off the list", () => {
    expect(canPostChallengeScore({ under13: true, signedIn: true, username: "Caleb" })).toBe(false);
    expect(canPostChallengeScore({ under13: false, signedIn: false, username: "Caleb" })).toBe(false);
    expect(canPostChallengeScore({ under13: false, signedIn: true, username: null })).toBe(false);
    expect(canPostChallengeScore({ under13: false, signedIn: true, username: "Caleb" })).toBe(true);

    const child = submissionDecision({
      accessToken: "token",
      userId: "user-1",
      profile: { username: "Caleb", age_group: "child" },
      elapsedMs: 134_000,
      gradedOk: true,
      correctFirstTry: 4,
    });
    expect(child).toEqual({ write: false, reason: "child" });

    const guest = submissionDecision({
      accessToken: null,
      userId: null,
      profile: null,
      elapsedMs: 134_000,
      gradedOk: true,
      correctFirstTry: 4,
    });
    expect(guest).toEqual({ write: false, reason: "guest" });

    const posted = submissionDecision({
      accessToken: "token",
      userId: "user-1",
      profile: { username: "Caleb", age_group: "teen" },
      elapsedMs: 134_000,
      gradedOk: true,
      correctFirstTry: 4,
    });
    expect(posted.write).toBe(true);
    if (posted.write) {
      expect(posted.username).toBe("Caleb");
      expect(posted.correctFirstTry).toBe(4);
      expect(Object.keys(posted).sort()).toEqual(["correctFirstTry", "elapsedMs", "userId", "username", "write"]);
    }
  });

  it("accepts a stored mixed-case username and reports a missing profile on its own", () => {
    for (const username of ["Player1Test", "player2test", "MiXeD_Case"]) {
      const allowed = scoreboardProfile({ username, age_group: "adult" });
      expect(allowed).toEqual({ ok: true, username });
      const decision = submissionDecision({
        accessToken: "token",
        userId: "user-1",
        profile: { username, age_group: "adult" },
        elapsedMs: 134_000,
        gradedOk: true,
        correctFirstTry: 4,
      });
      expect(decision.write).toBe(true);
      if (decision.write) expect(decision.username).toBe(username);
    }

    expect(scoreboardProfile(null)).toEqual({ ok: false, reason: "profile" });
    const missing = submissionDecision({
      accessToken: "token",
      userId: "user-1",
      profile: null,
      elapsedMs: 134_000,
      gradedOk: true,
      correctFirstTry: 4,
    });
    expect(missing).toEqual({ write: false, reason: "profile" });

    const badName = submissionDecision({
      accessToken: "token",
      userId: "user-1",
      profile: { username: "ohshit", age_group: "adult" },
      elapsedMs: 134_000,
      gradedOk: true,
      correctFirstTry: 4,
    });
    expect(badName).toEqual({ write: false, reason: "username" });
  });

  it("keeps every named score the board function returns", () => {
    const board = entriesFromBoardRows([
      {
        username: "Player2Test",
        correct_first_try: 5,
        question_count: 5,
        elapsed_ms: 100_000,
        created_at: "2026-12-11T12:00:00.000Z",
      },
      {
        username: "Player1Test",
        correct_first_try: 4,
        question_count: 5,
        elapsed_ms: 134_000,
        created_at: "2026-12-11T12:01:00.000Z",
      },
    ]);
    expect(board.map((entry) => entry.username)).toEqual(["Player2Test", "Player1Test"]);
    expect(board.map((entry) => entry.correctFirstTry)).toEqual([5, 4]);
    expect(JSON.stringify(board)).not.toMatch(/user_id|birth_date|email/);
  });

  it("reads the player's own profile with their session, not the service role", () => {
    const source = fs.readFileSync(path.join(process.cwd(), "src/lib/challenge/store.ts"), "utf8");
    const start = source.indexOf("export async function profileForScoreboard");
    const end = source.indexOf("export async function playedChallengeForUser");
    const body = source.slice(start, end);
    expect(body).toContain("getUserClient(accessToken)");
    expect(body).not.toContain("getServiceRoleClient");
    const accounts = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/20261028180000_phase4_accounts.sql"),
      "utf8",
    );
    expect(accounts).toContain("grant select, insert, update, delete on public.profiles to authenticated");
    expect(accounts).not.toContain("grant select, insert, update, delete on public.profiles to service_role");
  });
});

describe("challenge question sources", () => {
  const questions = [
    question({ id: "q3", book: "Genesis" }),
    question({ id: "q1", book: "Genesis", section: "Genesis 1" }),
    question({ id: "q2", book: "John", section: "John 1", topics: ["miracles"], testament: "NT" }),
    question({
      id: "blank",
      book: "Genesis",
      teaching: {
        verses: [{ ref: "", text: "Hidden", translation: "NKJV" }],
        explanation: { adult: "No." },
        takeaway: "No.",
      },
    }),
  ];

  it("offers mixed scripture, a book or topic, and a badge passage, and caps a short pool", () => {
    expect(parseCreateInput({ source: "mixed", length: 5 })?.length).toBe(5);
    expect(parseCreateInput({ source: "mixed", length: 7 })).toBeNull();
    expect(shorterRoundNote(3, 10)).toBe("This one has 3 questions, so the round will be 3.");
    expect(shorterRoundNote(12, 5)).toBeNull();

    const mixed = buildChallengeDraft(questions, { type: "mixed" }, 10, () => 0.1);
    expect(mixed.ok).toBe(true);
    if (!mixed.ok) return;
    expect(mixed.draft.sourceLabel).toBe("Mixed Scripture");
    expect(mixed.draft.questionIds).toHaveLength(3);
    expect(mixed.draft.capped).toBe(true);
    expect(new Set(mixed.draft.questionIds).has("blank")).toBe(false);
    expect(mixed.draft.questionIds).toContain("q2");
    expect(mixed.draft.questionIds).toContain("q1");

    const book = buildChallengeDraft(questions, { type: "book", book: "Genesis" }, 10, () => 0.9);
    expect(book.ok).toBe(true);
    if (!book.ok) return;
    expect(book.draft.questionIds).toEqual(["q1", "q3"]);
    expect(book.draft.capped).toBe(true);
    expect(book.draft.sourceLabel).toBe("Genesis");

    const topic = buildChallengeDraft(questions, { type: "topic", topic: "miracles" }, 5, () => 0);
    expect(topic.ok).toBe(true);
    if (!topic.ok) return;
    expect(topic.draft.questionIds).toEqual(["q2"]);
    expect(topic.draft.capped).toBe(true);

    const badge = buildChallengeDraft(questions, { type: "badge", badgeId: "custom-passage" }, 10, () => 0, passagePath);
    expect(badge.ok).toBe(true);
    if (!badge.ok) return;
    expect(badge.draft.questionIds).toEqual(["q3", "q1"]);
    expect(badge.draft.capped).toBe(true);
    expect(badge.draft.sourceLabel).toBe("Creation · Genesis 1");
    expect(badge.draft.sourceLabel).not.toMatch(/\bSeed\b/);

    const five = buildChallengeDraft(
      ["a", "b", "c", "d", "e", "f"].map((id) => question({ id, book: "Genesis" })),
      { type: "book", book: "Genesis" },
      5,
    );
    expect(five.ok).toBe(true);
    if (five.ok) {
      expect(five.draft.questionIds).toEqual(["a", "b", "c", "d", "e"]);
      expect(five.draft.capped).toBe(false);
    }
  });

  it("uses the live NKJV catalog for all three sources and never sends the verse or the answer", () => {
    const catalog = loadCatalog().questions.filter(isChallengeQuestion);
    const options = challengePickerOptions(catalog);
    expect(options.mixedAvailable).toBeGreaterThan(10);
    expect(options.books.some((book) => book.label === "Genesis")).toBe(true);
    expect(options.topics.length).toBeGreaterThan(0);
    expect(options.badges.length).toBeGreaterThan(0);
    expect(options.badges.every((badge) => !("stage" in badge))).toBe(true);

    const mixed = buildChallengeDraft(catalog, { type: "mixed" }, 5, () => 0.15);
    const other = buildChallengeDraft(catalog, { type: "mixed" }, 5, () => 0.85);
    expect(mixed.ok && other.ok).toBe(true);
    if (mixed.ok && other.ok) {
      expect(mixed.draft.questionIds).toHaveLength(5);
      expect(new Set(mixed.draft.questionIds).size).toBe(5);
      expect(mixed.draft.questionIds.join()).not.toBe(other.draft.questionIds.join());
    }

    const genesis = options.books.find((book) => book.id === "Genesis");
    expect(genesis && genesis.available >= 5).toBe(true);
    const book = buildChallengeDraft(catalog, { type: "book", book: "Genesis" }, 10);
    expect(book.ok).toBe(true);
    if (book.ok && genesis) {
      expect(book.draft.questionIds).toHaveLength(Math.min(10, genesis.available));
      expect(book.draft.capped).toBe(genesis.available < 10);
    }

    const topic = options.topics.find((item) => item.available >= 5);
    expect(topic).toBeTruthy();
    if (topic) {
      const round = buildChallengeDraft(catalog, { type: "topic", topic: topic.id }, topic.available < 10 ? 10 : 5);
      expect(round.ok).toBe(true);
      if (round.ok) expect(round.draft.questionIds.length).toBe(Math.min(topic.available < 10 ? 10 : 5, topic.available));
    }

    const passage = options.badges.find((badge) => badge.available < 10);
    expect(passage).toBeTruthy();
    if (passage) {
      const round = buildChallengeDraft(catalog, { type: "badge", badgeId: passage.id }, 10);
      expect(round.ok).toBe(true);
      if (round.ok) {
        expect(round.draft.questionIds).toHaveLength(passage.available);
        expect(round.draft.capped).toBe(true);
        expect(round.draft.sourceLabel).not.toMatch(/\b(Seed|Sprout|Rooted|Established|Fruitful|Deep Roots|difficulty)\b/);
      }
      const badge = findPathBadge(passage.id);
      const five = buildChallengeDraft(catalog, { type: "badge", badgeId: passage.id }, 5);
      expect(five.ok && badge).toBeTruthy();
      if (five.ok && badge) expect(five.draft.questionIds).toEqual(badge.questionIds.filter((id) => catalog.some((item) => item.id === id)).slice(0, 5));
    }

    const sample = catalog.find((item) => {
      const verseText = item.teaching.verses[0]?.text ?? "";
      const answerText = item.choices.find((choice) => choice.id === item.answer)?.text ?? "";
      const asked = JSON.stringify(toChallengeAsk(item, 0, 1));
      return verseText.length > 12 && answerText.length > 2 && !asked.includes(verseText) && !item.teaching.verses.some((verse) => verse.ref.includes(answerText));
    });
    expect(sample).toBeTruthy();
    if (!sample) return;
    const ask = toChallengeAsk(sample, 0, 5);
    const graded = gradeChallengeChoice(sample, sample.choices[0]?.id ?? "");
    const verse = sample.teaching.verses[0]?.text ?? "";
    expect(verse.length).toBeGreaterThan(0);
    expect(JSON.stringify(ask)).not.toContain(verse);
    expect(JSON.stringify(graded)).not.toContain(sample.choices.find((choice) => choice.id === sample.answer)?.text ?? "missing-answer");
    expect(graded && "answer" in graded).toBe(false);
    const right = sample.choices.find((choice) => choice.id === sample.answer);
    const wrong = sample.choices.find((choice) => choice.id !== sample.answer);
    expect(right && wrong).toBeTruthy();
    if (!right || !wrong) return;
    const scored = regradeChallenge(catalog, [sample.id], [{ questionId: sample.id, choiceId: wrong.id }]);
    expect(scored).toEqual({ ok: true, correctFirstTry: 0 });
    const known = regradeChallenge(catalog, [sample.id], [{ questionId: sample.id, choiceId: right.id }]);
    expect(known).toEqual({ ok: true, correctFirstTry: 1 });
  });
});

describe("challenge sharing and migration", () => {
  it("shares a spoiler-free link and keeps the preview off production", () => {
    const line = challengeShareText("ab12cd34");
    expect(line).toBe(`Join my Bible challenge. ${SHARE_SITE_URL}/challenge/ab12cd34`);
    expect(line).not.toMatch(/4\/5|@|answer/i);
    expect(createChallengeCode(() => 0)).toHaveLength(8);
    expect(createChallengeCode(() => 0)).toMatch(/^[a-z2-9]+$/);

    const previousFixture = process.env.CHALLENGE_SCREENSHOT_FIXTURES;
    const previousVercel = process.env.VERCEL;
    const previousNode = process.env.NODE_ENV;
    const env = process.env as Record<string, string | undefined>;
    try {
      delete process.env.CHALLENGE_SCREENSHOT_FIXTURES;
      expect(challengePreviewAllowed()).toBe(false);
      process.env.CHALLENGE_SCREENSHOT_FIXTURES = "1";
      delete process.env.VERCEL;
      expect(challengePreviewAllowed()).toBe(true);
      process.env.VERCEL = "1";
      expect(challengePreviewAllowed()).toBe(false);
      delete process.env.VERCEL;
      env.NODE_ENV = "production";
      expect(challengePreviewAllowed()).toBe(false);
    } finally {
      env.NODE_ENV = previousNode;
      if (previousFixture === undefined) delete process.env.CHALLENGE_SCREENSHOT_FIXTURES;
      else process.env.CHALLENGE_SCREENSHOT_FIXTURES = previousFixture;
      if (previousVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = previousVercel;
    }
  });

  it("describes a locked-down scoreboard and does not store email", () => {
    expect(migration).toContain("alter table public.group_challenges enable row level security");
    expect(migration).toContain("alter table public.group_challenges force row level security");
    expect(migration).toContain("alter table public.group_challenge_entries enable row level security");
    expect(migration).toContain("alter table public.group_challenge_entries force row level security");
    expect(migration).toContain("unique (challenge_id, user_id)");
    expect(migration).toContain("correct_first_try >= 0");
    expect(migration).toContain("elapsed_ms >= 0");
    expect(migration).toContain("age_group in ('teen', 'adult', 'older')");
    expect(migration).toContain("(select auth.uid()) = user_id");
    expect(migration).toContain("revoke all on table public.group_challenges from public, anon, authenticated");
    expect(migration).toContain("revoke all on table public.group_challenge_entries from public, anon, authenticated");
    expect(migration).not.toMatch(/email\s+text/i);
    expect(migration).not.toContain("birth_date");
    expect(migration).toContain("do not apply this migration");
    expect(writeFailure({ code: "42P01", message: "relation does not exist" })).toBe("unavailable");
    expect(writeFailure({ code: "23505", message: "duplicate key" })).toBe("duplicate");
    expect(ENTRY_WRITE_FIELDS).toEqual(["challenge_id", "user_id", "correct_first_try", "question_count", "elapsed_ms"]);
    expect(PROFILE_BOARD_COLUMNS).toBe("username, age_group");
    expect(ENTRY_WRITE_FIELDS.join(" ")).not.toMatch(/email|birth|username/);
  });
});
