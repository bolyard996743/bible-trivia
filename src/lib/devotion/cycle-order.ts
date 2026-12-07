/** Maps a cycle number, including negatives, to a mulberry32 seed. */
export function cycleSeed(cycle: number): number {
  let value = cycle | 0;
  value = Math.imul(value ^ 0x9e3779b9, 0x85ebca6b);
  value ^= value >>> 13;
  value = Math.imul(value, 0xc2b2ae35);
  value ^= value >>> 16;
  return value >>> 0;
}

/** Deterministic unit interval in [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function fisherYates<T>(items: readonly T[], nextRandom: () => number): T[] {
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

/**
 * One shuffle of a pool for this cycle. The seed is the cycle number.
 * If the new cycle would open on the item that closed the previous cycle,
 * the first two places are swapped. A pool of more than two items keeps
 * the closing item off the next opening.
 */
export function orderCycle<T>(
  items: readonly T[],
  cycle: number,
  sameItem: (left: T, right: T) => boolean,
  randomForCycle: (cycle: number) => () => number = (value) => mulberry32(cycleSeed(value)),
): T[] {
  const ordered = fisherYates(items, randomForCycle(cycle));
  if (ordered.length > 2) {
    const previous = fisherYates(items, randomForCycle(cycle - 1));
    const previousLast = previous[previous.length - 1];
    const first = ordered[0];
    const second = ordered[1];
    if (previousLast !== undefined && first !== undefined && second !== undefined && sameItem(previousLast, first)) {
      ordered[0] = second;
      ordered[1] = first;
    }
  }
  return ordered;
}
