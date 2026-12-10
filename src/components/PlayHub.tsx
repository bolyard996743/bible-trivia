"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { KnowledgePathPanel } from "@/components/KnowledgePathPanel";
import type { MascotLine, Question } from "@/lib/game/types";

const stackButton =
  "tap inline-flex w-full min-w-0 max-w-full items-center justify-center gap-2.5 rounded-2xl px-4 py-3 text-center text-lg break-words";

/** Line icons share one stroke so the hub stays even at a phone width. */
const GLYPH_STROKE = "1.8";

type HubIconName = "play" | "map" | "daily" | "review" | "book" | "lightning" | "group";

function HubGlyph({ name }: { name: HubIconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-icon={name}
      className="h-6 w-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={GLYPH_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      {glyphShape(name)}
    </svg>
  );
}

function glyphShape(name: HubIconName): ReactNode {
  switch (name) {
    case "play":
      return <path d="M8.5 5.8v12.4L18.8 12 8.5 5.8z" />;
    case "map":
      return (
        <>
          <path d="M4.5 7.2 9 5.2l6 2.3 4.5-2v11.4L15 19.2l-6-2.3-4.5 2V7.2z" />
          <path d="M9 5.2v11.7M15 7.5v11.7" />
        </>
      );
    case "daily":
      return (
        <>
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 3.6v1.8M12 18.6v1.8M3.6 12h1.8M18.6 12h1.8M6.2 6.2l1.3 1.3M16.5 16.5l1.3 1.3M17.8 6.2l-1.3 1.3M7.5 16.5 6.2 17.8" />
        </>
      );
    case "review":
      return (
        <>
          <path d="M7.2 4.5h9.6c.6 0 1 .4 1 1V20l-5.8-3.2L6.2 20V5.5c0-.6.4-1 1-1z" />
          <path d="M9.2 8.6h5.6M9.2 12h5.6" />
        </>
      );
    case "book":
      return (
        <>
          <path d="M4 6.5c2.2-.8 4.4-.6 8 .8 3.6-1.4 5.8-1.6 8-.8v12c-2.2-.8-4.4-.6-8 .8-3.6-1.4-5.8-1.6-8-.8V6.5z" />
          <path d="M12 7.3v11.2" />
        </>
      );
    case "lightning":
      return <path d="M13.2 2.8 6.6 13h4.6L10 21.2 17.6 10.8h-4.6L13.2 2.8z" />;
    case "group":
      return (
        <>
          <path d="M8 10.2a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2z" />
          <path d="M16 10.4a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z" />
          <path d="M3.8 18.5c.5-2.7 2.1-4.2 4.2-4.2s3.7 1.5 4.2 4.2" />
          <path d="M12.6 18.5c.4-2.2 1.7-3.4 3.4-3.4 1.7 0 3 1.2 3.4 3.4" />
        </>
      );
  }
}

function HubLabel({ icon, children }: { icon: HubIconName; children: ReactNode }) {
  return (
    <>
      <HubGlyph name={icon} />
      <span className="min-w-0 break-words">{children}</span>
    </>
  );
}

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
          <HubLabel icon="play">Play</HubLabel>
        </button>
        <Link href="/path" data-testid="stage-map-link" className={`${stackButton} border border-grove text-grove-deep`}>
          <HubLabel icon="map">Stage map</HubLabel>
        </Link>
        <Link href="/daily" data-testid="daily-link" className={`${stackButton} border border-grove text-grove-deep`}>
          <HubLabel icon="daily">Daily question</HubLabel>
        </Link>
      </div>
      <section data-testid="more-ways" aria-label="More ways to play" className="grid min-w-0 max-w-full gap-3">
        <h2 className="text-xl font-semibold text-grove-deep">More ways to play</h2>
        <button type="button" data-testid="review-missed" onClick={onReview} className={`${stackButton} border border-grove text-grove-deep`}>
          <HubLabel icon="review">Review missed verses</HubLabel>
        </button>
        <button type="button" data-testid="book-topic" onClick={onBooks} className={`${stackButton} border border-grove text-grove-deep`}>
          <HubLabel icon="book">Book or topic</HubLabel>
        </button>
        <button type="button" data-testid="lightning-round" onClick={onLightning} className={`${stackButton} border border-grove text-grove-deep`}>
          <span className="inline-grid min-w-0 max-w-full grid-cols-[1.5rem_minmax(0,auto)] items-center justify-center gap-x-2.5 gap-y-0.5">
            <HubGlyph name="lightning" />
            <span className="min-w-0 break-words text-left">Lightning round</span>
            <span className="col-start-2 text-left text-base font-normal leading-tight">Optional</span>
          </span>
        </button>
        <Link href="/challenge" data-testid="group-challenge" className={`${stackButton} border border-grove text-grove-deep`}>
          <HubLabel icon="group">Group challenge</HubLabel>
        </Link>
      </section>
    </div>
  );
}
