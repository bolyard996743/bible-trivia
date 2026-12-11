import { isChallengeCode } from "./copy";
import type { ChallengePlayed } from "./types";
import type { LocalBucket } from "@/lib/storage";

const KEY = "bible-trivia-challenge-results";
const MAX_CODES = 30;

function browserStorage(): LocalBucket | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function played(value: unknown): ChallengePlayed | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<ChallengePlayed>;
  if (typeof row.correctFirstTry !== "number" || typeof row.questionCount !== "number" || typeof row.elapsedMs !== "number") {
    return null;
  }
  if (!Number.isInteger(row.correctFirstTry) || !Number.isInteger(row.questionCount) || !Number.isInteger(row.elapsedMs)) {
    return null;
  }
  if (row.correctFirstTry < 0 || row.questionCount < 1 || row.correctFirstTry > row.questionCount || row.elapsedMs < 0) {
    return null;
  }
  return {
    correctFirstTry: row.correctFirstTry,
    questionCount: row.questionCount,
    elapsedMs: row.elapsedMs,
  };
}

function readMap(storage: LocalBucket): Record<string, ChallengePlayed> {
  let raw: string | null = null;
  try {
    raw = storage.getItem(KEY);
  } catch {
    return {};
  }
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const map: Record<string, ChallengePlayed> = {};
    for (const [code, value] of Object.entries(parsed)) {
      if (!isChallengeCode(code)) continue;
      const row = played(value);
      if (row) map[code] = row;
    }
    return map;
  } catch {
    return {};
  }
}

/** A guest or under-13 result on this device. No username, email, or account id. */
export function readLocalChallengeResult(code: string, storage: LocalBucket | null = browserStorage()): ChallengePlayed | null {
  if (!storage || !isChallengeCode(code)) return null;
  return readMap(storage)[code] ?? null;
}

export function writeLocalChallengeResult(
  code: string,
  result: ChallengePlayed,
  storage: LocalBucket | null = browserStorage(),
): void {
  if (!storage || !isChallengeCode(code)) return;
  const row = played(result);
  if (!row) return;
  const map = readMap(storage);
  map[code] = row;
  const codes = Object.keys(map);
  if (codes.length > MAX_CODES) {
    for (const extra of codes.slice(0, codes.length - MAX_CODES)) delete map[extra];
  }
  try {
    storage.setItem?.(KEY, JSON.stringify(map));
  } catch {
    // A blocked write still shows the score for this visit.
  }
}
