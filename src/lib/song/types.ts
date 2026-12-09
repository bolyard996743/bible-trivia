/** NKJV verse quoted in a study. The words are the approved text. */
export type SongStudyVerse = {
  ref: string;
  text: string;
};

/** A lyric line, with the NKJV verses quoted under it. */
export type SongStudyLine = {
  lyric: string;
  verses: SongStudyVerse[];
};

/** Verse, chorus, bridge, or outro inside the song section. */
export type SongStudyMovement = {
  name: string;
  lines: SongStudyLine[];
  connects: string;
  teaching: string;
  /** Verses quoted with the teaching, not under a lyric line. */
  teachingVerses?: SongStudyVerse[];
};

/**
 * A study question. It is not part of the scored game.
 * The answer stays hidden until the reader asks to see it.
 */
export type SongStudyTriviaItem = {
  prompt: string;
  choices: { id: string; text: string }[];
  /** Choice id. Used only after the reader taps to reveal the answer. */
  answer: string;
  verses: SongStudyVerse[];
  takeaway: string;
};

/**
 * One part of a study. A plain part still has a name, passage references,
 * and text. Song movements and trivia are optional, so a week with only
 * those three fields keeps working.
 */
export type SongStudySection = {
  /** Section or song-part name. */
  part: string;
  /** NKJV passage references for this part. These are never invented. */
  passages: string[];
  /** Study text. Empty when the section is carried by movements or trivia. */
  text: string;
  movements?: SongStudyMovement[];
  trivia?: SongStudyTriviaItem[];
};

/**
 * Weekly study for one song title. A study is ready when it has sections,
 * and every section has a part plus story text, song movements, or trivia.
 * Weeks with no ready study stay on the placeholder.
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
