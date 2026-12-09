"use client";

import { useState } from "react";
import { ScriptureNotice } from "@/components/ScriptureNotice";
import { SongStudyVerseBlock } from "@/components/SongStudyVerse";
import { NKJV_COPYRIGHT } from "@/lib/bible/notice";
import type { SongStudyTriviaItem } from "@/lib/song/types";

/**
 * Study questions only. They are not scored, and a tap shows the answer.
 * Choosing a line does nothing, so a miss never reveals it.
 */
export function SongStudyTrivia({ items }: { items: SongStudyTriviaItem[] }) {
  const [open, setOpen] = useState<Record<number, boolean>>({});

  return (
    <ol data-testid="song-study-trivia" className="grid min-w-0 max-w-full list-decimal gap-4 pl-5">
      {items.map((item, index) => {
        const shown = open[index] === true;
        const answer = item.choices.find((choice) => choice.id === item.answer);
        const answerId = `song-trivia-answer-${index}`;
        return (
          <li key={item.prompt} className="min-w-0 max-w-full">
            <div className="grid min-w-0 gap-2">
              <p className="text-lg break-words text-ink [overflow-wrap:anywhere]">{item.prompt}</p>
              <ul className="grid min-w-0 gap-1">
                {item.choices.map((choice) => (
                  <li
                    key={choice.id}
                    className={`break-words text-lg text-ink [overflow-wrap:anywhere] ${
                      shown && choice.id === item.answer ? "font-semibold text-grove-deep" : ""
                    }`}
                  >
                    {choice.text}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="inline-flex min-h-[3.25rem] w-full min-w-0 items-center justify-center rounded-2xl border border-grove px-4 text-center text-lg break-words text-grove-deep"
                aria-expanded={shown}
                aria-controls={answerId}
                onClick={() => setOpen((current) => ({ ...current, [index]: !current[index] }))}
              >
                {shown ? "Hide the answer" : "Show the answer"}
              </button>
              {shown && answer ? (
                <div id={answerId} data-testid="song-trivia-answer" className="grid min-w-0 gap-2">
                  <p className="text-lg font-semibold break-words text-grove-deep [overflow-wrap:anywhere]">Answer: {answer.text}</p>
                  {item.verses.map((verse) => (
                    <SongStudyVerseBlock key={verse.ref} verse={verse} />
                  ))}
                  <p className="text-lg break-words text-ink [overflow-wrap:anywhere]">{item.takeaway}</p>
                  <ScriptureNotice copyright={NKJV_COPYRIGHT} />
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
