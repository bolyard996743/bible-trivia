import Link from "next/link";
import { ScriptureNotice } from "@/components/ScriptureNotice";
import { SongStudyTrivia } from "@/components/SongStudyTrivia";
import { SongStudyVerseBlock } from "@/components/SongStudyVerse";
import { NKJV_COPYRIGHT } from "@/lib/bible/notice";
import type { SongOfWeek, SongStudy, SongStudySection } from "@/lib/song/types";

function paragraphs(value: string): string[] {
  return value
    .split(/\n\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function Prose({ value }: { value: string }) {
  const blocks = paragraphs(value);
  if (blocks.length === 0) return null;
  return (
    <div className="grid min-w-0 gap-3">
      {blocks.map((block, index) => (
        <p key={index} className="text-lg break-words text-ink [overflow-wrap:anywhere]">
          {block}
        </p>
      ))}
    </div>
  );
}

function SectionBody({ section }: { section: SongStudySection }) {
  const movements = section.movements ?? [];
  const trivia = section.trivia ?? [];
  const showPassages = movements.length === 0 && trivia.length === 0 && section.passages.length > 0;

  return (
    <div className="grid min-w-0 max-w-full gap-4">
      <Prose value={section.text} />
      {movements.map((movement, movementIndex) => (
        <div key={`${movement.name}-${movementIndex}`} className="grid min-w-0 max-w-full gap-3">
          <h3 className="max-w-full text-lg font-semibold break-words text-grove-deep [overflow-wrap:anywhere]">{movement.name}</h3>
          {movement.lines.map((line, index) => (
            <div key={`${line.lyric}-${index}`} className="grid min-w-0 gap-2">
              <p className="text-lg break-words text-grove-deep italic [overflow-wrap:anywhere]">{line.lyric}</p>
              {line.verses.map((verse) => (
                <SongStudyVerseBlock key={`${verse.ref}-${index}`} verse={verse} />
              ))}
            </div>
          ))}
          <div className="grid min-w-0 gap-2">
            <h4 className="max-w-full text-lg font-semibold break-words text-grove-deep">How the song connects</h4>
            <Prose value={movement.connects} />
          </div>
          <div className="grid min-w-0 gap-2">
            <h4 className="max-w-full text-lg font-semibold break-words text-grove-deep">Teaching</h4>
            <Prose value={movement.teaching} />
            {movement.teachingVerses?.map((verse) => (
              <SongStudyVerseBlock key={verse.ref} verse={verse} />
            ))}
          </div>
        </div>
      ))}
      {movements.length > 0 ? <ScriptureNotice copyright={NKJV_COPYRIGHT} /> : null}
      {trivia.length > 0 ? <SongStudyTrivia items={trivia} /> : null}
      {showPassages ? (
        <ul className="grid min-w-0 gap-1 text-lg text-ink">
          {section.passages.map((passage) => (
            <li key={passage} className="break-words [overflow-wrap:anywhere]">
              {passage}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** A short label that stays on one line beside Back to Home at 375px. */
function weekLabel(song: SongOfWeek): string {
  if (Number.isInteger(song.weekNumber) && song.weekNumber >= 1) return `Week ${song.weekNumber}`;
  return song.weekStart.trim();
}

export function SongStudyView({ song, study }: { song: SongOfWeek; study: SongStudy | null }) {
  const title = song.title.trim() || "Song of the Week";
  const artist = song.artist.trim() || "Bolyard Garage";
  const reference = song.reference?.trim() || "";
  const label = weekLabel(song);

  return (
    <article data-testid="song-study" className="grid min-w-0 max-w-full gap-4">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <Link
          href="/home"
          data-testid="song-back-home"
          className="tap inline-flex shrink-0 items-center text-lg text-grove-deep underline"
        >
          Back to Home
        </Link>
        {label ? (
          <p data-testid="song-week-label" className="shrink-0 text-base whitespace-nowrap text-ink-soft">
            {label}
          </p>
        ) : null}
      </div>
      <p className="text-base text-gold">Song of the Week</p>
      <h1 className="max-w-full text-3xl font-semibold break-words text-grove-deep [overflow-wrap:anywhere]">{title}</h1>
      <p className="text-lg break-words text-ink">{artist}</p>
      {reference ? <p className="text-lg break-words text-ink [overflow-wrap:anywhere]">{reference}</p> : null}
      {study ? (
        <div className="grid min-w-0 max-w-full gap-4">
          {study.sections.map((section, index) => (
            <section
              key={`${section.part}-${index}`}
              data-testid="song-study-section"
              className="grid min-w-0 max-w-full gap-3 rounded-3xl border border-line bg-card p-4"
            >
              <h2 className="max-w-full text-xl font-semibold break-words text-grove-deep [overflow-wrap:anywhere]">{section.part}</h2>
              <SectionBody section={section} />
            </section>
          ))}
        </div>
      ) : (
        <p data-testid="song-study-placeholder" className="text-lg text-ink">
          Study coming soon
        </p>
      )}
    </article>
  );
}
