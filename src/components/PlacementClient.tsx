"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { QuestionSession } from "@/components/QuestionSession";
import { MascotMark } from "@/components/MascotMark";
import { pickMascotLine, scorePlacement, selectPlacementQuestions } from "@/lib/game";
import { showDifficultyLabels } from "@/lib/dev-flags";
import { questionMarkers, recordClear } from "@/lib/game/ladder";
import {
  clearPlacementDraft,
  PLACEMENT_DRAFT_KEY,
  readPlacementDraft,
  restorePlacementSession,
  writePlacementDraft,
  type PlacementSession,
} from "@/lib/game/placement-draft";
import type { GameProgress, MascotLine, Question } from "@/lib/game/types";
import { MASCOTS } from "@/lib/game/types";
import { emptyProgress } from "@/lib/game/progression";
import { savePlayerState } from "@/lib/account/repository";
import { pathAfterOnboarding } from "@/lib/onboarding-return";
import { useProfile } from "@/lib/use-profile";
import type { LocalBucket } from "@/lib/storage";

function freshSession(questions: Question[]): PlacementSession {
  return {
    started: false,
    index: 0,
    questions: selectPlacementQuestions(questions),
    attempts: [],
    missCounts: {},
  };
}

function browserStorage(): LocalBucket | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function PlacementClient({
  questions,
  lines,
  audioFiles,
}: {
  questions: Question[];
  lines: MascotLine[];
  audioFiles: string[];
}) {
  const router = useRouter();
  const search = useSearchParams();
  const { state, ready } = useProfile();
  const quizKey = useMemo(() => selectPlacementQuestions(questions).map((question) => question.id).join("|"), [questions]);
  const catalogRef = useRef(questions);
  catalogRef.current = questions;
  const [session, setSession] = useState<PlacementSession | null>(null);
  const finishing = useRef(false);

  useEffect(() => {
    const catalog = catalogRef.current;
    const storage = browserStorage();
    const draft = storage ? readPlacementDraft(storage) : null;
    const restored = draft ? restorePlacementSession(catalog, draft) : null;
    if (storage && !restored) {
      try {
        if (storage.getItem(PLACEMENT_DRAFT_KEY)) clearPlacementDraft(storage);
      } catch {
        // A blocked read still starts a fresh quiz.
      }
    }
    setSession(restored ?? freshSession(catalog));
  }, [quizKey]);

  useEffect(() => {
    if (!ready) return;
    if (!state) router.replace("/profile");
    else if (state.placementComplete && !finishing.current) {
      const storage = browserStorage();
      if (storage) clearPlacementDraft(storage);
      router.replace("/home");
    }
  }, [ready, state, router]);

  function persist(next: PlacementSession) {
    setSession(next);
    const storage = browserStorage();
    if (!storage) return;
    if (!next.started) {
      clearPlacementDraft(storage);
      return;
    }
    writePlacementDraft(storage, next);
  }

  if (!ready || !session) return null;
  if (!state || (state.placementComplete && !finishing.current)) return null;

  const intro = pickMascotLine(lines, state.mascot, "placement_intro", state.ageGroup, { random: () => 0 });
  const question = session.questions[session.index];

  if (!session.started || !question) {
    return (
      <section className="grid gap-5">
        <h1 className="text-3xl font-semibold text-grove-deep">A short placement</h1>
        <div className="flex gap-3 rounded-3xl border border-line bg-card p-5">
          <MascotMark mascot={state.mascot} size="lg" />
          <div>
            <p className="text-base text-ink-soft">{MASCOTS[state.mascot].name}</p>
            <p className="text-lg text-ink">{intro?.text}</p>
          </div>
        </div>
        <p className="text-lg text-ink">
          {session.questions.length} questions help us find a starting place. This is not something you can fail. If you miss one, we learn it together before moving on. Only your first try shapes where you begin.
        </p>
        <button
          type="button"
          onClick={() => persist({ ...session, started: true, index: 0 })}
          className="rounded-2xl bg-grove px-4 text-lg font-semibold text-white"
        >
          I&apos;m ready to begin
        </button>
      </section>
    );
  }

  const markers = questionMarkers({
    review: false,
    tier: question.tier,
    showDifficulty: showDifficultyLabels(state.showDifficulty === true, search.toString()),
  });

  return (
    <QuestionSession
      key={question.id}
      question={question}
      ageGroup={state.ageGroup}
      mascot={state.mascot}
      lines={lines}
      soundOn={state.soundOn}
      audioFiles={audioFiles}
      progressLabel={`Placement ${session.index + 1} of ${session.questions.length}`}
      difficultyLabel={markers.difficulty}
      goalSource="placement"
      onContinue={({ firstAttemptCorrect, missCount }) => {
        if (finishing.current) return;
        const nextAttempts = [
          ...session.attempts,
          { questionId: question.id, tier: question.tier, firstAttemptCorrect },
        ];
        const nextMisses = { ...session.missCounts, [question.id]: missCount };
        if (session.index + 1 < session.questions.length) {
          persist({
            ...session,
            attempts: nextAttempts,
            missCounts: nextMisses,
            index: session.index + 1,
          });
          return;
        }
        finishing.current = true;
        const result = scorePlacement(nextAttempts);
        const storage = browserStorage();
        if (storage) clearPlacementDraft(storage);
        const placementIds = nextAttempts.map((attempt) => attempt.questionId);
        let progress: GameProgress = {
          ...emptyProgress(result.cycle, result.tier),
          stage: result.stage,
          mapOrigin: result.stage,
          missCounts: nextMisses,
          masteredIds: placementIds,
          placementIds,
        };
        for (const attempt of nextAttempts) {
          if (!attempt.firstAttemptCorrect) continue;
          const answered = session.questions.find((item) => item.id === attempt.questionId);
          if (answered) progress = recordClear(progress, answered, true);
        }
        savePlayerState({
          ...state,
          placementComplete: true,
          placement: {
            cycle: result.cycle,
            tier: result.tier,
            earned: result.earned,
            possible: result.possible,
            stage: result.stage,
          },
          progress,
          celebration: null,
        });
        router.push(pathAfterOnboarding(true, "/results"));
      }}
    />
  );
}
