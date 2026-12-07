import type { BibleBookSummary } from "./types";

export const BOOKS: readonly BibleBookSummary[] = [
  { id: "GEN", name: "Genesis", testament: "OT", chapterCount: 50 },
  { id: "EXO", name: "Exodus", testament: "OT", chapterCount: 40 },
  { id: "LEV", name: "Leviticus", testament: "OT", chapterCount: 27 },
  { id: "NUM", name: "Numbers", testament: "OT", chapterCount: 36 },
  { id: "DEU", name: "Deuteronomy", testament: "OT", chapterCount: 34 },
  { id: "JOS", name: "Joshua", testament: "OT", chapterCount: 24 },
  { id: "JDG", name: "Judges", testament: "OT", chapterCount: 21 },
  { id: "RUT", name: "Ruth", testament: "OT", chapterCount: 4 },
  { id: "1SA", name: "1 Samuel", testament: "OT", chapterCount: 31 },
  { id: "2SA", name: "2 Samuel", testament: "OT", chapterCount: 24 },
  { id: "1KI", name: "1 Kings", testament: "OT", chapterCount: 22 },
  { id: "2KI", name: "2 Kings", testament: "OT", chapterCount: 25 },
  { id: "1CH", name: "1 Chronicles", testament: "OT", chapterCount: 29 },
  { id: "2CH", name: "2 Chronicles", testament: "OT", chapterCount: 36 },
  { id: "EZR", name: "Ezra", testament: "OT", chapterCount: 10 },
  { id: "NEH", name: "Nehemiah", testament: "OT", chapterCount: 13 },
  { id: "EST", name: "Esther", testament: "OT", chapterCount: 10 },
  { id: "JOB", name: "Job", testament: "OT", chapterCount: 42 },
  { id: "PSA", name: "Psalms", testament: "OT", chapterCount: 150 },
  { id: "PRO", name: "Proverbs", testament: "OT", chapterCount: 31 },
  { id: "ECC", name: "Ecclesiastes", testament: "OT", chapterCount: 12 },
  { id: "SNG", name: "Song of Solomon", testament: "OT", chapterCount: 8 },
  { id: "ISA", name: "Isaiah", testament: "OT", chapterCount: 66 },
  { id: "JER", name: "Jeremiah", testament: "OT", chapterCount: 52 },
  { id: "LAM", name: "Lamentations", testament: "OT", chapterCount: 5 },
  { id: "EZK", name: "Ezekiel", testament: "OT", chapterCount: 48 },
  { id: "DAN", name: "Daniel", testament: "OT", chapterCount: 12 },
  { id: "HOS", name: "Hosea", testament: "OT", chapterCount: 14 },
  { id: "JOL", name: "Joel", testament: "OT", chapterCount: 3 },
  { id: "AMO", name: "Amos", testament: "OT", chapterCount: 9 },
  { id: "OBA", name: "Obadiah", testament: "OT", chapterCount: 1 },
  { id: "JON", name: "Jonah", testament: "OT", chapterCount: 4 },
  { id: "MIC", name: "Micah", testament: "OT", chapterCount: 7 },
  { id: "NAM", name: "Nahum", testament: "OT", chapterCount: 3 },
  { id: "HAB", name: "Habakkuk", testament: "OT", chapterCount: 3 },
  { id: "ZEP", name: "Zephaniah", testament: "OT", chapterCount: 3 },
  { id: "HAG", name: "Haggai", testament: "OT", chapterCount: 2 },
  { id: "ZEC", name: "Zechariah", testament: "OT", chapterCount: 14 },
  { id: "MAL", name: "Malachi", testament: "OT", chapterCount: 4 },
  { id: "MAT", name: "Matthew", testament: "NT", chapterCount: 28 },
  { id: "MRK", name: "Mark", testament: "NT", chapterCount: 16 },
  { id: "LUK", name: "Luke", testament: "NT", chapterCount: 24 },
  { id: "JHN", name: "John", testament: "NT", chapterCount: 21 },
  { id: "ACT", name: "Acts", testament: "NT", chapterCount: 28 },
  { id: "ROM", name: "Romans", testament: "NT", chapterCount: 16 },
  { id: "1CO", name: "1 Corinthians", testament: "NT", chapterCount: 16 },
  { id: "2CO", name: "2 Corinthians", testament: "NT", chapterCount: 13 },
  { id: "GAL", name: "Galatians", testament: "NT", chapterCount: 6 },
  { id: "EPH", name: "Ephesians", testament: "NT", chapterCount: 6 },
  { id: "PHP", name: "Philippians", testament: "NT", chapterCount: 4 },
  { id: "COL", name: "Colossians", testament: "NT", chapterCount: 4 },
  { id: "1TH", name: "1 Thessalonians", testament: "NT", chapterCount: 5 },
  { id: "2TH", name: "2 Thessalonians", testament: "NT", chapterCount: 3 },
  { id: "1TI", name: "1 Timothy", testament: "NT", chapterCount: 6 },
  { id: "2TI", name: "2 Timothy", testament: "NT", chapterCount: 4 },
  { id: "TIT", name: "Titus", testament: "NT", chapterCount: 3 },
  { id: "PHM", name: "Philemon", testament: "NT", chapterCount: 1 },
  { id: "HEB", name: "Hebrews", testament: "NT", chapterCount: 13 },
  { id: "JAS", name: "James", testament: "NT", chapterCount: 5 },
  { id: "1PE", name: "1 Peter", testament: "NT", chapterCount: 5 },
  { id: "2PE", name: "2 Peter", testament: "NT", chapterCount: 3 },
  { id: "1JN", name: "1 John", testament: "NT", chapterCount: 5 },
  { id: "2JN", name: "2 John", testament: "NT", chapterCount: 1 },
  { id: "3JN", name: "3 John", testament: "NT", chapterCount: 1 },
  { id: "JUD", name: "Jude", testament: "NT", chapterCount: 1 },
  { id: "REV", name: "Revelation", testament: "NT", chapterCount: 22 },
];

