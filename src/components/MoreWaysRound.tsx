"use client";

import { useEffect, useState } from "react";
import { HubExit } from "@/components/PlayHub";
import { QuestionSession } from "@/components/QuestionSession";
import type { MascotLine, Question } from "@/lib/game/types";
import {
  catalogBooks,
  catalogTopics,
  LIGHTNING_EMPTY,
  LIGHTNING_NOTE,
  LIGHTNING_SECONDS,
  LIGHTNING_TITLE,
  lightningQuestions,
  lightningSummary,
  missedQuestions,
  PICKER_NOTE,
  PICKER_TITLE,
  questionsForBook,
  questionsForTopic,
  REVIEW_DONE,
  REVIEW_EMPTY,
  REVIEW_NOTE,
  ROUND_DONE,
} from "@/lib/play/more-ways";
import type { StoredState } from "@/lib/storage";

type ExtraMode = "review" | "picker" | "lightning";

type Focus = { kind: "book" | "topic"; id: string; label: string } | null;

const choiceButton =
  "tap inline-flex w-full min-w-0 max-w-full items-center justify-center rounded-2xl border border-grove px-4 py-3 text-center text-lg break-words text-grove-deep";

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  return reduced;
}

function QuietNote({ testId, title, body }: { testId: string; title: string; body: string }) {
  return (
    <section className="grid min-w-0 gap-3" data-testid={testId}>
      <h1 className="text-2xl font-semibold text-grove-deep">{title}</h1>
      <p className="text-lg text-ink">{body}</p>
    </section>
  );
}

function RoundQuestions({
  questions,
  lines,
  audioFiles,
  state,
  label,
  closeOnMiss,
  onFinished,
  onResult,
}: {
  questions: Question[];
  lines: MascotLine[];
  audioFiles: string[];
  state: StoredState;
  label: string;
  closeOnMiss: boolean;
  onFinished: () => void;
  onResult?: (firstAttemptCorrect: boolean) => void;
}) {
  const [index, setIndex] = useState(0);
  const question = questions[index];
  if (!question) return null;
  return (
    <QuestionSession
      key={question.id}
      question={question}
      ageGroup={state.ageGroup}
      mascot={state.mascot}
      lines={lines}
      soundOn={state.soundOn}
      audioFiles={audioFiles}
      progressLabel={label}
      reviewLabel={null}
      difficultyLabel={null}
      goalSource="other"
      closeOnMiss={closeOnMiss}
      onContinue={({ firstAttemptCorrect }) => {
        onResult?.(firstAttemptCorrect);
        if (index + 1 >= questions.length) onFinished();
        else setIndex(index + 1);
      }}
    />
  );
}

