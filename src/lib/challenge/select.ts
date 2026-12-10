import { topicLabel } from "@/lib/curriculum";
import { questionsForBadgeRun } from "@/lib/game/badges";
import { findPathBadge, knowledgePath, type KnowledgePathFile } from "@/lib/game/path";
import type { Question } from "@/lib/game/types";
import { catalogBooks, catalogTopics, questionsForBook, questionsForTopic } from "@/lib/play/more-ways";
import {
  BADGE_OR_PASSAGE_LABEL,
  CHALLENGE_EMPTY_CHOICE,
  MIXED_SCRIPTURE_LABEL,
  cappedQuestionCount,
  isChallengeLength,
  parseChallengeLength,
} from "./copy";
import type { ChallengeDraft, ChallengeLength, ChallengePickerOptions, ChallengeSourceType } from "./types";

export type ChallengeSource =
  | { type: "mixed" }
  | { type: "book"; book: string }
  | { type: "topic"; topic: string }
  | { type: "badge"; badgeId: string };

export function isChallengeQuestion(question: Question): boolean {
  if (question.type !== "multiple_choice" && question.type !== "true_false") return false;
  if (question.choices.length < 2) return false;
  if (!question.choices.some((choice) => choice.id === question.answer)) return false;
  return question.teaching.verses.some((verse) => verse.translation === "NKJV" && verse.ref.trim().length > 0);
}

export function shuffleQuestions<T>(items: readonly T[], random: () => number): T[] {
  const next = items.slice();
  for (let index = next.length - 1; index > 0; index -= 1) {
    const drawn = random();
    const unit = Number.isFinite(drawn) ? Math.max(0, drawn) : 0;
    const swap = Math.min(index, Math.floor(unit * (index + 1)));
    const current = next[index] as T;
    next[index] = next[swap] as T;
    next[swap] = current;
  }
  return next;
}

function passageLabel(questions: readonly Question[]): string {
  const sections: string[] = [];
  for (const question of questions) {
    const section = question.section.trim();
    if (section && !sections.includes(section)) sections.push(section);
  }
  if (sections.length === 0) return "Scripture";
  if (sections.length === 1) return sections[0] ?? "Scripture";
  if (sections.length === 2) return `${sections[0]} and ${sections[1]}`;
  return `${sections[0]} · ${sections.length} passages`;
}

function cleanLabel(value: string): string {
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}

/** Books, topics, and badge passages. Question wording stays on the server. */
export function challengePickerOptions(
  questions: readonly Question[],
  path: KnowledgePathFile = knowledgePath,
): ChallengePickerOptions {
  const playable = questions.filter(isChallengeQuestion);
  const books = catalogBooks(playable).map((book) => ({
    id: book,
    label: book,
    available: playable.filter((question) => question.book === book).length,
  }));
  const topics = catalogTopics(playable).map((topic) => ({
    id: topic.id,
    label: topic.label,
    available: playable.filter((question) => question.topics.includes(topic.id)).length,
  }));
  const byId = new Map(playable.map((question) => [question.id, question]));
  const badges = path.stages.flatMap((stage) =>
    stage.badges.flatMap((badge) => {
      const owned = badge.questionIds
        .map((id) => byId.get(id))
        .filter((question): question is Question => Boolean(question));
      if (owned.length === 0) return [];
      return [
        {
          id: badge.id,
          label: badge.name,
          section: passageLabel(owned),
          available: owned.length,
        },
      ];
    }),
  );
  badges.sort((left, right) => left.label.localeCompare(right.label) || left.section.localeCompare(right.section) || left.id.localeCompare(right.id));
  return { mixedAvailable: playable.length, books, topics, badges };
}

export function parseCreateInput(value: unknown): { source: ChallengeSource; length: ChallengeLength } | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as {
    source?: unknown;
    length?: unknown;
    book?: unknown;
    topic?: unknown;
    badgeId?: unknown;
  };
  const length = parseChallengeLength(raw.length);
  if (!length || !isChallengeLength(length)) return null;
  if (raw.source === "mixed") return { source: { type: "mixed" }, length };
  if (raw.source === "book" && typeof raw.book === "string" && raw.book.trim()) {
    return { source: { type: "book", book: raw.book.trim().slice(0, 80) }, length };
  }
  if (raw.source === "topic" && typeof raw.topic === "string" && raw.topic.trim()) {
    return { source: { type: "topic", topic: raw.topic.trim().slice(0, 80) }, length };
  }
  if (raw.source === "badge" && typeof raw.badgeId === "string" && raw.badgeId.trim()) {
    return { source: { type: "badge", badgeId: raw.badgeId.trim().slice(0, 80) }, length };
  }
  return null;
}

export function buildChallengeDraft(
  questions: readonly Question[],
  source: ChallengeSource,
  requested: ChallengeLength,
  random: () => number = Math.random,
  path: KnowledgePathFile = knowledgePath,
): { ok: true; draft: ChallengeDraft } | { ok: false; message: string } {
  const playable = questions.filter(isChallengeQuestion);
  let pool: Question[] = [];
  let sourceType: ChallengeSourceType = source.type;
  let sourceKey: string | null = null;
  let sourceLabel = MIXED_SCRIPTURE_LABEL;

  if (source.type === "mixed") {
    pool = shuffleQuestions(playable, random);
    sourceType = "mixed";
    sourceLabel = MIXED_SCRIPTURE_LABEL;
  } else if (source.type === "book") {
    const book = source.book.trim();
    pool = questionsForBook(playable, book, Number.MAX_SAFE_INTEGER);
    sourceType = "book";
    sourceKey = book;
    sourceLabel = book;
  } else if (source.type === "topic") {
    const topic = source.topic.trim();
    pool = questionsForTopic(playable, topic, Number.MAX_SAFE_INTEGER);
    sourceType = "topic";
    sourceKey = topic;
    sourceLabel = catalogTopics(playable).find((item) => item.id === topic)?.label ?? topicLabel(topic);
  } else {
    const badge = findPathBadge(source.badgeId, path);
    if (!badge) return { ok: false, message: CHALLENGE_EMPTY_CHOICE };
    pool = questionsForBadgeRun(playable, badge).filter(isChallengeQuestion);
    sourceType = "badge";
    sourceKey = badge.id;
    const section = passageLabel(pool);
    sourceLabel = section && section !== badge.name ? `${badge.name} · ${section}` : badge.name || BADGE_OR_PASSAGE_LABEL;
  }

  const count = cappedQuestionCount(pool.length, requested);
  if (count <= 0 || !sourceLabel.trim() || sourceLabel.includes("@")) {
    return { ok: false, message: CHALLENGE_EMPTY_CHOICE };
  }
  const ids = pool.slice(0, count).map((question) => question.id);
  if (new Set(ids).size !== ids.length) return { ok: false, message: CHALLENGE_EMPTY_CHOICE };
  return {
    ok: true,
    draft: {
      sourceType,
      sourceKey,
      sourceLabel: cleanLabel(sourceLabel),
      questionIds: ids,
      requested,
      capped: count < requested,
    },
  };
}
