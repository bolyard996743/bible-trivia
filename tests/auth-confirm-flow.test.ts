import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LINK_EXPIRED, RESET_LINK_NEEDED } from "@/lib/account/auth-errors";
import { isSafeAuthRedirect } from "@/lib/account/auth-callback";
import {
  captureConfirmationArrival,
  EMAIL_CONFIRMED_SIGN_IN,
  EMAIL_CONFIRMED_WELCOME,
} from "@/lib/account/confirmed-arrival";
import { skipsAgeGate } from "@/lib/shell-routes";

const harness = vi.hoisted(() => {
  const listener: { current: ((event: string) => void) | null } = { current: null };
  return {
    listener,
    exchange: vi.fn(),
    verify: vi.fn(),
    setSession: vi.fn(),
    getSession: vi.fn(),
    unsubscribe: vi.fn(),
  };
});

vi.mock("@/lib/account/supabase", () => ({
  getSupabaseBrowserClient: () => ({
    auth: {
      exchangeCodeForSession: (code: string) => harness.exchange(code),
      verifyOtp: (input: unknown) => harness.verify(input),
      setSession: (input: unknown) => harness.setSession(input),
      getSession: () => harness.getSession(),
      onAuthStateChange: (callback: (event: string) => void) => {
        harness.listener.current = callback;
        return { data: { subscription: { unsubscribe: () => harness.unsubscribe() } } };
      },
    },
  }),
}));

import { completeAuthRedirect } from "@/lib/account/complete-auth";

const verifierMissing = {
  message:
    "PKCE code verifier not found in storage. This can happen if the auth flow was initiated in a different browser or device, or if the storage was cleared.",
  name: "AuthPKCECodeVerifierMissingError",
  code: "pkce_code_verifier_not_found",
  status: 400,
};

function emailSession(provider = "email") {
  return { user: { email: "player@example.com", app_metadata: { provider } } };
}

beforeEach(() => {
  harness.listener.current = null;
  harness.exchange.mockReset();
  harness.verify.mockReset();
  harness.setSession.mockReset();
  harness.getSession.mockReset();
  harness.unsubscribe.mockReset();
  harness.getSession.mockResolvedValue({ data: { session: null } });
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("email confirmation redirect", () => {
  it("sends a successful confirmation to the welcome account page", async () => {
    const session = emailSession();
    harness.exchange.mockResolvedValue({ data: { session }, error: null });
    await expect(completeAuthRedirect("?code=signup-code", "")).resolves.toEqual({
      ok: true,
      next: "/account?confirmed=1",
    });
    expect(harness.exchange).toHaveBeenCalledWith("signup-code");
  });

  it("sends a token_hash signup confirmation to the same welcome page", async () => {
    harness.verify.mockResolvedValue({ data: { session: emailSession() }, error: null });
    await expect(completeAuthRedirect("?token_hash=hash&type=signup", "")).resolves.toEqual({
      ok: true,
      next: "/account?confirmed=1",
    });
    expect(harness.verify).toHaveBeenCalledWith({ token_hash: "hash", type: "signup" });
  });

  it("stores an implicit confirmation and welcomes the player", async () => {
    harness.setSession.mockResolvedValue({ data: { session: emailSession() }, error: null });
    await expect(completeAuthRedirect("", "#access_token=at&refresh_token=rt&type=signup")).resolves.toEqual({
      ok: true,
      next: "/account?confirmed=1",
    });
    expect(harness.setSession).toHaveBeenCalledWith({ access_token: "at", refresh_token: "rt" });
  });

  it("routes a cross-browser PKCE miss to the confirmed sign-in page", async () => {
    harness.exchange.mockResolvedValue({ data: { session: null }, error: verifierMissing });
    const result = await completeAuthRedirect("?code=from-chrome", "");
    expect(result).toEqual({ ok: true, next: "/account?mode=sign-in&confirmed=1" });
    expect(harness.getSession).toHaveBeenCalled();
  });

  it("treats a missing flow state the same way when no session was saved", async () => {
    harness.exchange.mockResolvedValue({
      data: { session: null },
      error: { message: "Flow state not found", code: "flow_state_not_found", status: 404 },
    });
    await expect(completeAuthRedirect("?code=from-mail-app", "")).resolves.toEqual({
      ok: true,
      next: "/account?mode=sign-in&confirmed=1",
    });
  });

  it("keeps a same-browser session when the second exchange says the verifier is gone", async () => {
    harness.exchange.mockResolvedValue({ data: { session: null }, error: verifierMissing });
    harness.getSession.mockResolvedValue({ data: { session: emailSession() } });
    await expect(completeAuthRedirect("?code=already-used", "")).resolves.toEqual({
      ok: true,
      next: "/account?confirmed=1",
    });
  });

  it("still sends a recovery session to the new-password page", async () => {
    harness.exchange.mockImplementation(async () => {
      harness.listener.current?.("PASSWORD_RECOVERY");
      return { data: { session: emailSession() }, error: null };
    });
    await expect(completeAuthRedirect("?code=recovery-code", "")).resolves.toEqual({
      ok: true,
      next: "/auth/update-password",
    });
  });

  it("asks for a new reset link when the recovery browser has no verifier", async () => {
    vi.stubGlobal("window", { location: { pathname: "/auth/update-password", search: "", hash: "" } });
    harness.exchange.mockResolvedValue({ data: { session: null }, error: verifierMissing });
    await expect(completeAuthRedirect("?code=recovery-code", "")).resolves.toEqual({
      ok: false,
      message: RESET_LINK_NEEDED,
    });
  });

  it("keeps an expired link friendly and does not claim the email was confirmed", async () => {
    const result = await completeAuthRedirect(
      "",
      "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
    );
    expect(result).toEqual({ ok: false, message: LINK_EXPIRED });
    expect(harness.exchange).not.toHaveBeenCalled();
  });

  it("does not follow a next path outside the app", async () => {
    harness.exchange.mockResolvedValue({ data: { session: emailSession() }, error: null });
    const result = await completeAuthRedirect("?code=abc&next=https://evil.example", "");
    expect(result).toEqual({ ok: true, next: "/account?confirmed=1" });
    if (result.ok) expect(isSafeAuthRedirect(result.next)).toBe(true);
  });

  it("leaves Google sign-in on the account page without the email-confirmed banner", async () => {
    harness.exchange.mockResolvedValue({ data: { session: emailSession("google") }, error: null });
    await expect(completeAuthRedirect("?code=google-return", "")).resolves.toEqual({
      ok: true,
      next: "/account",
    });
  });

  it("exchanges one code once when the callback mounts twice", async () => {
    harness.exchange.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { data: { session: emailSession() }, error: null };
    });
    const [first, second] = await Promise.all([
      completeAuthRedirect("?code=once", ""),
      completeAuthRedirect("?code=once", ""),
    ]);
    expect(harness.exchange).toHaveBeenCalledTimes(1);
    expect(first).toEqual({ ok: true, next: "/account?confirmed=1" });
    expect(second).toEqual(first);
  });
});

