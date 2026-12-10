import { SHARE_SITE_URL } from "@/lib/share/result-share";
import { CHALLENGE_LENGTHS, type ChallengeLength } from "./types";

export const GROUP_CHALLENGE_LABEL = "Group challenge";
export const MIXED_SCRIPTURE_LABEL = "Mixed Scripture";
export const BOOK_OR_TOPIC_LABEL = "Book or topic";
export const BADGE_OR_PASSAGE_LABEL = "Badge or passage";

export const CHALLENGE_INTRO =
  "Share one set of questions with a friend or a small group. Everyone who opens the link answers the same questions, in the same order.";

export const MIXED_NOTE = "A random mix from across the Bible.";
export const BOOK_NOTE = "One book or one topic.";
export const BADGE_NOTE = "A passage a small group is studying.";

export const CHALLENGE_UNAVAILABLE =
  "Group challenges aren't ready on this copy yet. You can keep playing from the Play page.";

export const CHALLENGE_MISSING = "That challenge link isn't here. You can create a new one.";

export const CHALLENGE_EMPTY_CHOICE = "There isn't a question ready for that choice yet.";

export const CHALLENGE_SAVE_FAILED = "That challenge couldn't be saved. Please try again.";

export const MISS_HEADING = "Here is the verse";
export const MISS_NOTE = "Take a moment with it. Continue when you are ready.";
export const CORRECT_HEADING = "That's right";
export const PRIVATE_HEADING = "On this device";
export const PRIVATE_NOTE = "This stays on this device.";
export const BOARD_HEADING = "Scores";
export const BOARD_EMPTY = "No scores are posted yet.";
export const ALREADY_LISTED = "Your username is already on this challenge.";

export const MAX_ELAPSED_MS = 24 * 60 * 60 * 1000;
export const CHALLENGE_CODE_LENGTH = 8;

const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const CODE_PATTERN = /^[a-z0-9]{8}$/;

export function parseChallengeLength(value: unknown): ChallengeLength | null {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  if (number === 5 || number === 10) return number;
  return null;
}

export function isChallengeLength(value: number): value is ChallengeLength {
  return (CHALLENGE_LENGTHS as readonly number[]).includes(value);
}

/** How many questions the round will actually use. */
export function cappedQuestionCount(available: number, requested: ChallengeLength): number {
  if (!Number.isFinite(available) || available <= 0) return 0;
  return Math.min(requested, Math.floor(available), 10);
}

/** Quiet note when a book, topic, or passage is shorter than the chosen length. */
export function shorterRoundNote(available: number, requested: ChallengeLength): string | null {
  const count = cappedQuestionCount(available, requested);
  if (count <= 0 || count >= requested) return null;
  const noun = count === 1 ? "question" : "questions";
  return `This one has ${count} ${noun}, so the round will be ${count}.`;
}

export function isChallengeCode(value: string): boolean {
  return CODE_PATTERN.test(value);
}

export function createChallengeCode(random: () => number = Math.random): string {
  let code = "";
  for (let index = 0; index < CHALLENGE_CODE_LENGTH; index += 1) {
    const drawn = random();
    const unit = Number.isFinite(drawn) ? Math.max(0, drawn) : 0;
    const pick = Math.min(CODE_ALPHABET.length - 1, Math.floor(unit * CODE_ALPHABET.length));
    code += CODE_ALPHABET[pick] ?? "a";
  }
  return code;
}

/** Spoiler-free invite. The line is the link, never a question, answer, or score. */
export function challengeShareText(code: string): string {
  const safe = isChallengeCode(code) ? code : "";
  const link = safe ? `${SHARE_SITE_URL}/challenge/${safe}` : SHARE_SITE_URL;
  return `Join my Bible challenge. ${link}`;
}

export function postedLine(username: string): string {
  return `Your score is on the list as ${username}.`;
}
