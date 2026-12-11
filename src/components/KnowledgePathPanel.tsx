"use client";

import { useEffect, useRef, useState } from "react";
import { WeeklyGoalRing } from "@/components/WeeklyGoalRing";
import { ChristmasGreeting } from "@/components/ChristmasDecor";
import { KnowledgePath } from "@/components/KnowledgePath";
import { MascotMark } from "@/components/MascotMark";
import { StreakFlame } from "@/components/StreakFlame";
import { PATH_PRIVACY } from "@/lib/copy";
import { knowledgeStage, pickMascotLine } from "@/lib/game";
import { currentSection } from "@/lib/game/progression";
import { MASCOTS, type MascotLine, type Question } from "@/lib/game/types";
import { shouldWelcomeBack, visibleDailyStreak, WELCOME_BACK } from "@/lib/play/daily-streak";
import { readWeeklyCount } from "@/lib/play/weekly-goal";
import { seasonClock, seasonFor, seasonGreeting } from "@/lib/season";
import { todayKey } from "@/lib/storage";
import { useProfile } from "@/lib/use-profile";

/** The path block that used to open Home. Play shows it before a session starts. */
export function KnowledgePathPanel({
  questions,
  lines,
  nowIso,
  reducedMotion: reducedMotionProp,
}: {
  questions: Question[];
  lines: MascotLine[];
  nowIso?: string;
  reducedMotion?: boolean;
}) {
  const { state, ready } = useProfile();
  const [weeklyCount, setWeeklyCount] = useState(0);
  const [motion, setMotion] = useState(reducedMotionProp ?? false);
  const visitOnArrival = useRef<string | null | undefined>(undefined);
  if (state && visitOnArrival.current === undefined) {
    visitOnArrival.current = state.lastVisitedOn;
  }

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

  if (!ready || !state?.placementComplete) return null;

  const now = seasonClock(nowIso);
  const reducedMotion = reducedMotionProp ?? motion;
  const stage = state.progress.stage ?? knowledgeStage(state.progress.cycle, state.progress.tier);
  const section = currentSection(questions, state.progress);
  const returning = visitOnArrival.current != null && visitOnArrival.current !== todayKey();
  // December is one line. It replaces the daily-return or encouragement line.
  const greeting = seasonGreeting(seasonFor(now), state.mascot);
  const line = greeting
    ? null
    : pickMascotLine(
        lines,
        state.mascot,
        returning ? "daily_return" : "encouragement_general",
        state.ageGroup,
        { random: () => 0 },
      );

  return (
    <div className="grid min-w-0 gap-4" data-testid="knowledge-path">
      <div>
        <h1 className="text-2xl font-semibold text-grove-deep">Your Knowledge Path</h1>
        <p className="mt-1 text-base text-ink-soft">{PATH_PRIVACY}</p>
      </div>
      <div className="flex min-w-0 gap-3">
        <MascotMark mascot={state.mascot} />
        <div className="min-w-0">
          <StreakFlame count={visibleDailyStreak(state.dailyPlay, todayKey())} grow />
          <p className="min-w-0 text-lg text-ink [overflow-wrap:anywhere]" data-testid="mascot-speech">
            <span className="block text-base text-ink-soft">{MASCOTS[state.mascot].name}</span>
            {greeting ? <ChristmasGreeting now={now} mascot={state.mascot} /> : line?.text}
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
  );
}
