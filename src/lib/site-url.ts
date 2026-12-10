/** Production host. Preview hosts look like noble-bereans-git-*.vercel.app. */
export const PRODUCTION_ORIGIN = "https://noble-bereans.vercel.app";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "0.0.0.0"]);

function deploymentEnv(): string {
  return process.env.VERCEL_ENV || process.env.NEXT_PUBLIC_VERCEL_ENV || "";
}

function vercelOrigin(): string | null {
  const host = process.env.VERCEL_URL?.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!host || LOCAL_HOSTS.has(host.split(":")[0]?.toLowerCase() ?? "")) return null;
  return `https://${host}`;
}

/** A browser origin we can put in an email. "null", empty, and non-http values are not. */
function browserOrigin(): string | null {
  if (typeof window === "undefined") return null;
  const raw = window.location?.origin;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (LOCAL_HOSTS.has(url.hostname.toLowerCase()) && deploymentEnv() === "production") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Origin for links that must match the Supabase redirect allowlist exactly.
 * Production always uses the canonical host, never a deployment URL or localhost.
 * Anywhere else, the browser origin wins, then VERCEL_URL, then the canonical host.
 */
export function siteOrigin(): string {
  if (deploymentEnv() === "production") return PRODUCTION_ORIGIN;
  return browserOrigin() ?? vercelOrigin() ?? PRODUCTION_ORIGIN;
}

export function authCallbackUrl(): string {
  return `${siteOrigin()}/auth/callback`;
}

/** Where a password-reset email returns. The owner must allow this path in Supabase. */
export function passwordResetRedirectUrl(): string {
  return `${siteOrigin()}/auth/update-password`;
}
