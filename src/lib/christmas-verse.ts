import "server-only";
import { loadPassage } from "@/lib/bible/api-bible";
import { SCRIPTURE_RETRY_MESSAGE } from "@/lib/bible/notice";
import { sharedScriptureCache, type ScriptureCache } from "@/lib/bible/scripture-cache";
import { CHRISTMAS_VERSE_REF, type ChristmasVerseView } from "@/lib/christmas";
import { seasonFor } from "@/lib/season";

type PassageDeps = {
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  key?: string | null;
  cache?: ScriptureCache;
  now?: () => number;
};

/**
 * Luke 2 through the server-only API.Bible path.
 * Outside Christmas this returns null and does not fetch.
 * A failed fetch keeps the reference and the notice, never a stored quotation.
 */
export async function loadChristmasVerse(now: Date, deps?: PassageDeps): Promise<ChristmasVerseView | null> {
  if (seasonFor(now) !== "christmas") return null;
  try {
    const result = await loadPassage(CHRISTMAS_VERSE_REF, deps ?? { cache: sharedScriptureCache() });
    if (!result.ok) {
      return {
        reference: CHRISTMAS_VERSE_REF,
        verses: [],
        message: result.message,
        copyright: "",
        fumsToken: null,
      };
    }
    const verses = result.data.verses
      .map((verse) => ({ verse: verse.verse, text: verse.text.trim() }))
      .filter((verse) => verse.text.length > 0);
    if (verses.length === 0) {
      return {
        reference: result.data.ref,
        verses: [],
        message: SCRIPTURE_RETRY_MESSAGE,
        copyright: result.data.copyright,
        fumsToken: result.data.fumsToken,
      };
    }
    return {
      reference: result.data.ref,
      verses,
      message: null,
      copyright: result.data.copyright,
      fumsToken: result.data.fumsToken,
    };
  } catch {
    console.error("Christmas verse could not be loaded");
    return {
      reference: CHRISTMAS_VERSE_REF,
      verses: [],
      message: SCRIPTURE_RETRY_MESSAGE,
      copyright: "",
      fumsToken: null,
    };
  }
}