function LightningPlay({
  questions,
  lines,
  audioFiles,
  state,
  onExit,
}: {
  questions: Question[];
  lines: MascotLine[];
  audioFiles: string[];
  state: StoredState;
  onExit: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const [seconds, setSeconds] = useState(LIGHTNING_SECONDS);
  const [known, setKnown] = useState(0);
  const [tried, setTried] = useState(0);
  const [finished, setFinished] = useState(questions.length === 0);

  useEffect(() => {
    if (finished) return;
    const id = window.setInterval(() => {
      setSeconds((current) => (current <= 1 ? 0 : current - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [finished]);

  useEffect(() => {
    if (seconds === 0) setFinished(true);
  }, [seconds]);

  return (
    <div className="grid min-w-0 max-w-full gap-4" data-testid="lightning-play">
      <HubExit onExit={onExit} />
      <div>
        <h1 className="text-2xl font-semibold text-grove-deep">{LIGHTNING_TITLE}</h1>
        <p className="mt-1 text-lg text-ink">{LIGHTNING_NOTE}</p>
      </div>
      {questions.length === 0 ? (
        <p className="text-lg text-ink" data-testid="lightning-empty">
          {LIGHTNING_EMPTY}
        </p>
      ) : finished ? (
        <p className="text-lg text-ink" data-testid="lightning-summary">
          {lightningSummary(known, tried)}
        </p>
      ) : (
        <>
          <p
            data-testid="lightning-timer"
            data-reduced={reducedMotion ? "true" : "false"}
            data-seconds={seconds}
            className="text-lg text-ink"
          >
            {seconds === 1 ? "1 second left" : `${seconds} seconds left`}
          </p>
          <RoundQuestions
            questions={questions}
            lines={lines}
            audioFiles={audioFiles}
            state={state}
            label={LIGHTNING_TITLE}
            closeOnMiss
            onFinished={() => setFinished(true)}
            onResult={(correct) => {
              setTried((count) => count + 1);
              if (correct) setKnown((count) => count + 1);
            }}
          />
        </>
      )}
    </div>
  );
}

export function MoreWaysRound({
  mode,
  questions,
  lines,
  audioFiles,
  state,
  onExit,
}: {
  mode: ExtraMode;
  questions: Question[];
  lines: MascotLine[];
  audioFiles: string[];
  state: StoredState;
  onExit: () => void;
}) {
  const [focus, setFocus] = useState<Focus>(null);
  const [done, setDone] = useState(false);

  if (mode === "lightning") {
    return (
      <LightningPlay
        questions={lightningQuestions(questions, state.progress.stage)}
        lines={lines}
        audioFiles={audioFiles}
        state={state}
        onExit={onExit}
      />
    );
  }

  if (mode === "review") {
    const queue = missedQuestions(questions, state.progress);
    return (
      <div className="grid min-w-0 max-w-full gap-4" data-testid="review-play">
        <HubExit onExit={onExit} />
        {queue.length === 0 ? (
          <QuietNote testId="review-empty" title="Review missed verses" body={REVIEW_EMPTY} />
        ) : done ? (
          <QuietNote testId="review-done" title="Review missed verses" body={REVIEW_DONE} />
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-semibold text-grove-deep">Review missed verses</h1>
              <p className="mt-1 text-lg text-ink">{REVIEW_NOTE}</p>
            </div>
            <RoundQuestions
              questions={queue}
              lines={lines}
              audioFiles={audioFiles}
              state={state}
              label="Review"
              closeOnMiss={false}
              onFinished={() => setDone(true)}
            />
          </>
        )}
      </div>
    );
  }

  const books = catalogBooks(questions);
  const topics = catalogTopics(questions);
  const round = focus
    ? focus.kind === "book"
      ? questionsForBook(questions, focus.id)
      : questionsForTopic(questions, focus.id)
    : [];

  return (
    <div className="grid min-w-0 max-w-full gap-4" data-testid="book-topic-picker">
      <HubExit onExit={onExit} />
      {!focus ? (
        <>
          <div>
            <h1 className="text-2xl font-semibold text-grove-deep">{PICKER_TITLE}</h1>
            <p className="mt-1 text-lg text-ink">{PICKER_NOTE}</p>
          </div>
          <section className="grid min-w-0 gap-3" aria-label="Books">
            <h2 className="text-xl font-semibold text-grove-deep">Books</h2>
            {books.map((book) => (
              <button
                key={book}
                type="button"
                data-testid={`book-${book.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                onClick={() => {
                  setDone(false);
                  setFocus({ kind: "book", id: book, label: book });
                }}
                className={choiceButton}
              >
                {book}
              </button>
            ))}
          </section>
          <section className="grid min-w-0 gap-3" aria-label="Topics">
            <h2 className="text-xl font-semibold text-grove-deep">Topics</h2>
            {topics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                data-testid={`topic-${topic.id}`}
                onClick={() => {
                  setDone(false);
                  setFocus({ kind: "topic", id: topic.id, label: topic.label });
                }}
                className={choiceButton}
              >
                {topic.label}
              </button>
            ))}
          </section>
        </>
      ) : done || round.length === 0 ? (
        <QuietNote testId="round-done" title={focus.label} body={round.length === 0 ? PICKER_NOTE : ROUND_DONE} />
      ) : (
        <>
          <button
            type="button"
            data-testid="picker-back"
            onClick={() => setFocus(null)}
            className="justify-self-start text-lg text-grove-deep underline"
          >
            All books and topics
          </button>
          <h1 className="text-2xl font-semibold break-words text-grove-deep">{focus.label}</h1>
          <RoundQuestions
            questions={round}
            lines={lines}
            audioFiles={audioFiles}
            state={state}
            label={focus.label}
            closeOnMiss={false}
            onFinished={() => setDone(true)}
          />
        </>
      )}
    </div>
  );
}
