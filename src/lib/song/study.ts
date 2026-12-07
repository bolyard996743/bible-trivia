import studiesFile from "../../../content/song-of-week/studies.json";
import type { SongStudy, SongStudySection } from "@/lib/song/types";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function sectionReady(value: unknown): value is SongStudySection {
  if (!value || typeof value !== "object") return false;
  const section = value as SongStudySection;
  if (!text(section.part) || !text(section.text)) return false;
  if (!Array.isArray(section.passages) || section.passages.length === 0) return false;
  return section.passages.every((passage) => text(passage).length > 0);
}

function studyReady(value: unknown): value is SongStudy {
  if (!value || typeof value !== "object") return false;
  const study = value as SongStudy;
  if (!text(study.title)) return false;
  if (!Array.isArray(study.sections) || study.sections.length === 0) return false;
  return study.sections.every(sectionReady);
}

function readyStudies(): SongStudy[] {
  const list = (studiesFile as { studies?: unknown }).studies;
  if (!Array.isArray(list)) return [];
  return list.filter(studyReady).map((study) => ({
    title: study.title.trim(),
    sections: study.sections.map((section) => ({
      part: section.part.trim(),
      passages: section.passages.map((passage) => passage.trim()),
      text: section.text.trim(),
    })),
  }));
}

/** The written study for this exact title, or null when the text is not ready. */
export function studyForTitle(title: string): SongStudy | null {
  const wanted = title.trim();
  if (!wanted) return null;
  return readyStudies().find((study) => study.title === wanted) ?? null;
}
