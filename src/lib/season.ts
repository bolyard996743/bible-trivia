import type { MascotId } from "@/lib/game/types";

/** Turn this off to keep the stage map in its ordinary colors all year. */
export const SEASONAL_THEMES_ENABLED = true;

export type SeasonName = "none" | "christmas" | "easter";

/** One clock for the stage-map colors and the Christmas touches on Home. */
export const SEASON_TIME_ZONE = "America/Chicago";

export type CalendarDay = {
  year: number;
  month: number;
  day: number;
};

export function seasonDate(date: Date, zone = SEASON_TIME_ZONE): CalendarDay {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const bag: Record<string, string> = {};
  for (const part of format.formatToParts(date)) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  return { year: Number(bag.year), month: Number(bag.month), day: Number(bag.day) };
}

/** Noon-safe instant for a `YYYY-MM-DD` Chicago day. Invalid text returns null. */
export function dateFromSeasonParam(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(Date.UTC(year, month - 1, day, 18, 0, 0));
  const got = seasonDate(date);
  if (got.year !== year || got.month !== month || got.day !== day) return null;
  return date;
}

/** A caller may inject an ISO instant. Anything else uses the real clock. */
export function seasonClock(iso?: string | null): Date {
  if (!iso) return new Date();
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return new Date();
  return parsed;
}

/** Easter Sunday for a Gregorian year, from the anonymous computus. */
export function easterSunday(year: number): CalendarDay {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year, month, day };
}

function stamp(day: CalendarDay): number {
  return Date.UTC(day.year, day.month - 1, day.day);
}

function shift(day: CalendarDay, delta: number): CalendarDay {
  const next = new Date(Date.UTC(day.year, day.month - 1, day.day + delta));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}

/**
 * Christmas is December 1 through December 31 in America/Chicago.
 * Easter runs from Palm Sunday through Easter Sunday on that same calendar.
 * Pass any `Date` to test a boundary. One flag turns both seasons off.
 */
export function seasonFor(date: Date, enabled = SEASONAL_THEMES_ENABLED): SeasonName {
  if (!enabled) return "none";
  const today = seasonDate(date);
  if (today.month === 12) return "christmas";
  const easter = easterSunday(today.year);
  const palm = shift(easter, -7);
  const todayStamp = stamp(today);
  if (todayStamp >= stamp(palm) && todayStamp <= stamp(easter)) return "easter";
  return "none";
}

export function seasonClass(season: SeasonName): string {
  if (season === "christmas") return "season-christmas";
  if (season === "easter") return "season-easter";
  return "";
}

/**
 * One December line per guide. On the Knowledge Path it replaces the
 * daily-return or encouragement line, so the two never stack.
 */
export const CHRISTMAS_GREETINGS: Record<MascotId, string> = {
  judah: "Merry Christmas, and welcome back, friend! The King was born in Bethlehem, in the land of Judah, so let's open His Word together again.",
  agnes: "Merry Christmas, and welcome back! I'm so glad you're here as we remember the Savior who was born for us.",
  shalom: "Merry Christmas, and welcome back, friend. The angels sang of peace on earth when Jesus was born, so let's rest in His Word together again.",
  zion: "Merry Christmas, and welcome back! Jesus came to bring us hope, so let's rise together and learn more from God's Word.",
  hunter: "Merry Christmas, and welcome back! Jesus, the true Light, has come into the world, so let's keep learning about Him together.",
};

export const CHRISTMAS_GREETING_FALLBACK = "Merry Christmas. A Savior has been born, and the news is glad.";

export function seasonGreeting(season: SeasonName, mascot: string | null): string | null {
  if (season !== "christmas") return null;
  if (mascot && mascot in CHRISTMAS_GREETINGS) return CHRISTMAS_GREETINGS[mascot as MascotId];
  return CHRISTMAS_GREETING_FALLBACK;
}
