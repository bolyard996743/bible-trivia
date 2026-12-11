import type { ChallengeBoardEntry } from "./types";

/** Local screenshot code. It is not a live challenge. */
export const CHALLENGE_PREVIEW_CODE = "family01";
/** Local screenshot of a saved result. It is not a live challenge. */
export const CHALLENGE_REPLAY_CODE = "replay01";

/**
 * Sample scores for a localhost screenshot.
 * The same rows are what the scoreboard sort test ranks.
 * Hannah 5/5 is first. Caleb's 2m 14s beats Ezra's later 2m 14s, and both beat Ruth's 3m 00s.
 */
export const PREVIEW_BOARD: ChallengeBoardEntry[] = [
  {
    username: "Ruth",
    correctFirstTry: 4,
    questionCount: 5,
    elapsedMs: 180_000,
    createdAt: "2026-12-10T15:01:00.000Z",
  },
  {
    username: "Hannah",
    correctFirstTry: 5,
    questionCount: 5,
    elapsedMs: 100_000,
    createdAt: "2026-12-10T15:04:00.000Z",
  },
  {
    username: "Ezra",
    correctFirstTry: 4,
    questionCount: 5,
    elapsedMs: 134_000,
    createdAt: "2026-12-10T15:05:00.000Z",
  },
  {
    username: "Caleb",
    correctFirstTry: 4,
    questionCount: 5,
    elapsedMs: 134_000,
    createdAt: "2026-12-10T15:03:00.000Z",
  },
];

/** Local screenshot data only. Production and Vercel never take this path. */
export function challengePreviewAllowed(): boolean {
  if (process.env.CHALLENGE_SCREENSHOT_FIXTURES !== "1") return false;
  if (process.env.VERCEL) return false;
  if (process.env.NODE_ENV === "production") return false;
  return true;
}
