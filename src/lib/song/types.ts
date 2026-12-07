/** One part of a song, tied to the NKJV passages it points to. */
export type SongStudySection = {
  /** Verse, chorus, or other part name. */
  part: string;
  /** NKJV passage references for this part. These are never invented. */
  passages: string[];
  /** Study text that connects the part to those passages. */
  text: string;
};

/**
 * Weekly study for one song title. A study is ready only when it has
 * sections, and every section has a part, at least one passage, and text.
 */
export type SongStudy = {
  /** Exact title from the song schedule. */
  title: string;
  sections: SongStudySection[];
};

/** The song a Chicago week should show. The date is chosen by the caller. */
export type SongOfWeek = {
  /** 1 on the week of 2026-12-07. Earlier weeks are 0 or negative. */
  weekNumber: number;
  /** Monday of that America/Chicago week, YYYY-MM-DD. */
  weekStart: string;
  title: string;
  artist: string;
  /** Bible reference from the song metadata. Null when the song has none. */
  reference: string | null;
  story: string;
  spotifyUrl: string;
  trackId: string;
  /** https://open.spotify.com/embed/track/<id>, or empty when the link is missing. */
  embedUrl: string;
  /** True only when written study text exists for this title. */
  hasStudy: boolean;
};
