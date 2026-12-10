import { verseStreakLabel } from "@/lib/play/verse-streak";

/** A small, calm count. Zero renders nothing, so a quiet day is not announced. */
export function VerseStreakPill({ count }: { count: number }) {
  const label = verseStreakLabel(count);
  if (!label) return null;
  return (
    <p
      data-testid="verse-streak"
      className="inline-flex w-fit items-center rounded-full border border-line bg-gold-soft px-3 py-0.5 text-sm font-semibold text-grove-deep"
    >
      {label}
    </p>
  );
}
