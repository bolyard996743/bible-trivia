"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AddToHomeBanner } from "@/components/AddToHomeScreen";
import { BadgeEarnedBar } from "@/components/BadgeEarnedBar";
import { WeeklyGoalRing } from "@/components/WeeklyGoalRing";
import { BadgeShelf } from "@/components/BadgeShelf";
import { ChristmasGreeting, ChristmasSnow } from "@/components/ChristmasDecor";
import { ChristmasVerse } from "@/components/ChristmasVerse";
import { KnowledgePath } from "@/components/KnowledgePath";
import { MascotMark } from "@/components/MascotMark";
import { StreakFlame } from "@/components/StreakFlame";
import { PATH_PRIVACY } from "@/lib/copy";
import { knowledgeStage, pickMascotLine } from "@/lib/game";
import { countCatalogBadges, countEarnedBadges } from "@/lib/game/badges";
import { currentSection } from "@/lib/game/progression";
import { MASCOTS, type MascotLine, type Question } from "@/lib/game/types";
import { loadPlayedDays } from "@/lib/account/daily-plays";
import { ACCOUNT_DELETED_MESSAGE } from "@/lib/account/delete-account-copy";
import { savePlayerState } from "@/lib/account/repository";
import { impliedDays, recordFromDays, sameDaily, shouldWelcomeBack, visibleDailyStreak, WELCOME_BACK } from "@/lib/play/daily-streak";
import { readWeeklyCount } from "@/lib/play/weekly-goal";
import type { ChristmasVerseView } from "@/lib/christmas";
import { seasonClock, seasonFor } from "@/lib/season";
import { todayKey } from "@/lib/storage";
import { useProfile } from "@/lib/use-profile";

export function HomeClient({
  questions,
  lines,
  accountDeleted = false,
  nowIso,
  verse = null,
  reducedMotion: reducedMotionProp,
}: {
  questions: Question[];
  lines: MascotLine[];
  accountDeleted?: boolean;
  /** ISO instant for the seasonal clock. Tests and `?asOf=` inject this. */
  nowIso?: string;
  verse?: ChristmasVerseView | null;
  /** When set, Home does not read the motion preference. Tests use this. */
  reducedMotion?: boolean;
}) {
  const router = useRouter();
  const { state, ready } = useProfile();
  const [weeklyCount, setWeeklyCount] = useState(0);
  const [motion, setMotion] = useState(reducedMotionProp ?? false);
  const visitOnArrival = useRef<string | null | undefined>(undefined);
  if (state && visitOnArrival.current === undefined) {
    visitOnArrival.current = state.lastVisitedOn;
  }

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
    try {
      setWeeklyCount(readWeeklyCount(window.localStorage, new Date()));
    } catch {
      setWeeklyCount(0);
    }
    if (reducedMotionProp !== undefined || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setMotion(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [reducedMotionProp, state]);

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

  if (!ready) return <p className="text-lg text-ink-soft">Opening…</p>;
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
  if (!state?.placementComplete) return <p className="text-lg text-ink-soft">Opening…</p>;

  const stage = state.progress.stage ?? knowledgeStage(state.progress.cycle, state.progress.tier);
  const section = currentSection(questions, state.progress);
  const returning = visitOnArrival.current != null && visitOnArrival.current !== todayKey();
  const line = pickMascotLine(
    lines,
    state.mascot,
    returning ? "daily_return" : "encouragement_general",
    state.ageGroup,
    { random: () => 0 },
  );

  return (
    <section className="relative" data-season={season}>
      <ChristmasSnow now={now} reducedMotion={reducedMotion} />
      <div className="relative z-10 grid gap-5">
        {accountDeleted ? (
          <p className="text-lg text-ink" data-testid="account-deleted">
            {ACCOUNT_DELETED_MESSAGE}
          </p>
        ) : null}
        <div className="grid gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-grove-deep">Your Knowledge Path</h1>
            <p className="mt-1 text-base text-ink-soft">{PATH_PRIVACY}</p>
          </div>
          <div className="flex min-w-0 gap-3">
            <MascotMark mascot={state.mascot} />
            <div className="min-w-0">
              <StreakFlame count={visibleDailyStreak(state.dailyPlay, todayKey())} grow />
              <p className="min-w-0 text-lg text-ink [overflow-wrap:anywhere]">
                <span className="block text-base text-ink-soft">{MASCOTS[state.mascot].name}</span>
                <ChristmasGreeting now={now} mascot={state.mascot} />
                {line?.text}
              </p>
            </div>
          </div>
          {shouldWelcomeBack(state.dailyPlay, todayKey()) ? (
            <p data-testid="welcome-back" className="text-lg text-ink">
              {WELCOME_BACK}
            </p>
          ) : null}
          <KnowledgePath progress={{ ...state.progress, stage }} variant="reached" />
          <div className="grid gap-2 text-lg">
            <p data-testid="path-position">
              {stage} · Cycle {state.progress.cycle}
            </p>
            <p>{section ? `Current section: ${section}` : "More of this part is still being written."}</p>
            <WeeklyGoalRing count={weeklyCount} reducedMotion={reducedMotion} />
            <p data-testid="streak">
              {state.progress.streak > 0
                ? `Streak: ${state.progress.streak} first-try correct in a row`
                : "Streak: a new one starts with the next question you know on the first try. No rush."}
            </p>
          </div>
        </div>
        <ChristmasVerse now={now} verse={verse} />
        <BadgeEarnedBar earned={countEarnedBadges(state.progress)} total={countCatalogBadges()} />
        <BadgeShelf progress={state.progress} questions={questions} dailyBadges={state.dailyBadges} />
        <div className="grid gap-3">
          <Link href="/play" className="tap inline-flex items-center justify-center rounded-2xl bg-grove px-4 text-lg font-semibold text-white">
            Play
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Link href="/path" data-testid="stage-map-link" className="tap inline-flex min-w-0 items-center justify-center rounded-2xl border border-grove px-3 text-center text-lg text-grove-deep">
              Stage map
            </Link>
            <Link href="/daily" data-testid="daily-link" className="tap inline-flex min-w-0 items-center justify-center rounded-2xl border border-grove px-3 text-center text-lg text-grove-deep">
              Daily question
            </Link>
          </div>
          <Link
            href="/donate"
            data-testid="home-donate"
            className="tap inline-flex min-w-11 items-center justify-center px-3 text-lg text-grove-deep underline"
          >
            Donate
          </Link>
        </div>
        <AddToHomeBanner />
      </div>
    </section>
  );
}
