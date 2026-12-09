import { stageRank } from "@/lib/curriculum";
import { devotionDayIndex } from "@/lib/devotion/date";
import { orderCycle } from "@/lib/devotion/cycle-order";
import type { GameProgress } from "./types";
import { KNOWLEDGE_PATH, type AgeGroup, type KnowledgeStage, type Question } from "./types";
import { knowledgePath, type KnowledgePathFile } from "./path";
import { stageForQuestion } from "./question-stage";
import { textContainsChoice } from "./reveal";
import { recordVerseChallengeAttempt, type VerseChallengeRecord } from "./verse-challenge-store";
import { pickWording } from "./wording";

export type VerseAsk = {
  id: string;
  prompt: string;
  choices: { id: string; text: string }[];
  /** NKJV references for this question. The choice text is not included. */
  refs: string[];
};

export type VerseGrade = {
  correct: boolean;
  refs: string[];
  explanation: string;
};

const REVEAL_PHRASES = [/correct answer/i, /the answer is (?!(?:at|in|right after)\b)/i];

type ChallengeBucket = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

/** Missing progress uses the first stage on the path. */
export function reachedStage(stage: string | null | undefined): KnowledgeStage {
  if (stage && (KNOWLEDGE_PATH as readonly string[]).includes(stage)) return stage as KnowledgeStage;
  return KNOWLEDGE_PATH[0] ?? "Seed";
}

function isPlayable(question: Question): boolean {
  if (question.choices.length < 2) return false;
  return question.teaching.verses.some((verse) => verse.translation === "NKJV" && verse.ref.trim().length > 0);
}

/** Approved questions win when this stage has any. Otherwise the authored questions already in content/ fill the card. */
function preferApproved(questions: readonly Question[]): Question[] {
  const approved = questions.filter((question) => question.review.status === "approved");
  return approved.length > 0 ? approved : questions.slice();
}

function byId(questions: readonly Question[]): Question[] {
  return questions.slice().sort((left, right) => left.id.localeCompare(right.id));
}

/**
 * Questions for the player's highest reached stage.
 * An empty stage falls back to the union of reached stages, then the first stage.
 */
export function verseChallengePool(
  questions: readonly Question[],
  stage: string | null | undefined,
  path: KnowledgePathFile = knowledgePath,
): Question[] {
  const source = questions.filter(isPlayable);
  const reached = reachedStage(stage);
  const rank = stageRank(reached);
  const exact = source.filter((question) => stageForQuestion(question, path) === reached);
  if (exact.length > 0) return byId(preferApproved(exact));
  const union = source.filter((question) => stageRank(stageForQuestion(question, path)) <= rank);
  if (union.length > 0) return byId(preferApproved(union));
  if (reached !== "Seed") {
    const first = source.filter((question) => stageForQuestion(question, path) === "Seed");
    if (first.length > 0) return byId(preferApproved(first));
  }
  return byId(preferApproved(source));
}

function questionOnDay(pool: readonly Question[], date: Date): Question | null {
  if (pool.length === 0) return null;
  const dayIndex = devotionDayIndex(date);
  const cycle = Math.floor(dayIndex / pool.length);
  const position = dayIndex - cycle * pool.length;
  const ordered = orderCycle(pool, cycle, (left, right) => left.id === right.id);
  return ordered[position] ?? null;
}

/** The same Chicago date and the same reached stage always return the same question. */
export function selectVerseChallenge(
  questions: readonly Question[],
  stage: string | null | undefined,
  date: Date,
  path: KnowledgePathFile = knowledgePath,
): Question | null {
  return questionOnDay(verseChallengePool(questions, stage, path), date);
}

function nkjvRefs(question: Question): string[] {
  return question.teaching.verses
    .filter((verse) => verse.translation === "NKJV")
    .map((verse) => verse.ref.trim())
    .filter((ref) => ref.length > 0);
}

/** Prompt, choices, and verse references. The answer id and verse wording are not included. */
export function toVerseAsk(question: Question, age: AgeGroup): VerseAsk {
  return {
    id: question.id,
    prompt: pickWording(question.prompt, age),
    choices: question.choices.map((choice) => ({ id: choice.id, text: choice.text })),
    refs: nkjvRefs(question),
  };
}

/** Right or not, verse references, and the explanation. The correct choice text is not included. */
export function gradeVerseChoice(question: Question, choiceId: string, age: AgeGroup): VerseGrade {
  const correct = question.choices.find((choice) => choice.id === question.answer);
  let explanation = pickWording(question.teaching.explanation, age);
  if (correct && textContainsChoice(explanation, correct.text)) explanation = "";
  if (REVEAL_PHRASES.some((phrase) => phrase.test(explanation))) explanation = "";
  return {
    correct: choiceId === question.answer,
    refs: nkjvRefs(question),
    explanation,
  };
}

/**
 * Records today's attempt on the device.
 * Points, badges, mastery, stage, and the 24-hour lock stay as they were.
 */
export function finishVerseChallenge<T extends GameProgress>(
  progress: T,
  storage: ChallengeBucket,
  input: VerseChallengeRecord,
): { progress: T; record: VerseChallengeRecord | null; accepted: boolean } {
  const saved = recordVerseChallengeAttempt(storage, input);
  return { progress, record: saved.record, accepted: saved.accepted };
}
