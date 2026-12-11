import { validateUsername } from "@/lib/account/username";
import { MAX_ELAPSED_MS } from "./copy";
import type { ChallengeBoardEntry } from "./types";

const BOARD_AGES = new Set(["teen", "adult", "older"]);

export function publicUsername(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const parsed = validateUsername(value);
  return parsed.ok ? parsed.username : null;
}

/**
 * A score can be posted only for a signed-in player who is 13 or older
 * and already has a permanent username. Guests and children stay on the device.
 */
export function canPostChallengeScore(input: {
  under13: boolean;
  signedIn: boolean;
  username?: string | null;
}): boolean {
  if (input.under13 || !input.signedIn) return false;
  return publicUsername(input.username) != null;
}

export function scoreboardProfile(profile: {
  username?: unknown;
  age_group?: unknown;
} | null): { ok: true; username: string } | { ok: false; reason: "child" | "username" | "profile" } {
  // A missing row is not a bad name. The caller could not read profiles.
  if (!profile) return { ok: false, reason: "profile" };
  const age = typeof profile.age_group === "string" ? profile.age_group : "";
  if (age === "child" || !BOARD_AGES.has(age)) return { ok: false, reason: "child" };
  const username = publicUsername(profile.username);
  if (!username) return { ok: false, reason: "username" };
  return { ok: true, username };
}

export type SubmissionDecision =
  | { write: true; userId: string; username: string; correctFirstTry: number; elapsedMs: number }
  | { write: false; reason: "guest" | "child" | "username" | "profile" | "invalid" };

/**
 * Server gate for a scoreboard row.
 * The correct count is the regraded total. A client-supplied total is not accepted.
 * No email, birth date, or raw id is returned.
 */
export function submissionDecision(input: {
  accessToken: string | null;
  userId: string | null;
  profile: { username?: unknown; age_group?: unknown } | null;
  elapsedMs: number;
  gradedOk: boolean;
  correctFirstTry: number;
}): SubmissionDecision {
  if (!input.gradedOk || !isPlausibleElapsed(input.elapsedMs)) return { write: false, reason: "invalid" };
  if (!input.accessToken || !input.userId) return { write: false, reason: "guest" };
  const allowed = scoreboardProfile(input.profile);
  if (!allowed.ok) return { write: false, reason: allowed.reason };
  return {
    write: true,
    userId: input.userId,
    username: allowed.username,
    correctFirstTry: input.correctFirstTry,
    elapsedMs: input.elapsedMs,
  };
}

/** Higher score first. A faster finish breaks a tie. An earlier post breaks the rest. */
export function compareChallengeEntries(left: ChallengeBoardEntry, right: ChallengeBoardEntry): number {
  if (right.correctFirstTry !== left.correctFirstTry) return right.correctFirstTry - left.correctFirstTry;
  if (left.elapsedMs !== right.elapsedMs) return left.elapsedMs - right.elapsedMs;
  if (left.createdAt !== right.createdAt) return left.createdAt.localeCompare(right.createdAt);
  return left.username.localeCompare(right.username);
}

export function sortChallengeEntries(entries: readonly ChallengeBoardEntry[]): ChallengeBoardEntry[] {
  return entries.slice().sort(compareChallengeEntries);
}

