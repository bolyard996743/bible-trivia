/** Reference only. The wording is loaded from API.Bible and is never stored here. */
export const CHRISTMAS_VERSE_REF = "Luke 2:10-11";

export type ChristmasVerseView = {
  reference: string;
  verses: { verse: number; text: string }[];
  message: string | null;
  copyright: string;
  fumsToken: string | null;
};