describe("confirmation routes", () => {
  it("handles /auth/callback, /auth/confirm, and /confirm without a 404", () => {
    for (const file of ["src/app/auth/callback/page.tsx", "src/app/auth/confirm/page.tsx", "src/app/confirm/page.tsx"]) {
      const source = readFileSync(path.join(process.cwd(), file), "utf8");
      expect(source).toContain("AuthCallbackScreen");
    }
    const supabase = readFileSync(path.join(process.cwd(), "src/lib/account/supabase.ts"), "utf8");
    expect(supabase).toMatch(/detectSessionInUrl:\s*false/);
    expect(supabase).toMatch(/emailRedirectTo:\s*authCallbackUrl\(\)/);
    expect(supabase).not.toMatch(/emailRedirectTo:\s*`[^`]*\?/);
    expect(skipsAgeGate("/auth/callback")).toBe(true);
    expect(skipsAgeGate("/auth/confirm")).toBe(true);
    expect(skipsAgeGate("/confirm")).toBe(true);
    expect(isSafeAuthRedirect("/nope")).toBe(false);
    expect(isSafeAuthRedirect("/auth/update-password")).toBe(true);
  });

  it("remembers a confirmation landing and removes the query flag", () => {
    const storage = new Map<string, string>();
    const location = {
      pathname: "/account",
      search: "?mode=sign-in&confirmed=1",
      hash: "",
      origin: "https://noble-bereans.vercel.app",
    };
    vi.stubGlobal("window", {
      location,
      sessionStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
        removeItem: (key: string) => {
          storage.delete(key);
        },
      },
      history: {
        replaceState: (_state: unknown, _title: string, href: string) => {
          const next = new URL(href, location.origin);
          location.pathname = next.pathname;
          location.search = next.search;
        },
      },
      dispatchEvent: () => true,
    });
    expect(captureConfirmationArrival()).toBe("sign-in");
    expect(location.search).toBe("?mode=sign-in");
    expect(EMAIL_CONFIRMED_SIGN_IN).toBe("Your email is confirmed — sign in below.");
    expect(EMAIL_CONFIRMED_WELCOME).toBe("Email confirmed! Welcome to Noble Bereans.");
  });
});
