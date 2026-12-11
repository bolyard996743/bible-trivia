"use server";

import { loadCatalog } from "@/lib/content/load";
import { isPlausibleElapsed, scoreboardProfile, sortChallengeEntries, submissionDecision } from "@/lib/challenge/board";
import {
  CHALLENGE_MISSING,
  CHALLENGE_UNAVAILABLE,
  isChallengeCode,
} from "@/lib/challenge/copy";
import { asksForIds, gradeChallengeChoice, regradeChallenge } from "@/lib/challenge/grade";
import { CHALLENGE_PREVIEW_CODE, CHALLENGE_REPLAY_CODE, PREVIEW_BOARD, challengePreviewAllowed } from "@/lib/challenge/preview";
import { buildChallengeDraft, parseCreateInput } from "@/lib/challenge/select";
import {
  insertChallengeEntry,
  playedChallengeForUser,
  profileForScoreboard,
  readGroupChallenge,
  saveNewChallenge,
  userIdForToken,
} from "@/lib/challenge/store";
import type {
  ChallengeAnswer,
  ChallengeGrade,
  ChallengeOpenResult,
  ChallengePlayed,
  ChallengeSubmitResult,
  CreateChallengeResult,
} from "@/lib/challenge/types";

function previewCode(code: string): boolean {
  return challengePreviewAllowed() && (code === CHALLENGE_PREVIEW_CODE || code === CHALLENGE_REPLAY_CODE);
}

function previewOpen(code: string): ChallengeOpenResult {
  const replay = code === CHALLENGE_REPLAY_CODE;
  return {
    status: "ready",
    code,
    label: "Mixed Scripture",
    questionCount: 5,
    asks: [],
    board: sortChallengeEntries(PREVIEW_BOARD),
    played: { correctFirstTry: 4, questionCount: 5, elapsedMs: 134_000, username: replay ? null : "Caleb" },
    postedAs: replay ? null : "Caleb",
    boardFirst: !replay,
  };
}

export async function createChallengeAction(input: unknown): Promise<CreateChallengeResult> {
  const parsed = parseCreateInput(input);
  if (!parsed) return { ok: false, available: true, message: "Choose a round length and a set of questions." };
  const draft = buildChallengeDraft(loadCatalog().questions, parsed.source, parsed.length);
  if (!draft.ok) return { ok: false, available: true, message: draft.message };
  const saved = await saveNewChallenge(draft.draft);
  if (!saved.ok) return saved;
  return {
    ok: true,
    code: saved.code,
    questionCount: draft.draft.questionIds.length,
    label: draft.draft.sourceLabel,
    capped: draft.draft.capped,
  };
}

export async function openChallengeAction(code: string, accessToken?: string | null): Promise<ChallengeOpenResult> {
  if (!isChallengeCode(code)) return { status: "missing", message: CHALLENGE_MISSING };
  if (previewCode(code)) return previewOpen(code);
  const loaded = await readGroupChallenge(code);
  if (!loaded.available) return { status: "unavailable", message: CHALLENGE_UNAVAILABLE };
  if (!loaded.challenge) return { status: "missing", message: CHALLENGE_MISSING };
  const asks = asksForIds(loadCatalog().questions, loaded.challenge.questionIds);
  if (!asks || asks.length === 0) return { status: "missing", message: CHALLENGE_MISSING };
  let played: ChallengePlayed | null = null;
  if (accessToken) {
    const userId = await userIdForToken(accessToken);
    if (userId) {
      const entry = await playedChallengeForUser(loaded.challenge.id, userId);
      if (entry) {
        const profile = await profileForScoreboard(userId, accessToken);
        const allowed = scoreboardProfile(profile);
        played = { ...entry, username: allowed.ok ? allowed.username : null };
      }
    }
  }
  return {
    status: "ready",
    code,
    label: loaded.challenge.label,
    questionCount: asks.length,
    asks,
    board: loaded.board,
    played,
    boardFirst: false,
  };
}

export async function gradeChallengeAction(code: string, questionId: string, choiceId: string): Promise<ChallengeGrade | null> {
  if (!isChallengeCode(code) || typeof questionId !== "string" || typeof choiceId !== "string") return null;
  if (previewCode(code)) return null;
  const loaded = await readGroupChallenge(code);
  if (!loaded.available || !loaded.challenge) return null;
  if (!loaded.challenge.questionIds.includes(questionId)) return null;
  const question = loadCatalog().questions.find((item) => item.id === questionId);
  if (!question) return null;
  const graded = gradeChallengeChoice(question, choiceId);
  if (!graded) return null;
  return { correct: graded.correct, refs: graded.refs };
}

export async function submitChallengeAction(input: {
  code: string;
  answers: ChallengeAnswer[];
  elapsedMs: number;
  accessToken: string | null;
}): Promise<ChallengeSubmitResult> {
  const empty: ChallengeSubmitResult = { posted: false, reason: "invalid", correctFirstTry: null, board: [] };
  if (!input || !isChallengeCode(input.code) || !Array.isArray(input.answers)) return empty;
  if (previewCode(input.code)) {
    return { posted: false, reason: "unavailable", correctFirstTry: null, board: sortChallengeEntries(PREVIEW_BOARD) };
  }
  const loaded = await readGroupChallenge(input.code);
  if (!loaded.available) return { posted: false, reason: "unavailable", correctFirstTry: null, board: [] };
  if (!loaded.challenge) return { ...empty, reason: "invalid" };
  const graded = regradeChallenge(loadCatalog().questions, loaded.challenge.questionIds, input.answers);
  if (!graded.ok || !isPlausibleElapsed(input.elapsedMs)) {
    return {
      posted: false,
      reason: "invalid",
      correctFirstTry: graded.ok ? graded.correctFirstTry : null,
      board: loaded.board,
    };
  }
  if (!input.accessToken) {
    return { posted: false, reason: "guest", correctFirstTry: graded.correctFirstTry, board: loaded.board };
  }
  const userId = await userIdForToken(input.accessToken);
  const profile = userId ? await profileForScoreboard(userId, input.accessToken) : null;
  const decision = submissionDecision({
    accessToken: input.accessToken,
    userId,
    profile,
    elapsedMs: input.elapsedMs,
    gradedOk: true,
    correctFirstTry: graded.correctFirstTry,
  });
  if (!decision.write) {
    return {
      posted: false,
      reason: decision.reason,
      correctFirstTry: graded.correctFirstTry,
      board: loaded.board,
    };
  }
  const wrote = await insertChallengeEntry({
    challengeId: loaded.challenge.id,
    userId: decision.userId,
    correctFirstTry: decision.correctFirstTry,
    questionCount: loaded.challenge.questionIds.length,
    elapsedMs: decision.elapsedMs,
  });
  const again = await readGroupChallenge(input.code);
  const board = again.available && again.challenge ? again.board : loaded.board;
  if (wrote === "ok") {
    return { posted: true, reason: "posted", correctFirstTry: decision.correctFirstTry, board };
  }
  if (wrote === "duplicate") {
    return { posted: false, reason: "duplicate", correctFirstTry: decision.correctFirstTry, board };
  }
  if (wrote === "unavailable") {
    return { posted: false, reason: "unavailable", correctFirstTry: decision.correctFirstTry, board };
  }
  return { posted: false, reason: "invalid", correctFirstTry: decision.correctFirstTry, board };
}
