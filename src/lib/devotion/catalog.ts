import devotionFile from "../../../content/devotions/devotions.json";
import { cycleSeed, mulberry32, orderCycle } from "./cycle-order";
import { DEVOTION_EPOCH_UTC, DEVOTION_TIME_ZONE, chicagoDateKey, devotionDayIndex } from "./date";

export { DEVOTION_EPOCH_UTC, DEVOTION_TIME_ZONE, chicagoDateKey, devotionDayIndex };

export type DevotionEntry = {
  id: string;
  reference: string;
  image: string;
};

export const devotionEntries: readonly DevotionEntry[] = devotionFile.entries;

const IMAGE_ALT: Record<string, string> = {
  "coast.webp": "Green cliffs along a misty sea",
  "wheat.webp": "A wheat field at sunrise",
  "lake.webp": "A still mountain lake reflecting snowy peaks",
  "olive.webp": "Olive trees beside a stone path at sunset",
};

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
  return orderCycle(entries, cycle, (left, right) => left.reference === right.reference, randomForCycle);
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
