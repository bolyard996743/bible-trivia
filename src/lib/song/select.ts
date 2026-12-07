import "server-only";
import scheduleFile from "../../../content/song-of-week/schedule.json";
import songsFile from "../../../content/song-of-week/songs.json";
import { easterSunday, seasonDate, SEASON_TIME_ZONE, type CalendarDay } from "@/lib/season";
import { studyForTitle } from "@/lib/song/study";
import type { SongOfWeek } from "@/lib/song/types";

const CYCLE_WEEKS = 52;
const EPOCH: CalendarDay = { year: 2026, month: 12, day: 7 };
const EASTER_TITLE = "The Foolishness of Babylon (Corinthians)";
const CHRISTMAS_TITLE = "Healing in His Hands (Luke)";
const STORY_PLACEHOLDER = "Story coming soon";
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

type ScheduleEntry = {
  weekStart: string;
  title: string;
  spotifyUrl: string;
};

type SongMeta = {
  title?: string;
  mainPassage?: string | null;
  storySummary?: string | null;
};

const schedule = scheduleFile as ScheduleEntry[];
const songs = ((songsFile as { songs?: SongMeta[] }).songs ?? []).filter(
  (song): song is SongMeta & { title: string } => typeof song.title === "string" && song.title.trim().length > 0,
);
const artistName = text((songsFile as { artist?: unknown }).artist) || "Bolyard Garage";
const songsByTitle = new Map(songs.map((song) => [song.title.trim(), song]));

/** Bible reference and story for a title. A missing song omits the reference. */
export function songDetails(title: string): { reference: string | null; story: string } {
  const song = songsByTitle.get(title.trim());
  if (!song) return { reference: null, story: STORY_PLACEHOLDER };
  const reference = text(song.mainPassage);
  const story = text(song.storySummary);
  return {
    reference: reference || null,
    story: story || STORY_PLACEHOLDER,
  };
}

export function trackIdFromSpotifyUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.hostname !== "open.spotify.com") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    const index = parts.indexOf("track");
    const id = index >= 0 ? parts[index + 1] ?? "" : "";
    if (!/^[A-Za-z0-9]+$/.test(id)) return null;
    return id;
  } catch {
    return null;
  }
}

export function spotifyEmbedUrl(trackId: string): string {
  return `https://open.spotify.com/embed/track/${trackId}`;
}

function dayStamp(day: CalendarDay): number {
  return Date.UTC(day.year, day.month - 1, day.day);
}

function isDay(day: CalendarDay): boolean {
  return Number.isInteger(day.year) && day.month >= 1 && day.month <= 12 && day.day >= 1 && day.day <= 31;
}

function addDays(day: CalendarDay, delta: number): CalendarDay {
  const next = new Date(dayStamp(day) + delta * 86_400_000);
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}

function dayKey(day: CalendarDay): string {
  const month = String(day.month).padStart(2, "0");
  const date = String(day.day).padStart(2, "0");
  return `${day.year}-${month}-${date}`;
}

/** True mathematical modulo, so weeks before the epoch stay inside the cycle. */
function mod(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

function chicagoWeekdayIndex(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: SEASON_TIME_ZONE,
    weekday: "short",
  }).formatToParts(date);
  const name = parts.find((part) => part.type === "weekday")?.value ?? "";
  const index = WEEKDAYS.indexOf(name as (typeof WEEKDAYS)[number]);
  if (index < 0) throw new Error("weekday");
  return index;
}

function mondayOf(date: Date): CalendarDay {
  const today = seasonDate(date);
  if (!isDay(today)) throw new Error("day");
  return addDays(today, -chicagoWeekdayIndex(date));
}

function weekNumberFor(monday: CalendarDay): number {
  const days = Math.round((dayStamp(monday) - dayStamp(EPOCH)) / 86_400_000);
  return 1 + Math.floor(days / 7);
}

function weekIncludesMonthDay(monday: CalendarDay, month: number, day: number): boolean {
  for (let offset = 0; offset < 7; offset += 1) {
    const cursor = addDays(monday, offset);
    if (cursor.month === month && cursor.day === day) return true;
  }
  return false;
}

function weekIncludesEaster(monday: CalendarDay): boolean {
  const sunday = addDays(monday, 6);
  const years = sunday.year === monday.year ? [monday.year] : [monday.year, sunday.year];
  const start = dayStamp(monday);
  const end = dayStamp(sunday);
  return years.some((year) => {
    const easter = dayStamp(easterSunday(year));
    return easter >= start && easter <= end;
  });
}

function entryByTitle(title: string): ScheduleEntry | null {
  return schedule.find((entry) => entry.title === title) ?? null;
}

function present(entry: ScheduleEntry, monday: CalendarDay, weekNumber: number): SongOfWeek | null {
  const title = text(entry.title);
  if (!title) return null;
  const details = songDetails(title);
  const trackId = trackIdFromSpotifyUrl(entry.spotifyUrl);
  return {
    weekNumber,
    weekStart: dayKey(monday),
    title,
    artist: artistName,
    reference: details.reference,
    story: details.story,
    spotifyUrl: text(entry.spotifyUrl),
    trackId: trackId ?? "",
    embedUrl: trackId ? spotifyEmbedUrl(trackId) : "",
    hasStudy: studyForTitle(title) !== null,
  };
}

function fallback(): SongOfWeek {
  const entry = schedule[0];
  const view = entry ? present(entry, EPOCH, 1) : null;
  if (view && view.title && view.story) return view;
  return {
    weekNumber: 1,
    weekStart: dayKey(EPOCH),
    title: text(entry?.title) || "Song of the Week",
    artist: artistName,
    reference: null,
    story: STORY_PLACEHOLDER,
    spotifyUrl: "",
    trackId: "",
    embedUrl: "",
    hasStudy: false,
  };
}

/**
 * Song for the America/Chicago week that contains `now`.
 * Weeks start Monday. The 52-week schedule loops, including dates before
 * 2026-12-07. A week that contains Easter Sunday, or December 25, uses that
 * season's song instead. Anything unusable returns the first schedule entry.
 */
export function selectSongOfWeek(now: Date): SongOfWeek {
  try {
    if (!(now instanceof Date) || Number.isNaN(now.getTime())) return fallback();
    const monday = mondayOf(now);
    if (!isDay(monday)) return fallback();
    const weekNumber = weekNumberFor(monday);
    if (!Number.isFinite(weekNumber)) return fallback();
    const looped = schedule[mod(weekNumber - 1, CYCLE_WEEKS)];
    let chosen: ScheduleEntry | null = looped ?? null;
    if (weekIncludesEaster(monday)) chosen = entryByTitle(EASTER_TITLE);
    else if (weekIncludesMonthDay(monday, 12, 25)) chosen = entryByTitle(CHRISTMAS_TITLE);
    if (!chosen) return fallback();
    const view = present(chosen, monday, weekNumber);
    if (!view || !view.title.trim() || !view.story.trim()) return fallback();
    return view;
  } catch {
    return fallback();
  }
}
