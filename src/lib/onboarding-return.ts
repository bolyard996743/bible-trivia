import { skipsAgeGate } from "./shell-routes";
import type { LocalBucket } from "./storage";

/** Where a fresh visitor was headed before onboarding. Cleared once they arrive. */
export const RETURN_PATH_KEY = "bible-trivia-return-path";

const ONBOARDING_PATHS = new Set(["/", "/profile", "/placement", "/results"]);

function bucket(): LocalBucket | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Same-origin relative path only.
 * Accepts `/song/1` and `/play?badge=foo`.
 * Rejects other sites, protocol-relative URLs, backslash tricks, and routes that would loop onboarding or email confirmation.
 */
export function safeReturnPath(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f\s]/.test(trimmed)) return null;
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return null;
  }
  if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.startsWith("/\\")) return null;
  if (decoded.includes("\\") || decoded.includes("://") || decoded.includes("..")) return null;
  if (/[\u0000-\u001f\u007f\s]/.test(decoded)) return null;
  const hash = decoded.indexOf("#");
  const withoutHash = hash === -1 ? decoded : decoded.slice(0, hash);
  const queryAt = withoutHash.indexOf("?");
  const path = queryAt === -1 ? withoutHash : withoutHash.slice(0, queryAt);
  if (!path.startsWith("/") || path.length < 2 || path.startsWith("//") || path.includes("//")) return null;
  if (ONBOARDING_PATHS.has(path) || path === "/confirm" || path === "/auth" || path.startsWith("/auth/")) return null;
  return decoded;
}

/** Welcome, legal pages, auth links, and a confirmed account stay on their own URL. */
export function routeSkipsOnboardingRedirect(pathname: string, search = ""): boolean {
  if (!pathname || pathname === "/") return true;
  if (skipsAgeGate(pathname)) return true;
  if (pathname !== "/account") return false;
  const raw = search.startsWith("?") ? search.slice(1) : search;
  return new URLSearchParams(raw).get("confirmed") === "1";
}

export function readReturnPath(storage: LocalBucket = bucket() ?? emptyBucket): string | null {
  let raw: string | null = null;
  try {
    raw = storage.getItem(RETURN_PATH_KEY);
  } catch {
    return null;
  }
  const next = safeReturnPath(raw);
  if (raw && !next) clearReturnPath(storage);
  return next;
}

const emptyBucket: LocalBucket = { getItem: () => null };

export function rememberReturnPath(value: string, storage: LocalBucket | null = bucket()): void {
  if (!storage) return;
  const next = safeReturnPath(value);
  if (!next) return;
  try {
    if (readReturnPath(storage)) return;
    storage.setItem?.(RETURN_PATH_KEY, next);
  } catch {
    // A blocked write still lets onboarding continue on the welcome page.
  }
}

export function clearReturnPath(storage: LocalBucket | null = bucket()): void {
  if (!storage) return;
  try {
    storage.removeItem?.(RETURN_PATH_KEY);
  } catch {
    // Ignore blocked storage.
  }
}

/** Reads and clears the saved target. Later visits must not be sent there again. */
export function consumeReturnPath(storage: LocalBucket | null = bucket()): string | null {
  if (!storage) return null;
  const next = readReturnPath(storage);
  clearReturnPath(storage);
  return next;
}

/**
 * After placement, or after a returning player signs in already placed,
 * open the deep link they started on. Otherwise keep the normal next page.
 */
export function pathAfterOnboarding(placementComplete: boolean, fallback: string, storage?: LocalBucket): string {
  if (!placementComplete) return fallback;
  return consumeReturnPath(storage ?? bucket()) ?? fallback;
}
