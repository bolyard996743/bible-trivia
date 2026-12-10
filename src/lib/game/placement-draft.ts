import type { PlacementAttempt, Question, Tier } from "./types";
import { TIERS } from "./types";
import type { LocalBucket } from "../storage";

/** In-progress placement quiz. Separate from saved player progress so it is not uploaded. */
export const PLACEMENT_DRAFT_KEY = "bible-trivia-placement-draft-v1";

export type PlacementDraft = {
  version: 1;
  started: boolean;
  index: number;
  /** Exact question order for this session. */
  questionIds: string[];
  attempts: PlacementAttempt[];
  missCounts: Record<string, number>;
};

export type PlacementSession = {
  started: boolean;
  index: number;
  questions: Question[];
  attempts: PlacementAttempt[];
  missCounts: Record<string, number>;
};

function isTier(value: unknown): value is Tier {
  return typeof value === "string" && TIERS.includes(value as Tier);
}

function whole(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  if (Math.floor(value) !== value) return null;
  return value;
}

export function parsePlacementDraft(raw: string | null): PlacementDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PlacementDraft>;
    if (!value || typeof value !== "object" || value.version !== 1) return null;
    if (typeof value.started !== "boolean") return null;
    const index = whole(value.index);
    if (index === null) return null;
    if (!Array.isArray(value.questionIds) || value.questionIds.length === 0) return null;
    if (value.questionIds.some((id) => typeof id !== "string" || id.length === 0)) return null;
    if (new Set(value.questionIds).size !== value.questionIds.length) return null;
    if (!Array.isArray(value.attempts)) return null;
    const attempts: PlacementAttempt[] = [];
    for (const attempt of value.attempts) {
      if (!attempt || typeof attempt !== "object") return null;
      const row = attempt as Partial<PlacementAttempt>;
      if (typeof row.questionId !== "string" || !value.questionIds.includes(row.questionId)) return null;
      if (!isTier(row.tier) || typeof row.firstAttemptCorrect !== "boolean") return null;
      attempts.push({ questionId: row.questionId, tier: row.tier, firstAttemptCorrect: row.firstAttemptCorrect });
    }
    if (!value.started && (index !== 0 || attempts.length !== 0)) return null;
    if (value.started && (index >= value.questionIds.length || attempts.length !== index)) return null;
    for (let place = 0; place < attempts.length; place += 1) {
      if (attempts[place]?.questionId !== value.questionIds[place]) return null;
    }
    const missCounts: Record<string, number> = {};
    if (value.missCounts && typeof value.missCounts === "object" && !Array.isArray(value.missCounts)) {
      for (const [id, count] of Object.entries(value.missCounts)) {
        if (!value.questionIds.includes(id)) return null;
        const misses = whole(count);
        if (misses === null) return null;
        missCounts[id] = misses;
      }
    } else if (value.missCounts != null) {
      return null;
    }
    return {
      version: 1,
      started: value.started,
      index,
      questionIds: [...value.questionIds],
      attempts,
      missCounts,
    };
  } catch {
    return null;
  }
}

export function readPlacementDraft(storage: LocalBucket): PlacementDraft | null {
  try {
    return parsePlacementDraft(storage.getItem(PLACEMENT_DRAFT_KEY));
  } catch {
    return null;
  }
}

/** Rebuild the same quiz. A missing question or a broken draft returns null so the caller can start fresh. */
export function restorePlacementSession(catalog: readonly Question[], draft: PlacementDraft): PlacementSession | null {
  const byId = new Map(catalog.map((question) => [question.id, question]));
  const questions: Question[] = [];
  for (const id of draft.questionIds) {
    const question = byId.get(id);
    if (!question) return null;
    questions.push(question);
  }
  if (draft.index >= questions.length) return null;
  return {
    started: draft.started,
    index: draft.index,
    questions,
    attempts: draft.attempts.map((attempt) => ({ ...attempt })),
    missCounts: { ...draft.missCounts },
  };
}

export function writePlacementDraft(storage: LocalBucket, session: PlacementSession): void {
  if (!session.started || session.questions.length === 0) return;
  const draft: PlacementDraft = {
    version: 1,
    started: true,
    index: session.index,
    questionIds: session.questions.map((question) => question.id),
    attempts: session.attempts,
    missCounts: session.missCounts,
  };
  try {
    storage.setItem?.(PLACEMENT_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Blocked storage must not stop the quiz.
  }
}

export function clearPlacementDraft(storage: LocalBucket): void {
  try {
    storage.removeItem?.(PLACEMENT_DRAFT_KEY);
  } catch {
    // Blocked storage must not stop a reset.
  }
}

/** Drops a mid-placement quiz so the next visit starts at the introduction. */
export function restartPlacement(storage: LocalBucket): void {
  clearPlacementDraft(storage);
}
