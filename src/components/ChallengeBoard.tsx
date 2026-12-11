"use client";

import Link from "next/link";
import { ShareResultButton } from "@/components/ShareResultButton";
import { formatChallengeScore, placeLine, privatePlace, sortChallengeEntries } from "@/lib/challenge/board";
import { BOARD_EMPTY, BOARD_HEADING, PRIVATE_HEADING, PRIVATE_NOTE } from "@/lib/challenge/copy";
import type { ChallengeBoardEntry } from "@/lib/challenge/types";

const stackButton =
  "tap inline-flex w-full min-w-0 max-w-full items-center justify-center rounded-2xl px-4 py-3 text-center text-lg font-semibold break-words";

export function ChallengeBoard({
  entries,
  privateResult,
  shareText,
  postedNote = null,
  rankedAt = "9999-12-31T00:00:00.000Z",
}: {
  entries: readonly ChallengeBoardEntry[];
  privateResult: { correctFirstTry: number; questionCount: number; elapsedMs: number } | null;
  shareText: string;
  postedNote?: string | null;
  rankedAt?: string;
}) {
  const board = sortChallengeEntries(entries);
  const place = privateResult ? privatePlace(board, privateResult, rankedAt) : null;

  return (
    <div className="grid min-w-0 max-w-full gap-4" data-testid="challenge-finished">
      {postedNote ? (
        <p className="text-lg text-ink" data-testid="challenge-posted-note">
          {postedNote}
        </p>
      ) : null}
      {privateResult ? (
        <aside data-testid="challenge-private" className="grid min-w-0 gap-1 rounded-3xl border border-gold bg-card p-5">
          <h2 className="text-xl font-semibold text-grove-deep">{PRIVATE_HEADING}</h2>
          <p data-testid="challenge-private-score" className="text-lg font-semibold text-ink">
            {formatChallengeScore(privateResult.correctFirstTry, privateResult.questionCount, privateResult.elapsedMs)}
          </p>
          <p className="text-lg text-ink">{PRIVATE_NOTE}</p>
          {place != null ? <p className="text-lg text-ink">{placeLine(place, board.length)}</p> : null}
        </aside>
      ) : null}
      <section className="grid min-w-0 gap-3" aria-label={BOARD_HEADING}>
        <h2 className="text-xl font-semibold text-grove-deep">{BOARD_HEADING}</h2>
        {board.length === 0 ? (
          postedNote ? null : (
            <p className="text-lg text-ink" data-testid="challenge-board-empty">
              {BOARD_EMPTY}
            </p>
          )
        ) : (
          <ol data-testid="challenge-board" className="grid min-w-0 gap-2">
            {board.map((entry, index) => (
              <li
                key={`${entry.username}-${entry.createdAt}`}
                data-testid="challenge-row"
                className="flex min-w-0 items-baseline justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3"
              >
                <span className="min-w-0 break-words text-lg text-ink">
                  <span className="text-ink-soft">{index + 1}. </span>
                  {entry.username}
                </span>
                <span data-testid="challenge-score" className="shrink-0 text-lg font-semibold text-grove-deep">
                  {formatChallengeScore(entry.correctFirstTry, entry.questionCount, entry.elapsedMs)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <ShareResultButton text={shareText} testId="challenge-share" />
      <Link href="/challenge" data-testid="challenge-new" className={`${stackButton} border border-grove text-grove-deep`}>
        Create a new challenge
      </Link>
    </div>
  );
}
