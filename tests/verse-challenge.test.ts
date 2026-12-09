// @vitest-environment happy-dom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { gradeVerseChallengeAction, openVerseChallengeAction } from "@/app/daily/actions";
import { VerseChallengeMiss } from "@/components/VerseChallengeClient";
import { loadCatalog } from "@/lib/content/load";
import { stageRank } from "@/lib/curriculum";
import { countEarnedBadges } from "@/lib/game/badges";
import { emptyProgress } from "@/lib/game/progression";
import { stageForQuestion } from "@/lib/game/question-stage";
import { KNOWLEDGE_PATH, type KnowledgeStage, type Question } from "@/lib/game/types";
import {
  gradeVerseChoice,
  reachedStage,
  selectVerseChallenge,
  toVerseAsk,
  verseChallengePool,
  finishVerseChallenge,
} from "@/lib/game/verse-challenge";
import {
  VERSE_CHALLENGE_CORRECT,
  VERSE_CHALLENGE_DONE,
  VERSE_CHALLENGE_INVITE,
  VERSE_CHALLENGE_MISS,
  VERSE_CHALLENGE_OPEN,
  VERSE_CHALLENGE_STORAGE_KEY,
  VERSE_CHALLENGE_TITLE,
  VERSE_CHALLENGE_TOMORROW,
} from "@/lib/game/verse-challenge-store";
import { WEEKLY_GOAL_KEY } from "@/lib/play/weekly-goal";
import { createState, sameStoredState, STORAGE_KEY } from "@/lib/storage";

const DAY = 86_400_000;
const EPOCH = new Date("2020-01-01T18:00:00.000Z");

function memory() {
  const items = new Map<string, string>();
  return {
    getItem(key: string) {
      return items.has(key) ? items.get(key)! : null;
    },
    setItem(key: string, value: string) {
      items.set(key, value);
    },
  };
}

function question(id: string, stage: KnowledgeStage, status: "draft" | "approved" = "approved", answer = "a"): Question {
  return {
    id,
    cycle: 1,
    tier: "foundation",
    stage,
    testament: "OT",
    book: "Genesis",
    section: "Creation",
    topics: ["creation"],
    placement_eligible: false,
    type: "multiple_choice",
    prompt: {
      adult: `Adult prompt ${id}`,
      child: `Child prompt ${id}`,
      teen: `Teen prompt ${id}`,
      older: `Older prompt ${id}`,
    },
    choices: [
      { id: "a", text: "Alpha Unique Choice" },
      { id: "b", text: "Beta Other Choice" },
    ],
    answer,
    teaching: {
      verses: [{ ref: "John 11:35", text: "Jesus wept.", translation: "NKJV" }],
      explanation: {
        adult: "The verse is worth reading.",
        child: "This verse is short and kind.",
      },
      takeaway: "Keep reading.",
    },
    review: { status, notes: "" },
  };
}

