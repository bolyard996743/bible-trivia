import Link from "next/link";
import { SongPlayer } from "@/components/SongPlayer";
import type { SongOfWeek } from "@/lib/song/types";

export function SongOfWeekCard({ song }: { song: SongOfWeek }) {
  const title = song.title.trim() || "Song of the Week";
  const artist = song.artist.trim() || "Bolyard Garage";
  const story = song.story.trim() || "Story coming soon";
  const reference = song.reference?.trim() || "";
  const weekStart = /^\d{4}-\d{2}-\d{2}$/.test(song.weekStart) ? song.weekStart : "";

  return (
    <article
      data-testid="song-of-the-week"
      aria-label="Song of the Week"
      className="grid w-full min-w-0 max-w-full gap-3 overflow-hidden rounded-3xl border border-line bg-card p-4 sm:p-5"
    >
      <p className="text-base text-gold">Song of the Week</p>
      <h2 data-testid="song-title" className="text-xl font-semibold break-words text-grove-deep">
        {title}
      </h2>
      <p data-testid="song-artist" className="text-lg text-ink">
        {artist}
      </p>
      {reference ? (
        <p data-testid="song-reference" className="text-lg break-words text-ink">
          {reference}
        </p>
      ) : null}
      <p data-testid="song-story" className="text-lg break-words text-ink">
        {story}
      </p>
      <SongPlayer title={title} artist={artist} embedUrl={song.embedUrl} />
      {song.hasStudy && weekStart ? (
        <Link
          href={`/song/${weekStart}`}
          data-testid="song-study-link"
          className="tap inline-flex min-w-0 items-center justify-center rounded-2xl border border-grove px-4 text-lg text-grove-deep"
        >
          Study this song
        </Link>
      ) : null}
    </article>
  );
}
