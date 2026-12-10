"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { gradeVerseChallengeAction, openVerseChallengeAction } from "@/app/daily/actions";
import { FetchedPassage } from "@/components/FetchedPassage";
import { prefetchPassages } from "@/lib/bible/passage-client";
import { MascotMark } from "@/components/MascotMark";
import { PromptText } from "@/components/PromptText";
import { ShareResultButton } from "@/components/ShareResultButton";
import { VerseStreakPill } from "@/components/VerseStreakPill";
import { chicagoDateKey } from "@/lib/devotion/date";
import type { VerseAsk } from "@/lib/game/verse-challenge";
import {
  VERSE_CHALLENGE_CORRECT,
  VERSE_CHALLENGE_DONE,
  VERSE_CHALLENGE_MISS,
  VERSE_CHALLENGE_TITLE,
  VERSE_CHALLENGE_TOMORROW,
  readVerseChallenge,
  recordVerseChallengeAttempt,
  type VerseChallengeRecord,
} from "@/lib/game/verse-challenge-store";
import { MASCOTS } from "@/lib/game/types";
import { matchTypography } from "@/lib/game/typography";
import { playAnswerSound } from "@/lib/play/feedback-sound";
import { acceptGuardedTap } from "@/lib/play/tap-guard";
import { applyVerseCompletion, sameVerseStreak, visibleVerseStreak } from "@/lib/play/verse-streak";
import { dailyVerseShareText } from "@/lib/share/result-share";
import { useProfile } from "@/lib/use-profile";

export function VerseChallengeMiss({
  refs,
  explanation,
}: {
  refs: string[];
  explanation: string;
}) {
  return (
    <div data-testid="verse-challenge-miss" className="grid min-w-0 gap-4 rounded-3xl border border-gold bg-card p-5">
      <h2 className="text-2xl font-semibold text-grove-deep">{VERSE_CHALLENGE_MISS}</h2>
      <div className="grid min-w-0 gap-3">
        {refs.map((ref) => (
          <FetchedPassage key={ref} reference={ref} />
        ))}
      </div>
      {explanation ? (
        <p data-testid="verse-challenge-explanation" className="text-lg break-words text-ink">
          {matchTypography(explanation)}
        </p>
      ) : null}
    </div>
  );
}

function DoneNote() {
  return (
    <div data-testid="verse-challenge-done" className="grid gap-1">
      <p className="text-lg text-ink">{VERSE_CHALLENGE_DONE}</p>
      <p className="text-lg text-ink">{VERSE_CHALLENGE_TOMORROW}</p>
    </div>
  );
}

