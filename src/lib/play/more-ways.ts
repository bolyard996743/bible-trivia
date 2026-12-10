import { CANONICAL_BOOKS, stageRank, topicLabel } from "@/lib/curriculum";
import type { GameProgress, KnowledgeStage, Question } from "@/lib/game/types";

/** A book or topic round stays short. Review and lightning use their own stops. */
export const FOCUS_ROUND_SIZE = 5;

/** Optional quick play. A miss here does not change the path streak. */
export const LIGHTNING_SECONDS = 60;

export const REVIEW_EMPTY =
  "Nothing is waiting here yet. When a question needs another look, you can practice it in this quiet spot. You are doing well.";

export const REVIEW_NOTE = "These are questions to look at again. Take your time.";

export const REVIEW_DONE = "You looked again at each question that was waiting. That is a gentle way to learn.";

export const PICKER_TITLE = "Choose a book or a topic";

export const PICKER_NOTE = "Play a short round on one part of Scripture.";

export const ROUND_DONE = "You finished this round. You can pick another book or topic, or head back whenever you like.";

export const LIGHTNING_TITLE = "Lightning round";

export const LIGHTNING_NOTE = "Optional. Sixty seconds, just for fun. Your streak stays as it is.";

export const LIGHTNING_EMPTY = "There isn't a lightning question ready yet. You can try regular play whenever you like.";

/** Questions this player has missed at least once, in a stable order. */
export function missedQuestions(questions: readonly Question[], progress: GameProgress): Question[] {
  const missed = new Set(
    Object.entries(progress.missCounts ?? {})
      .filter(([, count]) => count > 0)
      .map(([id]) => id),
  );
  return questions.filter((question) => missed.has(question.id)).sort((a, b) => a.id.localeCompare(b.id));
}

/** Books that have at least one question, in Bible order. */
export function catalogBooks(questions: readonly Question[]): string[] {
  const names = new Set(questions.map((question) => question.book));
  const known = CANONICAL_BOOKS.filter((book) => names.has(book));
  const knownNames = new Set<string>(known);
  const extra = [...names].filter((book) => !knownNames.has(book)).sort((a, b) => a.localeCompare(b));
  return [...known, ...extra];
}

export type TopicChoice = {
  id: string;
  label: string;
};

/** Topics that have at least one question, by their reader-facing name. */
export function catalogTopics(questions: readonly Question[]): TopicChoice[] {
  const ids = new Set(questions.flatMap((question) => question.topics));
  return [...ids]
    .map((id) => ({ id, label: topicLabel(id) }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}

export function questionsForBook(questions: readonly Question[], book: string, limit = FOCUS_ROUND_SIZE): Question[] {
  return questions
    .filter((question) => question.book === book)
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, limit);
}

export function questionsForTopic(questions: readonly Question[], topic: string, limit = FOCUS_ROUND_SIZE): Question[] {
  return questions
    .filter((question) => question.topics.includes(topic))
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, limit);
}

/**
 * A short sprint from questions already on this player's stage.
 * Later stages stay out of the draw, and the screen never names them.
 */
export function lightningQuestions(
  questions: readonly Question[],
  stage: KnowledgeStage | undefined,
  limit = 12,
): Question[] {
  const rank = stageRank(stage ?? "Seed");
  return questions
    .filter((question) => stageRank(question.stage ?? "Seed") <= rank)
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** Calm close for the optional round. A miss is not counted out loud. */
export function lightningSummary(known: number, tried: number): string {
  if (tried <= 0) {
    return "Time is up. You stepped in, and that is enough. This round is optional, and your path is unchanged.";
  }
  if (known <= 0) {
    return "Time is up. Thank you for playing. This round is optional, and your streak stays as it was.";
  }
  const noun = known === 1 ? "one question" : `${known} questions`;
  return `Time is up. You knew ${noun} right away. This round is optional, and your streak stays as it was.`;
}
