export const VERSE_CHALLENGE_STORAGE_KEY = "bible-trivia-verse-challenge";

export const VERSE_CHALLENGE_TITLE = "Daily verse challenge";
export const VERSE_CHALLENGE_INVITE = "One question for today.";
export const VERSE_CHALLENGE_OPEN = "Open today's question";
export const VERSE_CHALLENGE_DONE = "Today's challenge is done.";
export const VERSE_CHALLENGE_TOMORROW = "Come back tomorrow.";
export const VERSE_CHALLENGE_CORRECT = "That's right";
export const VERSE_CHALLENGE_MISS = "Here is the verse";

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export type VerseChallengeRecord = {
  day: string;
  questionId: string;
  correct: boolean;
  refs: string[];
  explanation: string;
};

type ChallengeBucket = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

function cleanRefs(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item.length <= 48)
    .slice(0, 8);
}

export function parseVerseChallenge(raw: string | null): VerseChallengeRecord | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<VerseChallengeRecord>;
    if (typeof value.day !== "string" || !DAY_KEY.test(value.day)) return null;
    if (typeof value.questionId !== "string" || value.questionId.length === 0 || value.questionId.length > 80) return null;
    if (typeof value.correct !== "boolean") return null;
    const explanation = typeof value.explanation === "string" ? value.explanation.slice(0, 2000) : "";
    return {
      day: value.day,
      questionId: value.questionId,
      correct: value.correct,
      refs: cleanRefs(value.refs),
      explanation,
    };
  } catch {
    return null;
  }
}

export function readVerseChallenge(storage: ChallengeBucket): VerseChallengeRecord | null {
  return parseVerseChallenge(storage.getItem(VERSE_CHALLENGE_STORAGE_KEY));
}

/**
 * Stores one attempt for the Chicago day on this device.
 * A second write for that day is ignored. Nothing else is written.
 */
export function recordVerseChallengeAttempt(
  storage: ChallengeBucket,
  input: VerseChallengeRecord,
): { record: VerseChallengeRecord | null; accepted: boolean } {
  const existing = readVerseChallenge(storage);
  if (existing && existing.day === input.day) return { record: existing, accepted: false };
  const record = parseVerseChallenge(JSON.stringify(input));
  if (!record) return { record: existing, accepted: false };
  storage.setItem(VERSE_CHALLENGE_STORAGE_KEY, JSON.stringify(record));
  return { record, accepted: true };
}
