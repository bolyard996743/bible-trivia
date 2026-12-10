"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BADGE_NOTE,
  BADGE_OR_PASSAGE_LABEL,
  BOOK_NOTE,
  BOOK_OR_TOPIC_LABEL,
  CHALLENGE_INTRO,
  GROUP_CHALLENGE_LABEL,
  MIXED_NOTE,
  MIXED_SCRIPTURE_LABEL,
  shorterRoundNote,
} from "@/lib/challenge/copy";
import type { ChallengeLength, ChallengePickerChoice, ChallengePickerOptions, CreateChallengeInput, CreateChallengeResult } from "@/lib/challenge/types";
import { createChallengeAction } from "@/app/challenge/actions";

const choiceButton =
  "tap inline-flex w-full min-w-0 max-w-full flex-col items-center justify-center rounded-2xl border border-grove px-4 py-3 text-center text-lg break-words text-grove-deep";

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function ChoiceList({
  choices,
  testId,
  length,
  onPick,
}: {
  choices: ChallengePickerChoice[];
  testId: (choice: ChallengePickerChoice) => string;
  length: ChallengeLength;
  onPick: (choice: ChallengePickerChoice) => void;
}) {
  return (
    <div className="grid min-w-0 gap-3">
      {choices.map((choice) => {
        const note = shorterRoundNote(choice.available, length);
        return (
          <button key={choice.id} type="button" data-testid={testId(choice)} onClick={() => onPick(choice)} className={choiceButton}>
            <span className="block min-w-0 break-words">{choice.label}</span>
            {choice.section ? <span className="mt-1 block text-base font-normal break-words">{choice.section}</span> : null}
            {note ? <span className="mt-1 block text-base font-normal">{note}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function ChallengeCreate({
  options,
  create = createChallengeAction,
}: {
  options: ChallengePickerOptions;
  create?: (input: CreateChallengeInput) => Promise<CreateChallengeResult>;
}) {
  const router = useRouter();
  const [length, setLength] = useState<ChallengeLength>(5);
  const [panel, setPanel] = useState<"home" | "book" | "badge">("home");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const mixedNote = shorterRoundNote(options.mixedAvailable, length);
  const needle = query.trim().toLowerCase();
  const badges = options.badges.filter((badge) => {
    if (!needle) return true;
    return `${badge.label} ${badge.section ?? ""}`.toLowerCase().includes(needle);
  });

  async function start(input: CreateChallengeInput) {
    if (pending) return;
    setPending(true);
    setMessage(null);
    try {
      const result = await create(input);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      router.push(`/challenge/${result.code}`);
    } catch {
      setMessage("That challenge couldn't be saved. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid min-w-0 max-w-full gap-5" data-testid="challenge-create">
      <div className="grid min-w-0 gap-2">
        <h1 className="text-3xl font-semibold text-grove-deep">{GROUP_CHALLENGE_LABEL}</h1>
        <p className="text-lg text-ink">{CHALLENGE_INTRO}</p>
      </div>

      <div className="grid min-w-0 gap-2" role="group" aria-label="Round length">
        <div className="grid min-w-0 grid-cols-2 gap-2">
          {([5, 10] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              data-testid={`length-${choice}`}
              aria-pressed={length === choice}
              onClick={() => setLength(choice)}
              className={`tap min-w-0 rounded-2xl border px-3 py-3 text-lg break-words ${
                length === choice ? "border-grove bg-grove font-semibold text-white" : "border-grove text-grove-deep"
              }`}
            >
              {choice} questions
            </button>
          ))}
        </div>
        {mixedNote && panel === "home" ? <p className="text-base text-ink">{mixedNote}</p> : null}
      </div>

      {panel === "home" ? (
        <div className="grid min-w-0 gap-3" role="group" aria-label="Question source">
          <button
            type="button"
            data-testid="source-mixed"
            disabled={pending}
            onClick={() => void start({ source: "mixed", length })}
            className="tap inline-flex w-full min-w-0 max-w-full flex-col items-center justify-center rounded-2xl bg-grove px-4 py-3 text-center text-lg font-semibold break-words text-white disabled:opacity-70"
          >
            <span>{MIXED_SCRIPTURE_LABEL}</span>
            <span className="mt-1 block text-base font-normal">{MIXED_NOTE}</span>
          </button>
          <button type="button" data-testid="source-book" onClick={() => setPanel("book")} className={choiceButton}>
            <span>{BOOK_OR_TOPIC_LABEL}</span>
            <span className="mt-1 block text-base font-normal">{BOOK_NOTE}</span>
          </button>
          <button type="button" data-testid="source-badge" onClick={() => setPanel("badge")} className={choiceButton}>
            <span>{BADGE_OR_PASSAGE_LABEL}</span>
            <span className="mt-1 block text-base font-normal">{BADGE_NOTE}</span>
          </button>
        </div>
      ) : (
        <div className="grid min-w-0 gap-4">
          <button
            type="button"
            data-testid="challenge-back"
            onClick={() => {
              setPanel("home");
              setQuery("");
            }}
            className="justify-self-start text-lg text-grove-deep underline"
          >
            All choices
          </button>
          {panel === "book" ? (
            <>
              <section className="grid min-w-0 gap-3" aria-label="Books">
                <h2 className="text-xl font-semibold text-grove-deep">Books</h2>
                <ChoiceList
                  choices={options.books}
                  length={length}
                  testId={(choice) => `book-${slug(choice.id)}`}
                  onPick={(choice) => void start({ source: "book", book: choice.id, length })}
                />
              </section>
              <section className="grid min-w-0 gap-3" aria-label="Topics">
                <h2 className="text-xl font-semibold text-grove-deep">Topics</h2>
                <ChoiceList
                  choices={options.topics}
                  length={length}
                  testId={(choice) => `topic-${choice.id}`}
                  onPick={(choice) => void start({ source: "topic", topic: choice.id, length })}
                />
              </section>
            </>
          ) : (
            <section className="grid min-w-0 gap-3" aria-label="Passages">
              <h2 className="text-xl font-semibold text-grove-deep">{BADGE_OR_PASSAGE_LABEL}</h2>
              <label className="grid min-w-0 gap-1 text-lg text-ink">
                Find a passage
                <input
                  data-testid="challenge-badge-filter"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="min-w-0 rounded-2xl border border-line bg-card px-4 py-3 text-lg text-ink"
                />
              </label>
              {badges.length === 0 ? <p className="text-lg text-ink">Nothing matches that yet.</p> : null}
              <ChoiceList
                choices={badges}
                length={length}
                testId={(choice) => `badge-${choice.id}`}
                onPick={(choice) => void start({ source: "badge", badgeId: choice.id, length })}
              />
            </section>
          )}
        </div>
      )}

      {message ? (
        <p data-testid="challenge-status" className="text-lg text-ink">
          {message}
        </p>
      ) : null}
      {pending ? <p className="text-lg text-ink-soft">Opening your challenge…</p> : null}
    </div>
  );
}
