import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { authCallbackUrl, passwordResetRedirectUrl } from "../site-url";
import { signupUserMetadata, type SignupAgeGroup } from "./signup-metadata";

let browserClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Anon key only. There is no service-role client. */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (typeof window === "undefined") return null;
  if (!browserClient) {
    browserClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL as string,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          // The callback page exchanges the code, verifies token_hash, and
          // reads hash tokens itself. Automatic detection races that work
          // and can delete the PKCE verifier before the exchange runs.
          detectSessionInUrl: false,
          flowType: "pkce",
        },
      },
    );
  }
  return browserClient;
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Sign-in is not configured.");
  const { data, error } = await supabase.rpc("username_available", { candidate: username });
  if (error) throw error;
  return data === true;
}

export async function signUpWithPassword(input: {
  email: string;
  password: string;
  username: string;
  birthDate: string;
  ageGroup: SignupAgeGroup;
}): Promise<{ needsConfirmation: boolean }> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Sign-in is not configured.");
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: signupUserMetadata({
        username: input.username,
        birthDate: input.birthDate,
        ageGroup: input.ageGroup,
      }),
      emailRedirectTo: authCallbackUrl(),
    },
  });
  if (error) throw error;
  return { needsConfirmation: !data.session };
}

export async function resendSignupConfirmation(email: string): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Sign-in is not configured.");
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: authCallbackUrl() },
  });
  if (error) throw error;
}

export async function signInWithPassword(input: { email: string; password: string }): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Sign-in is not configured.");
  const { error } = await supabase.auth.signInWithPassword(input);
  if (error) throw error;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Sign-in is not configured.");
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: passwordResetRedirectUrl(),
  });
  if (error) throw error;
}

export async function updatePassword(password: string): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Sign-in is not configured.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

export async function createProfileForNewAccount(input: {
  username: string;
  ageGroup: "teen" | "adult" | "older";
  birthDate: string;
  mascot?: "judah" | "agnes" | "shalom" | "zion" | "hunter";
}): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id;
  if (!userId) return;
  const existing = await supabase.from("profiles").select("user_id, birth_date").eq("user_id", userId).maybeSingle();
  if (existing.data) {
    const stored = existing.data as { birth_date?: string | null };
    if (stored.birth_date == null && input.birthDate) {
      const filled = await supabase
        .from("profiles")
        .update({ birth_date: input.birthDate, age_group: input.ageGroup })
        .eq("user_id", userId);
      if (filled.error) throw filled.error;
    }
    return;
  }
  const row: {
    user_id: string;
    age_group: "teen" | "adult" | "older";
    birth_date: string;
    mascot: "judah" | "agnes" | "shalom" | "zion" | "hunter";
    points: number;
    username?: string;
  } = {
    user_id: userId,
    age_group: input.ageGroup,
    birth_date: input.birthDate,
    mascot: input.mascot ?? "judah",
    points: 0,
  };
  if (input.username) row.username = input.username;
  const { error } = await supabase.from("profiles").insert(row);
  if (error) {
    const text = error.message.toLowerCase();
    if (text.includes("username") && /unique|duplicate|taken/.test(text)) throw error;
    const again = await supabase.from("profiles").select("user_id").eq("user_id", userId).maybeSingle();
    if (again.data) return;
    throw error;
  }
}

/**
 * Google sign-in and sign-up. Supabase sends the player back to /auth/callback,
 * and that page exchanges the code with the same path email links already use.
 */
export async function signInWithGoogle(): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Sign-in is not configured.");
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: authCallbackUrl() },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  await supabase.auth.signOut();
}
