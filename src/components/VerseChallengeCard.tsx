"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { VerseStreakPill } from "@/components/VerseStreakPill";
import { chicagoDateKey } from "@/lib/devotion/date";
import { visibleVerseStreak } from "@/lib/play/verse-streak";
import {
  VERSE_CHALLENGE_DONE,
  VERSE_CHALLENGE_INVITE,
  VERSE_CHALLENGE_OPEN,
  VERSE_CHALLENGE_TITLE,
  VERSE_CHALLENGE_TOMORROW,
  readVerseChallenge,
} from "@/lib/game/verse-challenge-store";
import { useProfile } from "@/lib/use-profile";

export function VerseChallengeCard() {
  const { state, ready } = useProfile();
  const [phase, setPhase] = useState<"opening" | "open" | "done">("opening");

  useEffect(() => {
    const read = () => {
      try {
        const record = readVerseChallenge(window.localStorage);
        setPhase(record?.day === chicagoDateKey(new Date()) ? "done" : "open");
      } catch {
        setPhase("open");
      }
    };
    read();
    window.addEventListener("bible-trivia-storage", read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("bible-trivia-storage", read);
      window.removeEventListener("storage", read);
    };
  }, [state]);

  if (ready && !state?.placementComplete) return null;

  const streakCount = state ? visibleVerseStreak(state.verseStreak, chicagoDateKey(new Date())) : 0;

  return (
    <article data-testid="verse-challenge-card" aria-label={VERSE_CHALLENGE_TITLE} className="grid min-w-0 gap-3 rounded-3xl border border-line bg-card p-4">
      <div className="grid min-w-0 justify-items-start gap-2">
        <h2 className="text-xl font-semibold text-grove-deep">{VERSE_CHALLENGE_TITLE}</h2>
        <VerseStreakPill count={streakCount} />
      </div>
      {phase === "done" ? (
        <div className="grid gap-1" data-testid="verse-challenge-done">
          <p className="text-lg text-ink">{VERSE_CHALLENGE_DONE}</p>
          <p className="text-lg text-ink">{VERSE_CHALLENGE_TOMORROW}</p>
        </div>
      ) : phase === "open" && ready && state?.placementComplete ? (
        <div className="grid gap-3">
          <p className="text-lg text-ink">{VERSE_CHALLENGE_INVITE}</p>
          <Link
            href="/daily"
            data-testid="verse-challenge-open"
            className="tap inline-flex min-w-0 items-center justify-center rounded-2xl bg-grove px-4 text-lg font-semibold text-white"
          >
            {VERSE_CHALLENGE_OPEN}
          </Link>
        </div>
      ) : (
        <p className="text-lg text-ink-soft">Opening…</p>
      )}
    </article>
  );
}
