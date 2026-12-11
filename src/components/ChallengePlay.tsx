"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChallengeBoard } from "@/components/ChallengeBoard";
import { FetchedPassage } from "@/components/FetchedPassage";
import { PromptText } from "@/components/PromptText";
import { ShareResultButton } from "@/components/ShareResultButton";
import { prefetchPassages } from "@/lib/bible/passage-client";
import { elapsedBetween, formatChallengeScore, publicUsername, scoreboardProfile } from "@/lib/challenge/board";
import {
  ALREADY_LISTED,
  CHALLENGE_MISSING,
  CORRECT_HEADING,
  GROUP_CHALLENGE_LABEL,
  MISS_HEADING,
  MISS_NOTE,
  challengeShareText,
  isChallengeCode,
  postedLine,
} from "@/lib/challenge/copy";
import { readLocalChallengeResult, writeLocalChallengeResult } from "@/lib/challenge/local-result";
import { readOwnScoreboardProfile, syncUsernameToDevice } from "@/lib/challenge/poster";
import type { ChallengeAnswer, ChallengeBoardEntry, ChallengeGrade, ChallengeOpenResult, ChallengeSubmitResult } from "@/lib/challenge/types";
import { matchTypography } from "@/lib/game/typography";
import { getSupabaseBrowserClient } from "@/lib/account/supabase";
import { useAgeGate, useSignedIn } from "@/lib/account/use-access";
import { rememberReturnPath } from "@/lib/onboarding-return";
import { useProfile } from "@/lib/use-profile";
import { gradeChallengeAction, openChallengeAction, submitChallengeAction } from "@/app/challenge/actions";

type Phase =
  | { name: "loading" }
  | { name: "problem"; message: string }
  | { name: "ask"; index: number }
  | { name: "feedback"; index: number; correct: boolean; refs: string[]; last: boolean }
  | { name: "done"; correct: number; elapsed: number; total: number; posted: boolean; note: string | null; hidePrivate: boolean };

export type ChallengePorts = {
  open: (code: string, accessToken?: string | null) => Promise<ChallengeOpenResult>;
  grade: (code: string, questionId: string, choiceId: string) => Promise<ChallengeGrade | null>;
  submit: (input: {
    code: string;
    answers: ChallengeAnswer[];
    elapsedMs: number;
    accessToken: string | null;
  }) => Promise<ChallengeSubmitResult>;
};

const defaultPorts: ChallengePorts = {
  open: openChallengeAction,
  grade: gradeChallengeAction,
  submit: submitChallengeAction,
};

const quietLink =
  "tap inline-flex w-full min-w-0 max-w-full items-center justify-center rounded-2xl border border-grove px-4 py-3 text-center text-lg font-semibold break-words text-grove-deep";

async function currentToken(): Promise<string | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;
  const session = await supabase.auth.getSession();
  return session.data.session?.access_token ?? null;
}

function refsForPhase(opened: ChallengeOpenResult | null, phase: Phase): string {
  if (!opened || opened.status !== "ready") return "";
  if (phase.name === "feedback") return phase.refs.join("\n");
  if (phase.name !== "ask") return "";
  return (opened.asks[phase.index]?.refs ?? []).join("\n");
}

