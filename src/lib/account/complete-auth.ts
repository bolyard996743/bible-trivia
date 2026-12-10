import {
  callbackFailureMessage,
  isMissingPkceVerifier,
  LINK_UNUSABLE,
  RESET_LINK_NEEDED,
} from "./auth-errors";
import {
  CONFIRMED_ACCOUNT_PATH,
  CONFIRMED_SIGN_IN_PATH,
  isSafeAuthRedirect,
  planAuthCallback,
  SIGN_IN_PATH,
  UPDATE_PASSWORD_PATH,
} from "./auth-callback";
import { getSupabaseBrowserClient } from "./supabase";

export type AuthRedirectResult = { ok: true; next: string } | { ok: false; message: string };

type SessionLike = { user?: { app_metadata?: { provider?: unknown } } } | null;

function providerOf(session: SessionLike): string | null {
  const provider = session?.user?.app_metadata?.provider;
  return typeof provider === "string" ? provider : null;
}

function onRecoveryPage(): boolean {
  return typeof window !== "undefined" && window.location.pathname === "/auth/update-password";
}

function finish(next: string): AuthRedirectResult {
  if (!isSafeAuthRedirect(next)) return { ok: false, message: LINK_UNUSABLE };
  return { ok: true, next };
}

function successPath(recovery: boolean, session: SessionLike): string {
  if (recovery) return UPDATE_PASSWORD_PATH;
  if (providerOf(session) === "google") return "/account";
  return CONFIRMED_ACCOUNT_PATH;
}

/**
 * A missing verifier means Supabase already accepted the email link.
 * Send the player to sign in, unless this browser is finishing a password reset.
 */
function confirmedElsewhere(recovery: boolean): AuthRedirectResult {
  if (recovery || onRecoveryPage()) return { ok: false, message: RESET_LINK_NEEDED };
  return finish(CONFIRMED_SIGN_IN_PATH);
}

let inFlight: { key: string; promise: Promise<AuthRedirectResult> } | null = null;

/**
 * Turns a confirmation or reset link into a session.
 * A recovery session always continues to the update-password page.
 * One in-flight attempt is shared so a second mount cannot consume the code twice.
 */
export function completeAuthRedirect(search: string, hash: string): Promise<AuthRedirectResult> {
  const key = `${search}\n${hash}`;
  if (inFlight?.key === key) return inFlight.promise;
  const promise = runAuthRedirect(search, hash).finally(() => {
    if (inFlight?.promise === promise) inFlight = null;
  });
  inFlight = { key, promise };
  return promise;
}

async function runAuthRedirect(search: string, hash: string): Promise<AuthRedirectResult> {
  const plan = planAuthCallback(search, hash);
  if (plan.kind === "error") return { ok: false, message: plan.message };

  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { ok: false, message: "Sign-in isn't set up on this copy yet." };

  let recovery = plan.next === UPDATE_PASSWORD_PATH || onRecoveryPage();
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") recovery = true;
  });

  try {
    if (plan.kind === "exchange") {
      const exchanged = await supabase.auth.exchangeCodeForSession(plan.code);
      if (exchanged.error) {
        const existing = await supabase.auth.getSession();
        if (existing.data.session) return finish(successPath(recovery, existing.data.session));
        if (isMissingPkceVerifier(exchanged.error)) return confirmedElsewhere(recovery);
        return { ok: false, message: callbackFailureMessage(exchanged.error) };
      }
      const session = exchanged.data.session ?? (await supabase.auth.getSession()).data.session;
      if (!session) return { ok: false, message: LINK_UNUSABLE };
      return finish(successPath(recovery, session));
    }

    if (plan.kind === "verify") {
      const verified = await supabase.auth.verifyOtp({ token_hash: plan.tokenHash, type: plan.otpType });
      if (verified.error) {
        const existing = await supabase.auth.getSession();
        if (existing.data.session) return finish(successPath(recovery, existing.data.session));
        if (isMissingPkceVerifier(verified.error) && plan.otpType !== "recovery") return confirmedElsewhere(false);
        return { ok: false, message: callbackFailureMessage(verified.error) };
      }
      const session = verified.data.session ?? (await supabase.auth.getSession()).data.session;
      if (!session) return { ok: false, message: LINK_UNUSABLE };
      return finish(successPath(recovery, session));
    }

    if (plan.accessToken && plan.refreshToken) {
      const set = await supabase.auth.setSession({
        access_token: plan.accessToken,
        refresh_token: plan.refreshToken,
      });
      if (set.error) {
        const existing = await supabase.auth.getSession();
        if (existing.data.session) return finish(successPath(recovery, existing.data.session));
        return { ok: false, message: callbackFailureMessage(set.error) };
      }
      const session = set.data.session ?? (await supabase.auth.getSession()).data.session;
      if (!session) return { ok: false, message: LINK_UNUSABLE };
      return finish(successPath(recovery, session));
    }

    if (recovery) {
      const existing = await supabase.auth.getSession();
      if (existing.data.session) return finish(UPDATE_PASSWORD_PATH);
      return { ok: false, message: RESET_LINK_NEEDED };
    }

    const existing = await supabase.auth.getSession();
    if (existing.data.session) return finish("/account");
    return finish(SIGN_IN_PATH);
  } catch (error) {
    if (isMissingPkceVerifier(error)) {
      try {
        const existing = await supabase.auth.getSession();
        if (existing.data.session) return finish(successPath(recovery, existing.data.session));
      } catch {
        // The session read failed. The email link itself already succeeded.
      }
      return confirmedElsewhere(recovery);
    }
    return { ok: false, message: callbackFailureMessage(error) };
  } finally {
    data.subscription.unsubscribe();
  }
}
