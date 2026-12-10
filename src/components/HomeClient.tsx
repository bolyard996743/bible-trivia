"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeEarnedBar } from "@/components/BadgeEarnedBar";
import { BadgeShelf } from "@/components/BadgeShelf";
import { ChristmasGreeting, ChristmasSnow } from "@/components/ChristmasDecor";
import { ChristmasVerse } from "@/components/ChristmasVerse";
import { countCatalogBadges, countEarnedBadges } from "@/lib/game/badges";
import type { MascotLine, Question } from "@/lib/game/types";
import { loadPlayedDays } from "@/lib/account/daily-plays";
import { ACCOUNT_DELETED_MESSAGE } from "@/lib/account/delete-account-copy";
import { savePlayerState } from "@/lib/account/repository";
import { impliedDays, recordFromDays, sameDaily } from "@/lib/play/daily-streak";
import type { ChristmasVerseView } from "@/lib/christmas";
import { seasonClock, seasonFor } from "@/lib/season";
import { todayKey } from "@/lib/storage";
import { useProfile } from "@/lib/use-profile";

export function HomeClient({
  questions,
  accountDeleted = false,
  nowIso,
  verse = null,
  reducedMotion: reducedMotionProp,
}: {
  questions: Question[];
  /** Kept so existing callers can pass guide lines. Home no longer speaks them. */
  lines?: MascotLine[];
  accountDeleted?: boolean;
  /** ISO instant for the seasonal clock. Tests and `?asOf=` inject this. */
  nowIso?: string;
  verse?: ChristmasVerseView | null;
  /** When set, Home does not read the motion preference. Tests use this. */
  reducedMotion?: boolean;
}) {
  const router = useRouter();
  const { state, ready } = useProfile();
  const [motion, setMotion] = useState(reducedMotionProp ?? false);

  useEffect(() => {
    if (!ready) return;
    if (accountDeleted && !state?.placementComplete) return;
    if (!state) {
      router.replace("/profile");
      return;
    }
    if (!state.placementComplete) {
      router.replace("/placement");
      return;
    }
    const today = todayKey();
    if (state.lastVisitedOn === today) return;
    savePlayerState({ ...state, lastVisitedOn: today });
  }, [accountDeleted, ready, state, router]);

  useEffect(() => {
    if (reducedMotionProp !== undefined || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setMotion(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [reducedMotionProp]);

  useEffect(() => {
    if (!state || state.ageGroup === "child") return;
    let active = true;
    void loadPlayedDays().then((days) => {
      if (!active || !days) return;
      const next = recordFromDays([...days, ...impliedDays(state.dailyPlay)], state.dailyPlay?.welcomeOn ?? null);
      if (next && state.dailyPlay) next.best = Math.max(next.best, state.dailyPlay.best);
      if (!next || sameDaily(next, state.dailyPlay)) return;
      savePlayerState({ ...state, dailyPlay: next });
    });
    return () => {
      active = false;
    };
  }, [state]);

  const now = seasonClock(nowIso);
  const season = seasonFor(now);
  const reducedMotion = reducedMotionProp ?? motion;

  if (!ready) return null;
  if (accountDeleted && !state?.placementComplete) {
    return (
      <section className="relative grid gap-5" data-testid="account-deleted" data-season={season}>
        <ChristmasSnow now={now} reducedMotion={reducedMotion} />
        <div className="relative z-10 grid gap-5">
          <h1 className="text-3xl font-semibold text-grove-deep">Home</h1>
          <ChristmasGreeting now={now} mascot={null} />
          <ChristmasVerse now={now} verse={verse} />
          <p className="text-lg text-ink">{ACCOUNT_DELETED_MESSAGE}</p>
          <Link href="/profile" className="tap inline-flex items-center justify-center rounded-2xl bg-grove px-4 text-lg font-semibold text-white">
            Choose a guide
          </Link>
        </div>
      </section>
    );
  }
  if (!state?.placementComplete) return null;

  return (
    <section className="relative" data-season={season} data-testid="home-shelf">
      <ChristmasSnow now={now} reducedMotion={reducedMotion} />
      <div className="relative z-10 grid min-w-0 gap-5">
        {accountDeleted ? (
          <p className="text-lg text-ink" data-testid="account-deleted">
            {ACCOUNT_DELETED_MESSAGE}
          </p>
        ) : null}
        <BadgeEarnedBar earned={countEarnedBadges(state.progress)} total={countCatalogBadges()} />
        <BadgeShelf progress={state.progress} questions={questions} dailyBadges={state.dailyBadges} />
      </div>
    </section>
  );
}
