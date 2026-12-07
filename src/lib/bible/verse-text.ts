/**
 * API.Bible often puts punctuation in its own text node.
 * Joining those nodes with spaces leaves a gap, as in "the Lord , for"
 * (1 Chronicles 16:34). Only that gap is removed. The NKJV words stay.
 */
export function normalizeVerseText(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/[ \t\u00a0]+([,.;:!?…])/g, "$1")
    .replace(/[ \t\u00a0]+([)\]”’])/g, "$1")
    .replace(/([“‘])[ \t\u00a0]+/g, "$1")
    .trim();
}
