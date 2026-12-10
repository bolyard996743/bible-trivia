"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { accountBirth, birthDateIso } from "@/lib/account/age-gate";
import { signupErrorMessage, USERNAME_TAKEN } from "@/lib/account/auth-errors";
import { getSupabaseBrowserClient, isUsernameAvailable } from "@/lib/account/supabase";
import { useSignedIn } from "@/lib/account/use-access";
import { validateUsername } from "@/lib/account/username";
import { savePlayerState } from "@/lib/account/repository";
import { loadState } from "@/lib/storage";

/**
 * Shown in place of the page when a signed-in player still needs a leaderboard name.
 * It lives in normal flow under the header so the logo and garland stay clear,
 * and the page underneath (including Merge progress) is not mounted with it.
 */
export function UsernamePrompt({ children }: { children: ReactNode }) {
  const auth = useSignedIn();
  const [userId, setUserId] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!auth.ready || !auth.email) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let active = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      const id = data.user?.id;
      if (!id || !active) return;
      const row = await supabase.from("profiles").select("username").eq("user_id", id).maybeSingle();
      if (!active || row.error || !row.data || row.data.username) return;
      setUserId(id);
    });
    return () => {
      active = false;
    };
  }, [auth.ready, auth.email]);

  if (!userId) return children;

  async function save(event: FormEvent) {
    event.preventDefault();
    const parsed = validateUsername(username);
    if (!parsed.ok) {
      setMessage(parsed.reason);
      return;
    }
    setSending(true);
    setMessage(null);
    try {
      if (!(await isUsernameAvailable(parsed.username))) {
        setMessage(USERNAME_TAKEN);
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const savedBirth = accountBirth();
      let birthDate: string | null = null;
      if (savedBirth) {
        const existing = await supabase.from("profiles").select("birth_date").eq("user_id", userId).maybeSingle();
        if (!existing.error && existing.data && !existing.data.birth_date) birthDate = birthDateIso(savedBirth.birth);
      }
      const { error } = await supabase
        .from("profiles")
        .update(birthDate ? { username: parsed.username, birth_date: birthDate } : { username: parsed.username })
        .eq("user_id", userId);
      if (error) {
        setMessage(signupErrorMessage(error));
        return;
      }
      const local = loadState();
      if (local) savePlayerState({ ...local, username: parsed.username });
      setUserId(null);
    } catch (error) {
      setMessage(signupErrorMessage(error));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl" data-testid="username-prompt" data-frame="below-header">
      <form onSubmit={(event) => void save(event)} className="grid min-w-0 max-w-full gap-4 rounded-3xl border border-line bg-card p-5">
        <h1 className="max-w-full text-3xl font-semibold break-words text-grove-deep">Choose a username</h1>
        <p className="max-w-full text-lg break-words text-ink">This is your name on the leaderboard. It cannot be changed later.</p>
        <label className="grid min-w-0 gap-2 text-lg" htmlFor="pick-username">
          Username
          <input
            id="pick-username"
            data-testid="pick-username"
            value={username}
            autoComplete="username"
            onChange={(event) => setUsername(event.target.value)}
            className="min-h-14 w-full min-w-0 rounded-2xl border border-line bg-parchment px-4"
            required
          />
        </label>
        <button type="submit" disabled={sending} className="w-full min-w-0 rounded-2xl bg-grove px-4 text-lg font-semibold text-white disabled:opacity-60">
          Save username
        </button>
        {message ? <p className="max-w-full break-words text-lg text-ink">{message}</p> : null}
      </form>
    </div>
  );
}
