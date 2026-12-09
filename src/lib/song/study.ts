import studiesFile from "../../../content/song-of-week/studies.json";
import type {
  SongStudy,
  SongStudyLine,
  SongStudyMovement,
  SongStudySection,
  SongStudyTriviaItem,
  SongStudyVerse,
} from "@/lib/song/types";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function verseReady(value: unknown): value is SongStudyVerse {
  if (!value || typeof value !== "object") return false;
  const verse = value as SongStudyVerse;
  return text(verse.ref).length > 0 && text(verse.text).length > 0;
}

function cleanVerse(verse: SongStudyVerse): SongStudyVerse {
  return { ref: verse.ref.trim(), text: verse.text.trim() };
}

function cleanMovements(value: unknown): SongStudyMovement[] | null {
  if (value == null) return [];
  if (!Array.isArray(value)) return null;
  const movements: SongStudyMovement[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const movement = item as SongStudyMovement;
    if (!text(movement.name) || !text(movement.connects) || !text(movement.teaching)) return null;
    if (!Array.isArray(movement.lines) || movement.lines.length === 0) return null;
    const lines: SongStudyLine[] = [];
    for (const line of movement.lines) {
      if (!line || typeof line !== "object") return null;
      const lyric = line as SongStudyLine;
      if (!text(lyric.lyric) || !Array.isArray(lyric.verses) || !lyric.verses.every(verseReady)) return null;
      lines.push({ lyric: lyric.lyric.trim(), verses: lyric.verses.map(cleanVerse) });
    }
    let teachingVerses: SongStudyVerse[] | undefined;
    if (movement.teachingVerses != null) {
      if (!Array.isArray(movement.teachingVerses) || !movement.teachingVerses.every(verseReady)) return null;
      if (movement.teachingVerses.length > 0) teachingVerses = movement.teachingVerses.map(cleanVerse);
    }
    movements.push({
      name: movement.name.trim(),
      lines,
      connects: movement.connects.trim(),
      teaching: movement.teaching.trim(),
      ...(teachingVerses ? { teachingVerses } : {}),
    });
  }
  return movements;
}

function cleanTrivia(value: unknown): SongStudyTriviaItem[] | null {
  if (value == null) return [];
  if (!Array.isArray(value)) return null;
  const items: SongStudyTriviaItem[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const question = item as SongStudyTriviaItem;
    if (!text(question.prompt) || !text(question.answer) || !text(question.takeaway)) return null;
    if (!Array.isArray(question.choices) || question.choices.length === 0) return null;
    if (!question.choices.every((choice) => choice && text(choice.id) && text(choice.text))) return null;
    if (!Array.isArray(question.verses) || !question.verses.every(verseReady)) return null;
    const choices = question.choices.map((choice) => ({ id: choice.id.trim(), text: choice.text.trim() }));
    const answer = question.answer.trim();
    if (!choices.some((choice) => choice.id === answer)) return null;
    items.push({
      prompt: question.prompt.trim(),
      choices,
      answer,
      verses: question.verses.map(cleanVerse),
      takeaway: question.takeaway.trim(),
    });
  }
  return items;
}

function parseSection(value: unknown): SongStudySection | null {
  if (!value || typeof value !== "object") return null;
  const section = value as SongStudySection;
  if (!text(section.part)) return null;
  if (!Array.isArray(section.passages) || section.passages.some((passage) => !text(passage))) return null;
  const movements = cleanMovements(section.movements);
  const trivia = cleanTrivia(section.trivia);
  if (!movements || !trivia) return null;
  const body = text(section.text);
  if (!body && movements.length === 0 && trivia.length === 0) return null;
  return {
    part: section.part.trim(),
    passages: section.passages.map((passage) => passage.trim()),
    text: body,
    ...(movements.length > 0 ? { movements } : {}),
    ...(trivia.length > 0 ? { trivia } : {}),
  };
}

function parseStudy(value: unknown): SongStudy | null {
  if (!value || typeof value !== "object") return null;
  const study = value as SongStudy;
  if (!text(study.title) || !Array.isArray(study.sections) || study.sections.length === 0) return null;
  const sections: SongStudySection[] = [];
  for (const section of study.sections) {
    const parsed = parseSection(section);
    if (!parsed) return null;
    sections.push(parsed);
  }
  return { title: study.title.trim(), sections };
}

function readyStudies(): SongStudy[] {
  const list = (studiesFile as { studies?: unknown }).studies;
  if (!Array.isArray(list)) return [];
  return list.flatMap((study) => {
    const parsed = parseStudy(study);
    return parsed ? [parsed] : [];
  });
}

/** The written study for this exact title, or null when the text is not ready. */
export function studyForTitle(title: string): SongStudy | null {
  const wanted = title.trim();
  if (!wanted) return null;
  return readyStudies().find((study) => study.title === wanted) ?? null;
}