export function formatElapsed(ms: number): string {
  const safe = Number.isFinite(ms) ? Math.max(0, Math.floor(ms)) : 0;
  const totalSeconds = Math.floor(safe / 1000);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  const clock = `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  if (hours > 0) return `${hours}h ${clock}`;
  return clock;
}

export function formatChallengeScore(correct: number, total: number, elapsedMs: number): string {
  const safeCorrect = Number.isFinite(correct) ? Math.max(0, Math.floor(correct)) : 0;
  const safeTotal = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0;
  return `${safeCorrect}/${safeTotal} · ${formatElapsed(elapsedMs)}`;
}

export function isPlausibleElapsed(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_ELAPSED_MS;
}

export function elapsedBetween(startedAt: number, finishedAt: number): number {
  if (!Number.isFinite(startedAt) || !Number.isFinite(finishedAt)) return 0;
  return Math.max(0, Math.min(MAX_ELAPSED_MS, Math.round(finishedAt - startedAt)));
}

/** Where a private result would sit. It is not inserted into the shared list. */
export function privatePlace(
  board: readonly ChallengeBoardEntry[],
  mine: { correctFirstTry: number; elapsedMs: number },
  createdAt: string,
): number {
  const row: ChallengeBoardEntry = {
    username: "",
    correctFirstTry: mine.correctFirstTry,
    questionCount: 0,
    elapsedMs: mine.elapsedMs,
    createdAt,
  };
  const sorted = sortChallengeEntries([...board, row]);
  const index = sorted.findIndex((entry) => entry.username === "" && entry.createdAt === createdAt);
  return index < 0 ? sorted.length : index + 1;
}

export function placeLine(place: number, boardCount: number): string {
  if (boardCount <= 0) return "Your score stays on this device.";
  if (place === 1) return "That would be first on this list.";
  if (place === 2) return "That would be second on this list.";
  if (place === 3) return "That would be third on this list.";
  return `That would be number ${place} on this list.`;
}

function integerIn(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) return null;
  return value;
}

/**
 * Rows already returned by group_challenge_board.
 * That function is the only place profile fields are read for the list.
 * A blank name cannot be shown; ineligible profiles are omitted in SQL, which the role test records.
 * The raw user id is not on these rows.
 */
export function entriesFromBoardRows(
  rows: readonly {
    username?: unknown;
    correct_first_try?: unknown;
    question_count?: unknown;
    elapsed_ms?: unknown;
    created_at?: unknown;
  }[],
): ChallengeBoardEntry[] {
  const board: ChallengeBoardEntry[] = [];
  for (const row of rows) {
    if (typeof row.username !== "string" || row.username.trim().length === 0) continue;
    const correct = integerIn(row.correct_first_try, 0, 10);
    const total = integerIn(row.question_count, 1, 10);
    const elapsed = integerIn(row.elapsed_ms, 0, MAX_ELAPSED_MS);
    const createdAt = typeof row.created_at === "string" ? row.created_at : "";
    if (correct == null || total == null || elapsed == null || correct > total || !createdAt) continue;
    board.push({
      username: row.username.trim(),
      correctFirstTry: correct,
      questionCount: total,
      elapsedMs: elapsed,
      createdAt,
    });
  }
  return sortChallengeEntries(board);
}

/**
 * Usernames only. Rows without a 13+ permanent username are dropped.
 * The raw user id is not copied onto the result.
 */
export function toPublicBoard(
  entries: readonly {
    user_id?: unknown;
    correct_first_try?: unknown;
    question_count?: unknown;
    elapsed_ms?: unknown;
    created_at?: unknown;
  }[],
  profiles: readonly { user_id?: unknown; username?: unknown; age_group?: unknown }[],
): ChallengeBoardEntry[] {
  const names = new Map<string, string>();
  for (const profile of profiles) {
    if (typeof profile.user_id !== "string") continue;
    const allowed = scoreboardProfile(profile);
    if (allowed.ok) names.set(profile.user_id, allowed.username);
  }
  const board: ChallengeBoardEntry[] = [];
  for (const entry of entries) {
    if (typeof entry.user_id !== "string") continue;
    const username = names.get(entry.user_id);
    if (!username) continue;
    const correct = integerIn(entry.correct_first_try, 0, 10);
    const total = integerIn(entry.question_count, 1, 10);
    const elapsed = integerIn(entry.elapsed_ms, 0, MAX_ELAPSED_MS);
    const createdAt = typeof entry.created_at === "string" ? entry.created_at : "";
    if (correct == null || total == null || elapsed == null || correct > total || !createdAt) continue;
    board.push({
      username,
      correctFirstTry: correct,
      questionCount: total,
      elapsedMs: elapsed,
      createdAt,
    });
  }
  return sortChallengeEntries(board);
}
