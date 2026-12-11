import { savePlayerState } from "@/lib/account/repository";
import { getSupabaseBrowserClient } from "@/lib/account/supabase";
import { loadState } from "@/lib/storage";
import { scoreboardProfile } from "./board";

export type OwnScoreboardProfile = { username?: unknown; age_group?: unknown };

/**
 * The signed-in player's scoreboard row.
 * Eligibility is the server profile: teen, adult, or older, with an allowed username.
 */
export async function readOwnScoreboardProfile(): Promise<OwnScoreboardProfile | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;
  try {
    const session = await supabase.auth.getSession();
    const id = session.data.session?.user?.id;
    if (!id || typeof supabase.from !== "function") return null;
    const row = await supabase.from("profiles").select("username, age_group").eq("user_id", id).maybeSingle();
    if (!row || row.error || !row.data) return null;
    return row.data as OwnScoreboardProfile;
  } catch {
    return null;
  }
}

/** Copy an allowed account username onto this device so other screens can see it. */
export function syncUsernameToDevice(username: string): void {
  if (typeof window === "undefined") return;
  const allowed = scoreboardProfile({ username, age_group: "adult" });
  if (!allowed.ok) return;
  const local = loadState();
  if (!local || local.ageGroup === "child" || local.username === allowed.username) return;
  savePlayerState({ ...local, username: allowed.username });
}
