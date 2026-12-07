export const DEVOTION_TIME_ZONE = "America/Chicago";

/** Fixed Chicago calendar epoch. Day 0 is 2020-01-01. */
export const DEVOTION_EPOCH_UTC = Date.UTC(2020, 0, 1);

export function chicagoDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: DEVOTION_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const year = pick("year");
  const month = pick("month");
  const day = pick("day");
  if (!year || !month || !day) return "1970-01-01";
  return `${year}-${month}-${day}`;
}

/** Whole Chicago days since the epoch. Negative before 2020-01-01. It does not take a player id. */
export function devotionDayIndex(date: Date): number {
  const [year, month, day] = chicagoDateKey(date).split("-").map(Number);
  return Math.floor((Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1) - DEVOTION_EPOCH_UTC) / 86_400_000);
}
