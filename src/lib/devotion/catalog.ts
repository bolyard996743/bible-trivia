import devotionFile from "../../../content/devotions/devotions.json";

export type DevotionEntry = {
  id: string;
  reference: string;
  image: string;
};

export const DEVOTION_TIME_ZONE = "America/Chicago";

/** Fixed Chicago calendar epoch. Day 0 is 2020-01-01. */
export const DEVOTION_EPOCH_UTC = Date.UTC(2020, 0, 1);

export const devotionEntries: readonly DevotionEntry[] = devotionFile.entries;

const IMAGE_ALT: Record<string, string> = {
  "coast.webp": "Green cliffs along a misty sea",
  "wheat.webp": "A wheat field at sunrise",
  "lake.webp": "A still mountain lake reflecting snowy peaks",
  "olive.webp": "Olive trees beside a stone path at sunset",
};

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

/** Maps a cycle number, including negatives, to a mulberry32 seed. */
function cycleSeed(cycle: number): number {
  let value = cycle | 0;
  value = Math.imul(value ^ 0x9e3779b9, 0x85ebca6b);
  value ^= value >>> 13;
  value = Math.imul(value, 0xc2b2ae35);
  value ^= value >>> 16;
  return value >>> 0;
}

/** Deterministic unit interval in [0, 1). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function fisherYates<T>(items: readonly T[], nextRandom: () => number): T[] {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(nextRandom() * (index + 1));
    const current = copy[index];
    const swapped = copy[swapIndex];
    if (current === undefined || swapped === undefined || swapIndex === index) continue;
    copy[index] = swapped;
    copy[swapIndex] = current;
  }
  return copy;
}

const orderCache = new WeakMap<readonly DevotionEntry[], Map<number, readonly DevotionEntry[]>>();

/**
 * One shuffle of the pool for this cycle. The seed is the cycle number.
 * If the new cycle would open on the verse that closed the previous cycle,
 * the first two places are swapped. The pool has more than two entries, so
 * that swap leaves the closing verse in place.
 */
export function devotionOrderForCycle(
  entries: readonly DevotionEntry[],
  cycle: number,
  randomForCycle: (cycle: number) => () => number = (value) => mulberry32(cycleSeed(value)),
): DevotionEntry[] {
  const ordered = fisherYates(entries, randomForCycle(cycle));
  if (ordered.length > 2) {
    const previous = fisherYates(entries, randomForCycle(cycle - 1));
    const previousLast = previous[previous.length - 1];
    const first = ordered[0];
    const second = ordered[1];
    if (previousLast && first && second && first.reference === previousLast.reference) {
      ordered[0] = second;
      ordered[1] = first;
    }
  }
  return ordered;
}

function orderForCycle(entries: readonly DevotionEntry[], cycle: number): readonly DevotionEntry[] {
  let byCycle = orderCache.get(entries);
  if (!byCycle) {
    byCycle = new Map();
    orderCache.set(entries, byCycle);
  }
  const found = byCycle.get(cycle);
  if (found) return found;
  const ordered = devotionOrderForCycle(entries, cycle);
  byCycle.set(cycle, ordered);
  return ordered;
}

/** The verse for this Chicago date. Everyone on that date gets the same entry. */
export function devotionForDate(date: Date, entries: readonly DevotionEntry[] = devotionEntries): DevotionEntry | null {
  if (entries.length === 0) return null;
  const dayIndex = devotionDayIndex(date);
  const cycle = Math.floor(dayIndex / entries.length);
  const position = dayIndex - cycle * entries.length;
  return orderForCycle(entries, cycle)[position] ?? null;
}

export function devotionImageSrc(image: string): string {
  return `/devotion/${image}`;
}

export function devotionImageAlt(image: string): string {
  return IMAGE_ALT[image] ?? "Scenic landscape";
}
