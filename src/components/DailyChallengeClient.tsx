"use client";

import { useEffect } from "react";
import { FetchedPassage } from "@/components/FetchedPassage";
import { DAILY_MISS_HEADING, DAILY_MISS_NOTE } from "@/lib/game/daily-challenge";
import { rememberMissedVersesHere } from "@/lib/play/missed-verses";

export function DailyMissPanel({ refs }: { refs: string[] }) {
  const listed = refs.join("\n");
  useEffect(() => {
    try {
      rememberMissedVersesHere(listed.split("\n"));
    } catch {
      // A blocked browser still shows the verse for this miss.
    }
  }, [listed]);

  return (
    <div data-testid="daily-miss" className="grid min-w-0 gap-4 rounded-3xl border border-gold bg-card p-5">
      <h2 className="text-2xl font-semibold text-grove-deep">{DAILY_MISS_HEADING}</h2>
      <div className="grid min-w-0 gap-3">
        {refs.map((ref) => (
          <FetchedPassage key={ref} reference={ref} />
        ))}
      </div>
      <p className="text-lg text-ink">{DAILY_MISS_NOTE}</p>
    </div>
  );
}
