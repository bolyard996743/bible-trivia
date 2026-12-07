"use client";

import { useState } from "react";

const EMBED = /^https:\/\/open\.spotify\.com\/embed\/track\/[A-Za-z0-9]+$/;

/**
 * The Spotify iframe stays out of the page until play is tapped.
 * That keeps the third-party player unloaded for every visitor, including children.
 */
export function SongPlayer({ title, artist, embedUrl }: { title: string; artist: string; embedUrl: string }) {
  const [loaded, setLoaded] = useState(false);
  if (!EMBED.test(embedUrl)) return null;

  if (!loaded) {
    return (
      <button
        type="button"
        data-testid="song-play"
        aria-label={`Play ${title}`}
        onClick={() => setLoaded(true)}
        className="flex w-full min-w-0 max-w-full items-center gap-3 rounded-2xl bg-grove px-3 py-3 text-left text-white"
      >
        <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/20">
          <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
            <path d="M8 5.5v13l11-6.5-11-6.5z" />
          </svg>
        </span>
        <span className="min-w-0 text-lg font-semibold break-words">Play {title}</span>
      </button>
    );
  }

  return (
    <div className="song-embed w-full min-w-0 max-w-full overflow-hidden rounded-2xl">
      <div className="song-embed-scale">
        <iframe
          data-testid="song-embed"
          src={embedUrl}
          title={`${title} by ${artist}`}
          loading="lazy"
          width="100%"
          height={152}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
        />
      </div>
    </div>
  );
}
