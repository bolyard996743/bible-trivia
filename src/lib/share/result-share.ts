import { PRODUCTION_ORIGIN } from "@/lib/site-url";

/** The public site. Share lines always use this host, never a preview URL. */
export const SHARE_SITE_URL = PRODUCTION_ORIGIN;

const DAILY_LEAD = "I completed today's Daily Verse Challenge.";

export type ResultShareData = {
  title?: string;
  text: string;
};

export type ShareAdapters = {
  share?: (data: ResultShareData) => Promise<void>;
  writeText?: (text: string) => Promise<void>;
  copyWithCommand?: (text: string) => boolean;
};

export type ShareOutcome = "shared" | "copied" | "cancelled" | "unavailable";

function cleanBadgeName(name: string): string {
  return name.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** Matches the badge card line. Kept here so the daily page does not load the card canvas. */
function badgeLine(name: string): string {
  if (/^(the|a|an)\b/i.test(name)) return `I earned ${name} badge!`;
  return `I earned the ${name} badge!`;
}

/**
 * Spoiler-free line for a finished Daily Verse Challenge.
 * The streak count is included only while it is active.
 * The line never receives a question, an answer, a name, or an email.
 */
export function dailyVerseShareText(streak: number): string {
  const days = Number.isFinite(streak) ? Math.max(0, Math.floor(streak)) : 0;
  const streakLine = days > 0 ? ` ${days} ${days === 1 ? "day" : "days"} in a row.` : "";
  return `${DAILY_LEAD}${streakLine} ${SHARE_SITE_URL}`;
}

/** Spoiler-free line for a badge that was just earned. The badge name is the only detail. */
export function badgeShareText(name: string): string {
  const cleaned = cleanBadgeName(name);
  const line = cleaned ? badgeLine(cleaned) : "I earned a badge!";
  return `${line} ${SHARE_SITE_URL}`;
}

function dismissed(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && (error as { name: unknown }).name === "AbortError";
}

/**
 * Share a finished result.
 * A phone uses the system share sheet when the browser offers it.
 * Anywhere else, or when that sheet cannot open, the same line is copied.
 * Closing the sheet is quiet. A blocked clipboard tries one more copy, then leaves the line for the player.
 */
export async function shareResultText(text: string, adapters: ShareAdapters, title = "Noble Bereans"): Promise<ShareOutcome> {
  const payload: ResultShareData = { title, text };
  if (adapters.share) {
    try {
      await adapters.share(payload);
      return "shared";
    } catch (error) {
      if (dismissed(error)) return "cancelled";
    }
  }
  if (adapters.writeText) {
    try {
      await adapters.writeText(text);
      return "copied";
    } catch {
      // The clipboard can be blocked. Try the older copy path next.
    }
  }
  if (adapters.copyWithCommand?.(text)) return "copied";
  return "unavailable";
}

function isCoarsePointer(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

/** Phones and tablets, where the system share sheet is the natural path. */
export function prefersNativeShare(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent ?? "";
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return true;
  return isCoarsePointer();
}

/** Last-resort copy when `navigator.clipboard` is missing or blocked. */
export function copyWithCommand(text: string): boolean {
  if (typeof document === "undefined") return false;
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "-9999px";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

export function readShareAdapters(): ShareAdapters {
  if (typeof navigator === "undefined") return { copyWithCommand };
  const share =
    prefersNativeShare() && typeof navigator.share === "function"
      ? (data: ResultShareData) => navigator.share(data)
      : undefined;
  const writeText =
    typeof navigator.clipboard?.writeText === "function"
      ? (value: string) => navigator.clipboard.writeText(value)
      : undefined;
  return { share, writeText, copyWithCommand };
}
