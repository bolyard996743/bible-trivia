"use server";

import { loadCatalog } from "@/lib/content/load";
import {
  gradeVerseChoice,
  selectVerseChallenge,
  toVerseAsk,
  type VerseAsk,
  type VerseGrade,
} from "@/lib/game/verse-challenge";
import { AGE_GROUPS, type AgeGroup } from "@/lib/game/types";

export type VerseOpenResponse = { status: "ready"; ask: VerseAsk } | { status: "none" };

/** Today's question for this reached stage. No answer id is returned. */
export async function openVerseChallengeAction(
  stage: string | null,
  ageGroup: AgeGroup,
): Promise<VerseOpenResponse> {
  if (!AGE_GROUPS.includes(ageGroup)) return { status: "none" };
  const question = selectVerseChallenge(loadCatalog().questions, stage, new Date());
  if (!question) return { status: "none" };
  return { status: "ready", ask: toVerseAsk(question, ageGroup) };
}

/**
 * Grades the question this stage is served today.
 * A different question id is refused. The result is right-or-not, verse references, and the explanation.
 */
export async function gradeVerseChallengeAction(
  stage: string | null,
  ageGroup: AgeGroup,
  questionId: string,
  choiceId: string,
): Promise<VerseGrade | null> {
  if (!AGE_GROUPS.includes(ageGroup)) return null;
  if (typeof questionId !== "string" || typeof choiceId !== "string") return null;
  const question = selectVerseChallenge(loadCatalog().questions, stage, new Date());
  if (!question || question.id !== questionId) return null;
  if (!question.choices.some((choice) => choice.id === choiceId)) return null;
  return gradeVerseChoice(question, choiceId, ageGroup);
}
