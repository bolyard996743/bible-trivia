import { isDayKey } from "@/lib/play/daily-streak";

/**
 * Consecutive Chicago days the Daily Verse Challenge was finished.
 * One missed day is covered by a grace day when one has not been used
 * in the last 7 days. A longer gap starts again at one, with no scolding.
 */
export type VerseStreakRecord = {
  lastCompletedOn: string;
  streak: number;
  best: number;
  /** Chicago day the automatic grace day was last used. Null until one is used. */
  lastGraceOn: string | null;
};

/** A new grace day opens once 7 calendar days have passed since the last one. */
export const VERSE_GRACE_DAYS = 7;

function cleanCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

/** Whole calendar days from `earlier` to `later`. Negative when `later` is first. */
export function daysBetween(earlier: string, later: string): number {
  if (!isDayKey(earlier) || !isDayKey(later)) return Number.NaN;
  const [startYear, startMonth, startDay] = earlier.split("-").map(Number);
  const [endYear, endMonth, endDay] = later.split("-").map(Number);
  const start = Date.UTC(startYear ?? 0, (startMonth ?? 1) - 1, startDay ?? 1);
  const end = Date.UTC(endYear ?? 0, (endMonth ?? 1) - 1, endDay ?? 1);
  return Math.round((end - start) / 86_400_000);
}

/** True when a single missed day can be covered on `today`. */
export function graceAvailable(lastGraceOn: string | null, today: string): boolean {
  if (!isDayKey(today)) return false;
  if (!lastGraceOn) return true;
  if (!isDayKey(lastGraceOn)) return false;
  const since = daysBetween(lastGraceOn, today);
  return Number.isFinite(since) && since >= VERSE_GRACE_DAYS;
}

export function normalizeVerseStreak(value: unknown): VerseStreakRecord | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as { lastCompletedOn?: unknown; streak?: unknown; best?: unknown; lastGraceOn?: unknown };
  const lastCompletedOn =
    typeof record.lastCompletedOn === "string" && isDayKey(record.lastCompletedOn) ? record.lastCompletedOn : null;
  if (!lastCompletedOn) return undefined;
  const streak = cleanCount(record.streak);
  if (streak <= 0) return undefined;
  const best = Math.max(streak, cleanCount(record.best));
  const lastGraceOn =
    typeof record.lastGraceOn === "string" && isDayKey(record.lastGraceOn) ? record.lastGraceOn : null;
  return { lastCompletedOn, streak, best, lastGraceOn };
}

/** Stored on an account. Dates and counts only. Never a question, answer, name, or email. */
export function verseStreakToJson(record: VerseStreakRecord | undefined): Record<string, unknown> {
  const clean = normalizeVerseStreak(record);
  if (!clean) return {};
  return {
    lastCompletedOn: clean.lastCompletedOn,
    streak: clean.streak,
    best: clean.best,
    lastGraceOn: clean.lastGraceOn,
  };
}

export function sameVerseStreak(left?: VerseStreakRecord, right?: VerseStreakRecord): boolean {
  if (!left && !right) return true;
  if (!left || !right) return false;
  return (
    left.lastCompletedOn === right.lastCompletedOn &&
    left.streak === right.streak &&
    left.best === right.best &&
    left.lastGraceOn === right.lastGraceOn
  );
}

function laterGrace(left: string | null, right: string | null): string | null {
  if (!left) return right;
  if (!right) return left;
  return left >= right ? left : right;
}

/**
 * Keep the later completion. The same day keeps the higher count.
 * The later grace day stays, so two devices do not grant a second grace day.
 */
export function mergeVerseStreaks(
  local?: VerseStreakRecord,
  remote?: VerseStreakRecord,
): VerseStreakRecord | undefined {
  const left = normalizeVerseStreak(local);
  const right = normalizeVerseStreak(remote);
  if (!left) return right;
  if (!right) return left;
  let base = left.lastCompletedOn >= right.lastCompletedOn ? left : right;
  if (left.lastCompletedOn === right.lastCompletedOn && right.streak > left.streak) base = right;
  return {
    lastCompletedOn: base.lastCompletedOn,
    streak: base.streak,
    best: Math.max(left.best, right.best, base.streak),
    lastGraceOn: laterGrace(left.lastGraceOn, right.lastGraceOn),
  };
}

/**
 * Count a finished Daily Verse Challenge.
 * The same Chicago day does not add another.
 * The next day adds one.
 * One missed day continues when a grace day is free, and that grace day is used.
 * Another missed day before 7 days have passed, or two or more missed days, starts again at one.
 */
export function applyVerseCompletion(
  current: VerseStreakRecord | undefined,
  today: string,
): VerseStreakRecord | undefined {
  if (!isDayKey(today)) return current;
  const prior = normalizeVerseStreak(current);
  if (!prior) return { lastCompletedOn: today, streak: 1, best: 1, lastGraceOn: null };
  if (prior.lastCompletedOn === today || today < prior.lastCompletedOn) {
    return current && sameVerseStreak(current, prior) ? current : prior;
  }

  const gap = daysBetween(prior.lastCompletedOn, today);
  if (!Number.isFinite(gap) || gap < 1) return prior;

  if (gap === 1) {
    const streak = prior.streak + 1;
    return { lastCompletedOn: today, streak, best: Math.max(prior.best, streak), lastGraceOn: prior.lastGraceOn };
  }

  if (gap === 2 && graceAvailable(prior.lastGraceOn, today)) {
    const streak = prior.streak + 1;
    return { lastCompletedOn: today, streak, best: Math.max(prior.best, streak), lastGraceOn: today };
  }

  return { lastCompletedOn: today, streak: 1, best: Math.max(prior.best, 1), lastGraceOn: prior.lastGraceOn };
}

/**
 * The count to show while the run is still open.
 * Today or yesterday stays visible.
 * A single missed day stays visible when a grace day can still cover it.
 * Anything quieter is hidden. Zero is not announced.
 */
export function visibleVerseStreak(record: VerseStreakRecord | undefined, today: string): number {
  const clean = normalizeVerseStreak(record);
  if (!clean || !isDayKey(today)) return 0;
  const gap = daysBetween(clean.lastCompletedOn, today);
  if (!Number.isFinite(gap) || gap < 0) return 0;
  if (gap === 0 || gap === 1) return clean.streak;
  if (gap === 2 && graceAvailable(clean.lastGraceOn, today)) return clean.streak;
  return 0;
}

/** Calm label. Nothing at zero, so a quiet day is simply not announced. */
export function verseStreakLabel(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  const days = Math.floor(count);
  return days === 1 ? "1 day in a row" : `${days} days in a row`;
}
