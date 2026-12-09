import type { SongStudyVerse } from "@/lib/song/types";

/** One NKJV quotation. The words are rendered as stored. */
export function SongStudyVerseBlock({ verse }: { verse: SongStudyVerse }) {
  return (
    <figure data-testid="song-study-verse" className="min-w-0 max-w-full rounded-2xl bg-gold-soft px-3 py-3">
      <blockquote className="text-lg break-words text-ink [overflow-wrap:anywhere]">{verse.text}</blockquote>
      <figcaption className="mt-2 text-base break-words text-ink-soft">{verse.ref} · NKJV</figcaption>
    </figure>
  );
}