describe("daily verse challenge selection", () => {
  const catalog = loadCatalog().questions;

  it("picks the same question for a Chicago date and does not repeat inside a cycle", () => {
    const when = new Date("2026-11-24T17:00:00.000Z");
    const evening = new Date("2026-11-24T23:30:00.000Z");
    const first = selectVerseChallenge(catalog, "Seed", when);
    const again = selectVerseChallenge(catalog, "Seed", evening);
    expect(first?.id).toBeTruthy();
    expect(again?.id).toBe(first?.id);
    expect(selectVerseChallenge(catalog, "Seed", new Date("2026-11-25T17:00:00.000Z"))?.id).not.toBe(first?.id);

    const pool = verseChallengePool(catalog, "Seed");
    expect(pool.length).toBeGreaterThan(2);
    const seen = new Set<string>();
    for (let offset = 0; offset < pool.length; offset += 1) {
      const picked = selectVerseChallenge(catalog, "Seed", new Date(EPOCH.getTime() + offset * DAY));
      expect(picked).not.toBeNull();
      expect(seen.has(picked!.id)).toBe(false);
      seen.add(picked!.id);
    }
    expect(seen).toEqual(new Set(pool.map((item) => item.id)));
    const last = selectVerseChallenge(catalog, "Seed", new Date(EPOCH.getTime() + (pool.length - 1) * DAY));
    const next = selectVerseChallenge(catalog, "Seed", new Date(EPOCH.getTime() + pool.length * DAY));
    expect(next?.id).not.toBe(last?.id);
  });

  it("uses only the highest reached stage, and the first stage when none is reached", () => {
    const early = question("reached-stage", "Seed");
    const late = question("later-stage", "Fruitful");
    expect(verseChallengePool([early, late], "Seed").map((item) => item.id)).toEqual(["reached-stage"]);
    expect(selectVerseChallenge([early, late], "Seed", EPOCH)?.id).toBe("reached-stage");
    expect(verseChallengePool([early, late], "Fruitful").map((item) => item.id)).toEqual(["later-stage"]);
    expect(reachedStage(null)).toBe("Seed");
    expect(reachedStage(undefined)).toBe("Seed");
    expect(selectVerseChallenge([early, late], null, EPOCH)?.id).toBe("reached-stage");
    expect(verseChallengePool([early], "Sprout").map((item) => item.id)).toEqual(["reached-stage"]);
    expect(selectVerseChallenge([early], "Sprout", EPOCH)?.id).toBe("reached-stage");
    expect(KNOWLEDGE_PATH[0]).toBe("Seed");

    for (const stage of ["Seed", "Sprout", "Rooted"] as const) {
      const pool = verseChallengePool(catalog, stage);
      expect(pool.length).toBeGreaterThan(0);
      for (const item of pool) {
        expect(stageRank(stageForQuestion(item))).toBe(stageRank(stage));
      }
    }
    const sprout = selectVerseChallenge(catalog, "Sprout", EPOCH);
    const seed = selectVerseChallenge(catalog, "Seed", EPOCH);
    expect(sprout?.id).not.toBe(seed?.id);
    expect(stageRank(stageForQuestion(sprout!))).toBe(stageRank("Sprout"));
  });

  it("prefers approved questions and still fills the card from authored content", () => {
    const draft = question("draft-seed", "Seed", "draft");
    const approved = question("approved-seed", "Seed", "approved");
    const later = question("approved-later", "Fruitful", "approved");
    expect(verseChallengePool([draft, approved, later], "Seed").map((item) => item.id)).toEqual(["approved-seed"]);
    const onlyDrafts = verseChallengePool([draft, later], "Seed");
    expect(onlyDrafts.map((item) => item.id)).toEqual(["draft-seed"]);
    expect(selectVerseChallenge(catalog, "Seed", EPOCH)).not.toBeNull();
    expect(selectVerseChallenge([], "Seed", EPOCH)).toBeNull();
  });

  it("uses demographic wording and never returns the answer", () => {
    const sample = question("wording", "Seed", "approved", "a");
    const child = toVerseAsk(sample, "child");
    const adult = toVerseAsk(sample, "adult");
    expect(child.prompt).toBe("Child prompt wording");
    expect(adult.prompt).toBe("Adult prompt wording");
    expect(child.refs).toEqual(["John 11:35"]);
    expect(adult.refs).toEqual(child.refs);
    expect(child).not.toHaveProperty("answer");
    expect(JSON.stringify(child)).not.toMatch(/"answer"/);
    expect(JSON.stringify(child)).not.toContain("Jesus wept.");
    const missed = gradeVerseChoice(sample, "b", "child");
    expect(missed.correct).toBe(false);
    expect(missed.explanation).toBe("This verse is short and kind.");
    expect(missed.refs).toEqual(["John 11:35"]);
    expect(JSON.stringify(missed)).not.toContain("Alpha Unique Choice");
    expect(Object.keys(missed).sort()).toEqual(["correct", "explanation", "refs"]);

    const revealing = question("reveal", "Seed");
    revealing.teaching.explanation.adult = "The answer is Alpha Unique Choice.";
    expect(gradeVerseChoice(revealing, "b", "adult").explanation).toBe("");
    expect(JSON.stringify(gradeVerseChoice(revealing, "b", "adult"))).not.toContain("Alpha Unique Choice");
  });

  it("grades today's question without sending the correct choice", async () => {
    const opened = await openVerseChallengeAction("Seed", "child");
    expect(opened.status).toBe("ready");
    if (opened.status !== "ready") return;
    expect(opened.ask).not.toHaveProperty("answer");
    expect(opened.ask.prompt.length).toBeGreaterThan(0);
    const live = catalog.find((item) => item.id === opened.ask.id);
    expect(live).toBeTruthy();
    const correctText = live?.choices.find((choice) => choice.id === live.answer)?.text ?? "";
    const wrong = opened.ask.choices.find((choice) => choice.id !== live?.answer);
    expect(wrong).toBeTruthy();
    const graded = await gradeVerseChallengeAction("Seed", "child", opened.ask.id, wrong!.id);
    expect(graded?.correct).toBe(false);
    expect(JSON.stringify(graded)).not.toContain(correctText);
    expect(graded?.refs.length).toBeGreaterThan(0);
    expect(await gradeVerseChallengeAction("Seed", "child", "not-today", "a")).toBeNull();
    expect(await gradeVerseChallengeAction("Fruitful", "adult", opened.ask.id, wrong!.id)).toBeNull();
  });
});

