"use client";

import { FumsTrack } from "@/components/FumsTrack";
import { ScriptureNotice } from "@/components/ScriptureNotice";
import type { ChristmasVerseView } from "@/lib/christmas";
import { seasonFor } from "@/lib/season";

/** Luke 2 fetched on the server. Hidden outside Christmas, including when a verse was passed in. */
export function ChristmasVerse({ now, verse }: { now: Date; verse: ChristmasVerseView | null }) {
  if (seasonFor(now) !== "christmas" || !verse) return null;
  return (
    <figure data-testid="christmas-verse" className="min-w-0 rounded-2xl bg-gold-soft px-4 py-3">
      {verse.verses.length > 0 ? (
        <blockquote data-testid="christmas-verse-text" className="text-lg break-words text-ink">
          {verse.verses.map((item) => (
            <span key={item.verse}>
              {verse.verses.length > 1 ? <sup className="mr-1">{item.verse}</sup> : null}
              {item.text}{" "}
            </span>
          ))}
        </blockquote>
      ) : null}
      {verse.message ? (
        <p data-testid="christmas-verse-message" className="text-lg text-ink">
          {verse.message}
        </p>
      ) : null}
      <figcaption className="mt-2 text-base break-words text-ink-soft">{verse.reference} · NKJV</figcaption>
      <ScriptureNotice copyright={verse.copyright} />
      <FumsTrack tokens={[verse.fumsToken]} />
    </figure>
  );
}