export function VerseChallengeClient() {
  const router = useRouter();
  const { state, ready, save } = useProfile();
  const [ask, setAsk] = useState<VerseAsk | null>(null);
  const [record, setRecord] = useState<VerseChallengeRecord | null>(null);
  const [opening, setOpening] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const shownAt = useRef(Date.now());
  const submitted = useRef(false);
  const today = chicagoDateKey(new Date());
  const stage = state?.progress.stage ?? null;
  const ageGroup = state?.ageGroup;
  const placed = Boolean(state?.placementComplete);

  useEffect(() => {
    if (!ready) return;
    if (!state) router.replace("/profile");
    else if (!state.placementComplete) router.replace("/placement");
  }, [ready, state, router]);

  useEffect(() => {
    if (!ready || !placed || !ageGroup) return;
    let active = true;
    let saved: VerseChallengeRecord | null = null;
    try {
      saved = readVerseChallenge(window.localStorage);
    } catch {
      saved = null;
    }
    if (saved?.day === today) {
      setRecord(saved);
      setOpening(false);
      return;
    }
    setOpening(true);
    // Stage, age, and the Chicago day decide the question. A profile reload
    // that does not change those must not cancel this request.
    void openVerseChallengeAction(stage, ageGroup)
      .then((result) => {
        if (!active) return;
        setAsk(result.status === "ready" ? result.ask : null);
        setProblem(result.status === "ready" ? null : "Today's question isn't ready yet. Please try again in a little while.");
      })
      .catch(() => {
        if (active) setProblem("Today's question isn't ready yet. Please try again in a little while.");
      })
      .finally(() => {
        if (active) setOpening(false);
      });
    return () => {
      active = false;
    };
  }, [ready, placed, stage, ageGroup, today]);

  const askRefs = ask?.refs.join("\n") ?? "";
  useEffect(() => {
    if (!askRefs) return;
    prefetchPassages(askRefs.split("\n"));
  }, [askRefs]);

  useEffect(() => {
    if (!state || record?.day !== today) return;
    const next = applyVerseCompletion(state.verseStreak, today);
    if (!next || sameVerseStreak(state.verseStreak, next)) return;
    save({ ...state, verseStreak: next });
  }, [record, save, state, today]);

  if (!ready || !state?.placementComplete) return <p className="text-lg text-ink-soft">Opening…</p>;

  const done = record?.day === today ? record : null;
  const liveStreak = done ? applyVerseCompletion(state.verseStreak, today) : state.verseStreak;
  const streakCount = visibleVerseStreak(liveStreak, today);

  async function choose(choiceId: string) {
    if (!state || !ask || busy || done) return;
    const decision = acceptGuardedTap({
      now: Date.now(),
      shownAt: shownAt.current,
      alreadySubmitted: submitted.current,
    });
    if (!decision.accepted) return;
    submitted.current = true;
    setBusy(true);
    if (ask.refs.length > 0) prefetchPassages(ask.refs);
    const graded = await gradeVerseChallengeAction(state.progress.stage ?? null, state.ageGroup, ask.id, choiceId);
    if (!graded) {
      submitted.current = false;
      setBusy(false);
      setProblem("Please try again in a little while.");
      return;
    }
    playAnswerSound(graded.correct ? "correct" : "miss", state.soundOn);
    let saved = record;
    try {
      const finished = recordVerseChallengeAttempt(window.localStorage, {
        day: today,
        questionId: ask.id,
        correct: graded.correct,
        refs: graded.refs,
        explanation: graded.correct ? "" : graded.explanation,
      });
      saved = finished.record;
      window.dispatchEvent(new Event("bible-trivia-storage"));
    } catch {
      saved = {
        day: today,
        questionId: ask.id,
        correct: graded.correct,
        refs: graded.refs,
        explanation: graded.correct ? "" : graded.explanation,
      };
    }
    setRecord(saved);
    setAsk(null);
    setBusy(false);
  }

  return (
    <section className="grid min-w-0 gap-5" data-testid="verse-challenge">
      <div className="flex min-w-0 items-start gap-3">
        <MascotMark mascot={state.mascot} motion={done?.correct ? "celebrate" : "still"} />
        <div className="grid min-w-0 justify-items-start gap-2">
          <h1 className="text-3xl font-semibold text-grove-deep">{VERSE_CHALLENGE_TITLE}</h1>
          <VerseStreakPill count={streakCount} />
          <p className="text-base text-ink-soft">{MASCOTS[state.mascot].name}</p>
        </div>
      </div>

      {done?.correct ? (
        <div data-testid="verse-challenge-correct" className="grid min-w-0 gap-4 rounded-3xl border border-grove bg-card p-5">
          <h2 className="text-2xl font-semibold text-grove-deep">{VERSE_CHALLENGE_CORRECT}</h2>
          <div className="grid min-w-0 gap-3">
            {done.refs.map((ref) => (
              <FetchedPassage key={ref} reference={ref} />
            ))}
          </div>
          <DoneNote />
        </div>
      ) : null}

      {done && !done.correct ? (
        <div className="grid min-w-0 gap-4">
          <VerseChallengeMiss refs={done.refs} explanation={done.explanation} />
          <DoneNote />
        </div>
      ) : null}

      {!done && opening ? <p className="text-lg text-ink-soft">Opening today’s question…</p> : null}

      {!done && ask ? (
        <div className="grid min-w-0 gap-4 rounded-3xl border border-line bg-card p-5" data-testid="verse-challenge-ask">
          <h2 data-testid="verse-challenge-prompt" className="question-prompt text-2xl leading-snug font-semibold break-words text-ink">
            <PromptText text={ask.prompt} />
          </h2>
          <div className="grid gap-3" role="group" aria-label="Answers">
            {ask.choices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                data-testid={`choice-${choice.id}`}
                disabled={busy}
                onClick={() => void choose(choice.id)}
                className="min-h-12 min-w-0 break-words rounded-2xl border border-line bg-parchment px-4 py-3 text-left text-lg text-ink enabled:hover:border-grove disabled:opacity-70"
              >
                {matchTypography(choice.text)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {done ? <ShareResultButton text={dailyVerseShareText(streakCount)} testId="share-daily" /> : null}

      {problem ? <p className="text-lg text-ink">{problem}</p> : null}

      <Link href="/home" className="tap inline-flex items-center justify-center rounded-2xl border border-line bg-card px-4 text-lg text-ink">
        Back to your path
      </Link>
    </section>
  );
}
