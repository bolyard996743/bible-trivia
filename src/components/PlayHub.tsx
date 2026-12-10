"use client";

import Link from "next/link";
import { KnowledgePathPanel } from "@/components/KnowledgePathPanel";
import type { MascotLine, Question } from "@/lib/game/types";

const stackButton =
  "tap inline-flex w-full min-w-0 max-w-full items-center justify-center rounded-2xl px-4 py-3 text-center text-lg break-words";

export function HubExit({ onExit, label = "Back to Play" }: { onExit: () => void; label?: string }) {
  return (
    <button
      type="button"
      data-testid="back-to-hub"
      onClick={onExit}
      className="tap inline-flex min-w-0 items-center justify-center justify-self-start rounded-2xl px-1 text-lg text-grove-deep underline"
    >
      {label}
    </button>
  );
}

/** Play opens here. A session starts only after Play, or from a badge link. */
export function PlayHub({
  questions,
  lines,
  onPlay,
  onReview,
  onBooks,
  onLightning,
}: {
  questions: Question[];
  lines: MascotLine[];
  onPlay: () => void;
  onReview: () => void;
  onBooks: () => void;
  onLightning: () => void;
}) {
  return (
    <div className="grid min-w-0 max-w-full gap-5" data-testid="play-hub">
      <KnowledgePathPanel questions={questions} lines={lines} />
      <div className="grid min-w-0 max-w-full gap-3">
        <button type="button" data-testid="play-start" onClick={onPlay} className={`${stackButton} bg-grove font-semibold text-white`}>
          Play
        </button>
        <Link href="/path" data-testid="stage-map-link" className={`${stackButton} border border-grove text-grove-deep`}>
          Stage map
        </Link>
        <Link href="/daily" data-testid="daily-link" className={`${stackButton} border border-grove text-grove-deep`}>
          Daily question
        </Link>
      </div>
      <section data-testid="more-ways" aria-label="More ways to play" className="grid min-w-0 max-w-full gap-3">
        <h2 className="text-xl font-semibold text-grove-deep">More ways to play</h2>
        <button type="button" data-testid="review-missed" onClick={onReview} className={`${stackButton} border border-grove text-grove-deep`}>
          Review missed verses
        </button>
        <button type="button" data-testid="book-topic" onClick={onBooks} className={`${stackButton} border border-grove text-grove-deep`}>
          Book or topic
        </button>
        <button type="button" data-testid="lightning-round" onClick={onLightning} className={`${stackButton} flex-col border border-grove text-grove-deep`}>
          <span className="block">Lightning round</span>
          <span className="block text-base font-normal">Optional</span>
        </button>
      </section>
    </div>
  );
}
