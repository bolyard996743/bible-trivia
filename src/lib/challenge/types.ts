export const CHALLENGE_LENGTHS = [5, 10] as const;
export type ChallengeLength = (typeof CHALLENGE_LENGTHS)[number];

export type ChallengeSourceType = "mixed" | "book" | "topic" | "badge";

export type ChallengePickerChoice = {
  id: string;
  label: string;
  section?: string;
  available: number;
};

export type ChallengePickerOptions = {
  mixedAvailable: number;
  books: ChallengePickerChoice[];
  topics: ChallengePickerChoice[];
  badges: ChallengePickerChoice[];
};

export type CreateChallengeInput =
  | { source: "mixed"; length: ChallengeLength }
  | { source: "book"; book: string; length: ChallengeLength }
  | { source: "topic"; topic: string; length: ChallengeLength }
  | { source: "badge"; badgeId: string; length: ChallengeLength };

export type ChallengeDraft = {
  sourceType: ChallengeSourceType;
  sourceKey: string | null;
  sourceLabel: string;
  questionIds: string[];
  requested: ChallengeLength;
  capped: boolean;
};

export type ChallengeAsk = {
  id: string;
  prompt: string;
  choices: { id: string; text: string }[];
  index: number;
  total: number;
  /** NKJV references to prefetch. Not shown until a miss, and never the correct choice. */
  refs: string[];
};

export type ChallengeGrade = {
  correct: boolean;
  refs: string[];
};

export type ChallengeAnswer = {
  questionId: string;
  choiceId: string;
};

export type ChallengeBoardEntry = {
  username: string;
  correctFirstTry: number;
  questionCount: number;
  elapsedMs: number;
  createdAt: string;
};

export type ChallengePlayed = {
  correctFirstTry: number;
  questionCount: number;
  elapsedMs: number;
  /** Public name for “Your score is on the list as …”. Absent when the profile could not be read. */
  username?: string | null;
};

export type ChallengeOpenResult =
  | {
      status: "ready";
      code: string;
      label: string;
      questionCount: number;
      asks: ChallengeAsk[];
      board: ChallengeBoardEntry[];
      /** This player's saved score, without a user id. Null when they have not posted. */
      played: ChallengePlayed | null;
      /** Local preview only. A normal link does not set this. */
      postedAs?: string | null;
      /** Local preview opens on the scoreboard. A normal link starts at question 1. */
      boardFirst: boolean;
    }
  | { status: "missing"; message: string }
  | { status: "unavailable"; message: string };

export type ChallengeSubmitResult = {
  posted: boolean;
  reason: "posted" | "guest" | "child" | "username" | "profile" | "duplicate" | "unavailable" | "invalid";
  correctFirstTry: number | null;
  board: ChallengeBoardEntry[];
};

export type CreateChallengeResult =
  | { ok: true; code: string; questionCount: number; label: string; capped: boolean }
  | { ok: false; available: boolean; message: string };
