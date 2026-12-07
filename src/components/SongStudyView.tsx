import type { SongOfWeek, SongStudy } from "@/lib/song/types";

export function SongStudyView({ song, study }: { song: SongOfWeek; study: SongStudy | null }) {
  const title = song.title.trim() || "Song of the Week";
  const artist = song.artist.trim() || "Bolyard Garage";
  const reference = song.reference?.trim() || "";

  return (
    <article data-testid="song-study" className="grid min-w-0 gap-4">
      <p className="text-base text-gold">Song of the Week</p>
      <h1 className="text-3xl font-semibold break-words text-grove-deep">{title}</h1>
      <p className="text-lg text-ink">{artist}</p>
      {reference ? <p className="text-lg break-words text-ink">{reference}</p> : null}
      {study ? (
        <div className="grid gap-4">
          {study.sections.map((section, index) => (
            <section key={`${section.part}-${index}`} className="grid min-w-0 gap-2 rounded-3xl border border-line bg-card p-4">
              <h2 className="text-xl font-semibold break-words text-grove-deep">{section.part}</h2>
              <p className="text-lg break-words text-ink">{section.text}</p>
              <ul className="grid gap-1 text-lg text-ink">
                {section.passages.map((passage) => (
                  <li key={passage} className="break-words">
                    {passage}
                  </li>
                ))}
              </ul>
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
