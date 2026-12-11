import "server-only";
import { randomInt } from "node:crypto";
import { getServiceRoleClient } from "@/lib/account/service-role";
import { getUserClient } from "@/lib/account/user-client";
import { schemaMissing } from "@/lib/devotion/comment-http";
import { toPublicBoard } from "./board";
import { CHALLENGE_SAVE_FAILED, CHALLENGE_UNAVAILABLE, createChallengeCode } from "./copy";
import type { ChallengeBoardEntry, ChallengeDraft } from "./types";

export const PROFILE_BOARD_COLUMNS = "username, age_group";
export const ENTRY_WRITE_FIELDS = ["challenge_id", "user_id", "correct_first_try", "question_count", "elapsed_ms"] as const;

type WriteError = { code?: string; message?: string } | null;

export function writeFailure(error: WriteError): "duplicate" | "unavailable" | "rejected" {
  if (schemaMissing(error)) return "unavailable";
  if (error?.code === "23505") return "duplicate";
  return "rejected";
}

export type StoredChallenge = {
  id: string;
  code: string;
  label: string;
  questionIds: string[];
};

function asChallenge(row: unknown): StoredChallenge | null {
  if (!row || typeof row !== "object") return null;
  const value = row as Record<string, unknown>;
  if (typeof value.id !== "string" || typeof value.code !== "string") return null;
  if (typeof value.source_label !== "string" || !value.source_label.trim() || value.source_label.includes("@")) return null;
  if (!Array.isArray(value.question_ids) || value.question_ids.some((id) => typeof id !== "string")) return null;
  return {
    id: value.id,
    code: value.code,
    label: value.source_label.trim(),
    questionIds: value.question_ids as string[],
  };
}

function randomUnit(): number {
  return randomInt(0, 0x1_0000_0000) / 0x1_0000_0000;
}

export async function saveNewChallenge(
  draft: ChallengeDraft,
): Promise<{ ok: true; code: string } | { ok: false; available: boolean; message: string }> {
  const client = getServiceRoleClient();
  if (!client) return { ok: false, available: false, message: CHALLENGE_UNAVAILABLE };
  if (draft.questionIds.length < 1 || draft.questionIds.length > 10) {
    return { ok: false, available: true, message: CHALLENGE_SAVE_FAILED };
  }
  if (new Set(draft.questionIds).size !== draft.questionIds.length) {
    return { ok: false, available: true, message: CHALLENGE_SAVE_FAILED };
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = createChallengeCode(randomUnit);
    const inserted = await client.from("group_challenges").insert({
      code,
      source_type: draft.sourceType,
      source_label: draft.sourceLabel,
      source_key: draft.sourceKey,
      question_count: draft.questionIds.length,
      question_ids: draft.questionIds,
    });
    if (!inserted.error) return { ok: true, code };
    const failure = writeFailure(inserted.error);
    if (failure === "duplicate") continue;
    if (failure === "unavailable") return { ok: false, available: false, message: CHALLENGE_UNAVAILABLE };
    return { ok: false, available: true, message: CHALLENGE_SAVE_FAILED };
  }
  return { ok: false, available: true, message: CHALLENGE_SAVE_FAILED };
}

export async function readGroupChallenge(code: string): Promise<
  | { available: false }
  | { available: true; challenge: null }
  | { available: true; challenge: StoredChallenge; board: ChallengeBoardEntry[] }
> {
  const client = getServiceRoleClient();
  if (!client) return { available: false };
  const loaded = await client
    .from("group_challenges")
    .select("id, code, source_label, question_ids")
    .eq("code", code)
    .maybeSingle();
  if (schemaMissing(loaded.error)) return { available: false };
  if (loaded.error) return { available: false };
  const challenge = asChallenge(loaded.data);
  if (!challenge) return { available: true, challenge: null };
  const entries = await client
    .from("group_challenge_entries")
    .select("user_id, correct_first_try, question_count, elapsed_ms, created_at")
    .eq("challenge_id", challenge.id);
  if (schemaMissing(entries.error) || entries.error || !Array.isArray(entries.data)) {
    return { available: true, challenge, board: [] };
  }
  const userIds = [
    ...new Set(
      entries.data.flatMap((row) => {
        const id = row && typeof row === "object" ? (row as { user_id?: unknown }).user_id : null;
        return typeof id === "string" ? [id] : [];
      }),
    ),
  ];
  if (userIds.length === 0) return { available: true, challenge, board: [] };
  const profiles = await client.from("profiles").select(`user_id, ${PROFILE_BOARD_COLUMNS}`).in("user_id", userIds);
  if (profiles.error || !Array.isArray(profiles.data)) return { available: true, challenge, board: [] };
  return {
    available: true,
    challenge,
    board: toPublicBoard(entries.data, profiles.data),
  };
}

export async function userIdForToken(token: string): Promise<string | null> {
  const client = getUserClient(token);
  if (!client) return null;
  const result = await client.auth.getUser(token);
  if (result.error || !result.data.user?.id) return null;
  return result.data.user.id;
}

/**
 * Read this player's own profile as `authenticated`.
 * `profiles` is granted to `authenticated` only (see the accounts migration).
 * The service role can read group challenges, but that key is not granted
 * SELECT on profiles, so a service-role read comes back empty and used to
 * be reported as a bad username.
 */
export async function profileForScoreboard(
  userId: string,
  accessToken: string,
): Promise<{ username?: unknown; age_group?: unknown } | null> {
  const client = getUserClient(accessToken);
  if (!client || !accessToken.trim()) return null;
  const profile = await client.from("profiles").select(PROFILE_BOARD_COLUMNS).eq("user_id", userId).maybeSingle();
  if (profile.error || !profile.data) return null;
  return profile.data;
}

/** This player's score only. The user id is not returned. */
export async function playedChallengeForUser(
  challengeId: string,
  userId: string,
): Promise<{ correctFirstTry: number; questionCount: number; elapsedMs: number } | null> {
  const client = getServiceRoleClient();
  if (!client) return null;
  const row = await client
    .from("group_challenge_entries")
    .select("correct_first_try, question_count, elapsed_ms")
    .eq("challenge_id", challengeId)
    .eq("user_id", userId)
    .maybeSingle();
  if (row.error || !row.data) return null;
  const data = row.data as { correct_first_try?: unknown; question_count?: unknown; elapsed_ms?: unknown };
  const correct = data.correct_first_try;
  const total = data.question_count;
  const elapsed = data.elapsed_ms;
  if (typeof correct !== "number" || typeof total !== "number" || typeof elapsed !== "number") return null;
  if (!Number.isInteger(correct) || !Number.isInteger(total) || !Number.isInteger(elapsed)) return null;
  if (correct < 0 || total < 1 || correct > total || elapsed < 0) return null;
  return { correctFirstTry: correct, questionCount: total, elapsedMs: elapsed };
}

export async function insertChallengeEntry(input: {
  challengeId: string;
  userId: string;
  correctFirstTry: number;
  questionCount: number;
  elapsedMs: number;
}): Promise<"ok" | "duplicate" | "unavailable" | "rejected"> {
  const client = getServiceRoleClient();
  if (!client) return "unavailable";
  const row = {
    challenge_id: input.challengeId,
    user_id: input.userId,
    correct_first_try: input.correctFirstTry,
    question_count: input.questionCount,
    elapsed_ms: input.elapsedMs,
  };
  const inserted = await client.from("group_challenge_entries").insert(row);
  if (!inserted.error) return "ok";
  return writeFailure(inserted.error);
}