const ALIASES: Record<string, string> = {
  psalm: "PSA",
  psalms: "PSA",
  "song of songs": "SNG",
  // Question ids write Nahum as nah. API.Bible lists the book as NAM.
  nah: "NAM",
};

/**
 * Question ids use a short book code, as in c1-oba-0001.
 * The code is the API.Bible book id in lowercase.
 * Nahum is the one exception already listed in ALIASES.
 */
const QUESTION_BOOK_CODE_OVERRIDES: Record<string, string> = {
  nah: "NAM",
};

/** Resolves a content book code such as oba, nah, zep, phm, 2jn, or 3jn. */
export function bookFromCode(code: string): BibleBookSummary | undefined {
  const normalized = code.trim().toLowerCase();
  if (!normalized) return undefined;
  const id = QUESTION_BOOK_CODE_OVERRIDES[normalized] ?? normalized.toUpperCase();
  return BOOKS.find((book) => book.id === id);
}

/** Book code in a question id such as c3-nah-0004 or c1-3jn-0001. */
export function bookFromQuestionId(questionId: string): BibleBookSummary | undefined {
  const match = /^c\d+-([a-z0-9]+)-\d+$/.exec(questionId.trim());
  const code = match?.[1];
  if (!code) return undefined;
  return bookFromCode(code);
}

/**
 * The previous or next chapter inside this book.
 * Chapter counts come from the canon list. A step past the first or last chapter is null.
 */
export function chapterStep(book: BibleBookSummary, chapter: number, delta: -1 | 1): number | null {
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.chapterCount) return null;
  const next = chapter + delta;
  if (next < 1 || next > book.chapterCount) return null;
  return next;
}

export function findBook(bookIdOrName: string): BibleBookSummary | undefined {
  const needle = bookIdOrName.trim().toLowerCase();
  const alias = ALIASES[needle];
  if (alias) return BOOKS.find((book) => book.id === alias);
  return BOOKS.find((book) => book.id.toLowerCase() === needle || book.name.toLowerCase() === needle);
}

export type ParsedReference = {
  book: BibleBookSummary;
  chapter: number;
  verseStart: number;
  verseEnd: number;
  ref: string;
};

/** Reads "John 3:16" or "John 3:16-17". Does not include verse wording. */
export function parseReference(ref: string): ParsedReference | null {
  const trimmed = ref.trim();
  const match = trimmed.match(/^(.+?)\s+(\d+):(\d+)(?:-(\d+))?$/);
  if (!match) return null;
  const book = findBook(match[1] ?? "");
  const chapter = Number(match[2]);
  const verseStart = Number(match[3]);
  const verseEnd = match[4] ? Number(match[4]) : verseStart;
  if (!book || chapter < 1 || chapter > book.chapterCount || verseStart < 1 || verseEnd < verseStart) {
    return null;
  }
  return { book, chapter, verseStart, verseEnd, ref: trimmed };
}

export function passageId(bookId: string, chapter: number, verseStart: number, verseEnd: number): string {
  const start = `${bookId}.${chapter}.${verseStart}`;
  if (verseEnd === verseStart) return start;
  return `${start}-${bookId}.${chapter}.${verseEnd}`;
}

/** Psalm 119 is the longest chapter. */
const MAX_VERSE = 176;
const PASSAGE_ID = /^([A-Z0-9]+)\.(\d+)\.(\d+)(?:-([A-Z0-9]+)\.(\d+)\.(\d+))?$/;

/**
 * Reads an API.Bible passage id such as "JOS.1.8" or "PRO.3.5-PRO.3.6".
 * A range must stay in one chapter, which is the shape `loadPassage` already fetches.
 */
export function parsePassageId(id: string): ParsedReference | null {
  const trimmed = id.trim();
  const match = PASSAGE_ID.exec(trimmed);
  if (!match) return null;
  const book = findBook(match[1] ?? "");
  const chapter = Number(match[2]);
  const verseStart = Number(match[3]);
  const endBookId = match[4] ?? book?.id;
  const endChapter = match[5] ? Number(match[5]) : chapter;
  const verseEnd = match[6] ? Number(match[6]) : verseStart;
  if (!book || !endBookId || endBookId !== book.id || endChapter !== chapter) return null;
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.chapterCount) return null;
  if (
    !Number.isInteger(verseStart) ||
    !Number.isInteger(verseEnd) ||
    verseStart < 1 ||
    verseEnd < verseStart ||
    verseEnd > MAX_VERSE
  ) {
    return null;
  }
  if (passageId(book.id, chapter, verseStart, verseEnd) !== trimmed) return null;
  const ref =
    verseEnd === verseStart
      ? `${book.name} ${chapter}:${verseStart}`
      : `${book.name} ${chapter}:${verseStart}-${verseEnd}`;
  return { book, chapter, verseStart, verseEnd, ref };
}
