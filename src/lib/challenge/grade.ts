import { pickWording } from "@/lib/game/wording";
import type { Question } from "@/lib/game/types";
import { isChallengeQuestion } from "./select";
import type { ChallengeAnswer, ChallengeAsk, ChallengeGrade } from "./types";

function nkjvRefs(question: Question): string[] {
  return question.teaching.verses
    .filter((verse) => verse.translation === "NKJV" && verse.ref.trim().length > 0)
    .map((verse) => verse.ref.trim());
}

/** One shared wording, so every player sees the same prompt. Age is not sent. */
export function toChallengeAsk(question: Question, index: number, total: number): ChallengeAsk {
  return {
    id: question.id,
    prompt: pickWording(question.prompt, "adult"),
    choices: question.choices.map((choice) => ({ id: choice.id, text: choice.text })),
    index,
    total,
    refs: nkjvRefs(question),
  };
}

/** Right or not, plus NKJV references. The correct choice text is not included. */
export function gradeChallengeChoice(question: Question, choiceId: string): ChallengeGrade | null {
  if (!question.choices.some((choice) => choice.id === choiceId)) return null;
  return {
    correct: choiceId === question.answer,
    refs: nkjvRefs(question),
  };
}

export function asksForIds(questions: readonly Question[], ids: readonly string[]): ChallengeAsk[] | null {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const asks: ChallengeAsk[] = [];
  for (const id of ids) {
    const question = byId.get(id);
    if (!question || !isChallengeQuestion(question)) return null;
    asks.push(toChallengeAsk(question, asks.length, ids.length));
  }
  return asks.map((ask, index) => ({ ...ask, index, total: asks.length }));
}

/**
 * Scores the stored order from the submitted choices.
 * A missing question, a repeated question, or an unknown choice is refused.
 */
export function regradeChallenge(
  questions: readonly Question[],
  questionIds: readonly string[],
  answers: readonly ChallengeAnswer[],
): { ok: true; correctFirstTry: number } | { ok: false; message: string } {
  const refused = { ok: false as const, message: "Finish each question before saving a score." };
  if (questionIds.length < 1 || questionIds.length > 10) return refused;
  const byId = new Map(questions.map((question) => [question.id, question]));
  const seen = new Set<string>();
  for (const id of questionIds) {
    if (seen.has(id) || !byId.has(id)) return refused;
    seen.add(id);
  }
  if (answers.length !== questionIds.length) return refused;
  const choices = new Map<string, string>();
  for (const answer of answers) {
    if (!answer || typeof answer.questionId !== "string" || typeof answer.choiceId !== "string") return refused;
    if (choices.has(answer.questionId)) return refused;
    choices.set(answer.questionId, answer.choiceId);
  }
  let correct = 0;
  for (const id of questionIds) {
    const choiceId = choices.get(id);
    const question = byId.get(id);
    if (!question || !choiceId) return refused;
    const graded = gradeChallengeChoice(question, choiceId);
    if (!graded) return refused;
    if (graded.correct) correct += 1;
  }
  return { ok: true, correctFirstTry: correct };
}