describe("daily question loading", () => {
  it("treats a re-read of the same profile as the same object so the open request is not cancelled", () => {
    const progress = { ...emptyProgress(), stage: "Seed" as const, points: 4 };
    const state = { ...createState("adult", "judah"), placementComplete: true, progress };
    const reread = JSON.parse(JSON.stringify(state)) as typeof state;
    expect(reread).not.toBe(state);
    expect(sameStoredState(state, reread)).toBe(true);
    expect(sameStoredState(state, { ...state, progress: { ...progress, points: 9 } })).toBe(false);
    expect(sameStoredState(null, state)).toBe(false);
  });
});

describe("daily verse challenge side effects", () => {
  it("leaves badges, points, stage, and the 24-hour lock alone and allows one attempt", () => {
    const progress = {
      ...emptyProgress(),
      stage: "Seed" as const,
      points: 4,
      masteredIds: ["already"],
      streak: 2,
      badgeRetries: { "seed-creation": { correctIds: [] as string[], retryAt: "2099-01-01T00:00:00.000Z" } },
    };
    const earnedBefore = countEarnedBadges(progress);
    const before = JSON.stringify(progress);
    const storage = memory();
    const state = { ...createState("child", "agnes"), placementComplete: true, progress };
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    storage.setItem(WEEKLY_GOAL_KEY, "3");

    const first = finishVerseChallenge(progress, storage, {
      day: "2026-12-07",
      questionId: "daily-sample",
      correct: false,
      refs: ["John 11:35"],
      explanation: "The verse is worth reading.",
    });
    expect(first.accepted).toBe(true);
    expect(first.progress).toBe(progress);
    expect(JSON.stringify(progress)).toBe(before);
    expect(progress.points).toBe(4);
    expect(progress.stage).toBe("Seed");
    expect(progress.masteredIds).toEqual(["already"]);
    expect(progress.badgeRetries).toEqual({ "seed-creation": { correctIds: [], retryAt: "2099-01-01T00:00:00.000Z" } });
    expect(countEarnedBadges(progress)).toBe(earnedBefore);
    expect(storage.getItem(STORAGE_KEY)).toBe(JSON.stringify(state));
    expect(storage.getItem(WEEKLY_GOAL_KEY)).toBe("3");
    const stored = storage.getItem(VERSE_CHALLENGE_STORAGE_KEY) ?? "";
    expect(stored).not.toContain("Alpha Unique Choice");
    expect(stored).not.toContain('"answer"');

    const second = finishVerseChallenge(progress, storage, {
      day: "2026-12-07",
      questionId: "other",
      correct: true,
      refs: ["John 1:1"],
      explanation: "A different note.",
    });
    expect(second.accepted).toBe(false);
    expect(second.record).toEqual(first.record);
    expect(JSON.stringify(progress)).toBe(before);

    const tomorrow = finishVerseChallenge(progress, storage, {
      day: "2026-12-08",
      questionId: "next-day",
      correct: true,
      refs: ["John 1:1"],
      explanation: "",
    });
    expect(tomorrow.accepted).toBe(true);
    expect(tomorrow.record?.day).toBe("2026-12-08");
    expect(tomorrow.progress.points).toBe(4);
    expect(tomorrow.progress.badgeRetries?.["seed-creation"]?.retryAt).toBe("2099-01-01T00:00:00.000Z");
  });
});

describe("daily verse challenge miss", () => {
  it("shows the verse and explanation without the correct answer", () => {
    const html = renderToStaticMarkup(
      createElement(VerseChallengeMiss, {
        refs: ["John 11:35"],
        explanation: "The verse is worth reading.",
      }),
    );
    expect(html).toContain(VERSE_CHALLENGE_MISS);
    expect(html).toContain("John 11:35");
    expect(html).toContain("NKJV");
    expect(html).toContain("verse-challenge-explanation");
    expect(html).toContain("The verse is worth reading.");
    expect(html).not.toContain("Alpha Unique Choice");
    expect(html).not.toContain("choice-");
    expect(html.toLowerCase()).not.toMatch(/the answer is|correct answer|you missed|shame/);
    const copy = [
      VERSE_CHALLENGE_TITLE,
      VERSE_CHALLENGE_INVITE,
      VERSE_CHALLENGE_OPEN,
      VERSE_CHALLENGE_DONE,
      VERSE_CHALLENGE_TOMORROW,
      VERSE_CHALLENGE_CORRECT,
      VERSE_CHALLENGE_MISS,
    ].join(" ");
    expect(copy.toLowerCase()).not.toMatch(/\b(difficulty|easy|intermediate|advanced|expert|ages?|tiers?|sprout|rooted|growing|established|fruitful|deep roots)\b/);
  });
});