export function ChallengePlay({ code, ports = defaultPorts }: { code: string; ports?: ChallengePorts }) {
  const router = useRouter();
  const { state, ready } = useProfile();
  const gate = useAgeGate();
  const auth = useSignedIn();
  const [opened, setOpened] = useState<ChallengeOpenResult | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [board, setBoard] = useState<ChallengeBoardEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const startedAt = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const correctRef = useRef(0);
  const answersRef = useRef<ChallengeAnswer[]>([]);
  const finishing = useRef(false);
  const roundStarted = useRef(false);
  const viewer = useRef({ under13: false, signedIn: false, username: null as string | null });
  viewer.current = {
    under13: Boolean(gate.value?.under13),
    signedIn: Boolean(auth.email),
    username: state?.username ?? null,
  };

  useEffect(() => {
    if (!ready || !gate.ready) return;
    if (state?.placementComplete) return;
    if (isChallengeCode(code)) rememberReturnPath(`/challenge/${code}`);
    if (!state) router.replace("/profile");
    else router.replace("/placement");
  }, [code, gate.ready, ready, router, state]);

  useEffect(() => {
    if (!auth.ready || !gate.ready) return;
    let active = true;
    const under13 = Boolean(gate.value?.under13);
    const signedIn = Boolean(auth.email);
    void (async () => {
      const token = !under13 && signedIn ? await currentToken() : null;
      const result = await ports.open(code, token);
      if (!active) return;
      setOpened(result);
      if (result.status === "ready") setBoard(result.board);
    })().catch(() => {
      if (active) setOpened({ status: "unavailable", message: "Please try again in a little while." });
    });
    return () => {
      active = false;
    };
  }, [auth.email, auth.ready, code, gate.ready, gate.value?.under13, ports]);

  useEffect(() => {
    if (!opened || !auth.ready || !gate.ready || roundStarted.current) return;
    roundStarted.current = true;
    if (opened.status !== "ready") {
      setPhase({ name: "problem", message: opened.message });
      return;
    }
    const under13 = Boolean(gate.value?.under13);
    const signedIn = Boolean(auth.email);
    const local = !signedIn || under13 ? readLocalChallengeResult(code) : null;
    const prior = opened.played ?? local;
    if (prior) {
      const posted = (Boolean(opened.played) && signedIn && !under13) || Boolean(opened.postedAs);
      const playedName = opened.played?.username || opened.postedAs || null;
      const ownScore = formatChallengeScore(prior.correctFirstTry, prior.questionCount, prior.elapsedMs);
      const note = posted && playedName ? `${postedLine(playedName)} ${ownScore}` : posted ? `Your score is saved. ${ownScore}` : null;
      setPhase({
        name: "done",
        correct: prior.correctFirstTry,
        elapsed: prior.elapsedMs,
        total: prior.questionCount,
        posted,
        note,
        hidePrivate: posted,
      });
      return;
    }
    if (opened.boardFirst) {
      setPhase({ name: "done", correct: 0, elapsed: 0, total: opened.questionCount, posted: false, note: null, hidePrivate: true });
      return;
    }
    if (opened.asks.length === 0) {
      setPhase({ name: "problem", message: CHALLENGE_MISSING });
      return;
    }
    setPhase({ name: "ask", index: 0 });
  }, [auth.email, auth.ready, code, gate.ready, gate.value?.under13, opened]);

  const askRefs = refsForPhase(opened, phase);
  useEffect(() => {
    if (!askRefs) return;
    prefetchPassages(askRefs.split("\n").filter((ref) => ref.length > 0));
  }, [askRefs]);

  if (!ready || !state?.placementComplete || !gate.ready || !auth.ready) return <p className="text-lg text-ink-soft">Opening…</p>;
  if (phase.name === "ask" && phase.index === 0 && startedAt.current == null) startedAt.current = Date.now();

  const shareText = challengeShareText(code);
  const readyChallenge = opened?.status === "ready" ? opened : null;
  const ask = phase.name === "ask" || phase.name === "feedback" ? readyChallenge?.asks[phase.index] : null;

  async function choose(choiceId: string) {
    if (phase.name !== "ask" || busy || !ask || !readyChallenge) return;
    const index = phase.index;
    const total = ask.total;
    const questionId = ask.id;
    setBusy(true);
    const graded = await ports.grade(code, questionId, choiceId);
    setBusy(false);
    if (!graded) return;
    answersRef.current = [...answersRef.current, { questionId, choiceId }];
    if (graded.correct) correctRef.current += 1;
    const last = index + 1 >= total;
    if (last) elapsedRef.current = elapsedBetween(startedAt.current ?? Date.now(), Date.now());
    setPhase({ name: "feedback", index, correct: graded.correct, refs: graded.refs, last });
  }

  async function finish() {
    if (finishing.current || !readyChallenge) return;
    finishing.current = true;
    const elapsed = elapsedRef.current;
    const correct = correctRef.current;
    const current = viewer.current;
    let note: string | null = null;
    let posted = false;
    let nextBoard = board;
    let name = publicUsername(current.username);
    const privatePlay = current.under13 || !current.signedIn;
    if (privatePlay) {
      writeLocalChallengeResult(code, {
        correctFirstTry: correct,
        questionCount: readyChallenge.questionCount,
        elapsedMs: elapsed,
      });
    } else {
      const profileRead = readOwnScoreboardProfile();
      const tokenRead = currentToken();
      const server = await profileRead;
      const allowed = server ? scoreboardProfile(server) : null;
      if (allowed?.ok) {
        name = allowed.username;
        syncUsernameToDevice(allowed.username);
      }
      // A missing read still submits. The server regrades and applies the profile gate.
      // A profile that is a child, or has no allowed username, does not.
      if (!allowed || allowed.ok) {
        const token = await tokenRead;
        const result = await ports.submit({
          code,
          answers: answersRef.current,
          elapsedMs: elapsed,
          accessToken: token,
        });
        nextBoard = result.board;
        posted = result.posted;
        if (result.reason === "duplicate") note = ALREADY_LISTED;
        else if (result.posted && name) note = postedLine(name);
      }
    }
    setBoard(nextBoard);
    setPhase({
      name: "done",
      correct,
      elapsed,
      total: readyChallenge.questionCount,
      posted,
      note,
      hidePrivate: posted,
    });
  }

  return (
    <section className="grid min-w-0 max-w-full gap-5" data-testid="challenge-play">
      <div className="grid min-w-0 gap-1">
        <p className="text-base text-ink-soft">{GROUP_CHALLENGE_LABEL}</p>
        <h1 className="text-3xl font-semibold break-words text-grove-deep" data-testid="challenge-source">
          {readyChallenge?.label ?? GROUP_CHALLENGE_LABEL}
        </h1>
        {readyChallenge ? (
          <p className="text-lg text-ink" data-testid="challenge-count">
            {readyChallenge.questionCount === 1 ? "1 question" : `${readyChallenge.questionCount} questions`}
          </p>
        ) : null}
      </div>

      {phase.name === "loading" ? <p className="text-lg text-ink-soft">Opening this challenge…</p> : null}
      {phase.name === "problem" ? (
        <div className="grid min-w-0 gap-4">
          <p className="text-lg text-ink" data-testid="challenge-problem">
            {phase.message}
          </p>
          <Link href="/challenge" className={quietLink}>
            Create a new challenge
          </Link>
        </div>
      ) : null}

      {phase.name === "ask" && ask ? (
        <div className="grid min-w-0 gap-4 rounded-3xl border border-line bg-card p-5" data-testid="challenge-ask">
          <p data-testid="challenge-progress" className="text-base text-ink-soft">
            Question {ask.index + 1} of {ask.total}
          </p>
          <h2 className="question-prompt text-2xl leading-snug font-semibold break-words text-ink">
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

      {phase.name === "feedback" ? (
        <div className="grid min-w-0 gap-4">
          {phase.correct ? (
            <div data-testid="challenge-correct" className="grid min-w-0 gap-3 rounded-3xl border border-grove bg-card p-5">
              <h2 className="text-2xl font-semibold text-grove-deep">{CORRECT_HEADING}</h2>
            </div>
          ) : (
            <div data-testid="challenge-miss" className="grid min-w-0 gap-4 rounded-3xl border border-gold bg-card p-5">
              <h2 className="text-2xl font-semibold text-grove-deep">{MISS_HEADING}</h2>
              <div className="grid min-w-0 gap-3">
                {phase.refs.map((ref) => (
                  <FetchedPassage key={ref} reference={ref} quiet />
                ))}
              </div>
              <p className="text-lg text-ink">{MISS_NOTE}</p>
            </div>
          )}
          <button
            type="button"
            data-testid="challenge-continue"
            onClick={() => {
              if (phase.last) void finish();
              else setPhase({ name: "ask", index: phase.index + 1 });
            }}
            className="tap inline-flex w-full min-w-0 items-center justify-center rounded-2xl bg-grove px-4 py-3 text-lg font-semibold text-white"
          >
            Continue
          </button>
        </div>
      ) : null}

      {phase.name === "done" && readyChallenge ? (
        <ChallengeBoard
          entries={board}
          privateResult={
            phase.hidePrivate
              ? null
              : { correctFirstTry: phase.correct, questionCount: phase.total, elapsedMs: phase.elapsed }
          }
          shareText={shareText}
          postedNote={phase.note}
        />
      ) : null}

      {phase.name === "ask" || phase.name === "feedback" ? (
        <div className="grid min-w-0 gap-3">
          <ShareResultButton text={shareText} testId="challenge-share" />
          <Link href="/challenge" data-testid="challenge-new" className={quietLink}>
            Create a new challenge
          </Link>
        </div>
      ) : null}
    </section>
  );
}
