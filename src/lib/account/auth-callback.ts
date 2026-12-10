export const AUTH_NEXT_PATHS = ["/account", "/auth/update-password", "/home"] as const;

/** Final destinations the callback may open. Each one is a real page. */
export const UPDATE_PASSWORD_PATH = "/auth/update-password";
export const CONFIRMED_ACCOUNT_PATH = "/account?confirmed=1";
export const CONFIRMED_SIGN_IN_PATH = "/account?mode=sign-in&confirmed=1";
export const SIGN_IN_PATH = "/account?mode=sign-in";

const SAFE_AUTH_REDIRECTS = new Set<string>([
  "/account",
  "/home",
  UPDATE_PASSWORD_PATH,
  CONFIRMED_ACCOUNT_PATH,
  CONFIRMED_SIGN_IN_PATH,
  SIGN_IN_PATH,
]);

export function isSafeAuthRedirect(value: string): boolean {
  return SAFE_AUTH_REDIRECTS.has(value);
}

export const EMAIL_OTP_TYPES = ["signup", "invite", "magiclink", "recovery", "email_change", "email"] as const;
export type EmailOtpType = (typeof EMAIL_OTP_TYPES)[number];

export type AuthCallbackPlan =
  | { kind: "exchange"; code: string; next: string }
  | { kind: "verify"; tokenHash: string; otpType: EmailOtpType; next: string }
  | { kind: "session"; next: string; accessToken: string; refreshToken: string }
  | { kind: "error"; message: string };

const LINK_EXPIRED = "That link has expired or was already used. Request a new one.";
const LINK_UNUSABLE = "That link could not be used. Request a new one from this browser.";

/** Only in-app paths we actually have. Anything else, including another site, stays on the account page. */
export function safeNextPath(value: string | null | undefined, fallback = "/account"): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return fallback;
  }
  if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.includes("\\") || decoded.includes("://")) {
    return fallback;
  }
  if (decoded.includes("..") || /[\u0000-\u001f\u007f]/.test(decoded)) return fallback;
  const path = decoded.split("?")[0]?.split("#")[0] ?? fallback;
  return (AUTH_NEXT_PATHS as readonly string[]).includes(path) ? path : fallback;
}

function paramsFrom(search: string, hash: string): { query: URLSearchParams; fragment: URLSearchParams } {
  const query = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const fragment = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  return { query, fragment };
}

function first(query: URLSearchParams, fragment: URLSearchParams, key: string): string {
  return query.get(key) || fragment.get(key) || "";
}

function isOtpType(value: string): value is EmailOtpType {
  return (EMAIL_OTP_TYPES as readonly string[]).includes(value);
}

function linkErrorMessage(code: string): string {
  const normalized = code.toLowerCase();
  if (normalized.includes("expired") || normalized.includes("otp_expired")) return LINK_EXPIRED;
  return LINK_UNUSABLE;
}

/**
 * Decides what the confirmation or reset link should do.
 * Error text from the provider is never returned.
 */
export function planAuthCallback(search: string, hash = ""): AuthCallbackPlan {
  const { query, fragment } = paramsFrom(search, hash);
  const errorCode = first(query, fragment, "error_code").toLowerCase();
  const error = first(query, fragment, "error");
  if (error || errorCode) {
    return { kind: "error", message: linkErrorMessage(errorCode || error) };
  }

  const requested = safeNextPath(query.get("next") || fragment.get("next"));
  const code = first(query, fragment, "code");
  if (code) return { kind: "exchange", code, next: requested };

  const tokenHash = first(query, fragment, "token_hash");
  const type = first(query, fragment, "type").toLowerCase();
  if (tokenHash && isOtpType(type)) {
    const next = type === "recovery" ? "/auth/update-password" : requested;
    return { kind: "verify", tokenHash, otpType: type, next };
  }

  const accessToken = first(query, fragment, "access_token");
  const refreshToken = first(query, fragment, "refresh_token");
  if (accessToken || type === "recovery") {
    return {
      kind: "session",
      next: type === "recovery" ? "/auth/update-password" : requested,
      accessToken,
      refreshToken,
    };
  }

  return { kind: "session", next: requested, accessToken: "", refreshToken: "" };
}
