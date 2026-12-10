"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  accountBirth,
  ageGateFromBirthDate,
  ageGroupFromBirthDate,
  birthDateIso,
  loadDeviceBirthDate,
  saveAgeGate,
  saveDeviceBirthDate,
  type CalendarDate,
} from "@/lib/account/age-gate";
import { getSupabaseBrowserClient, signOut } from "@/lib/account/supabase";
import { useSignedIn } from "@/lib/account/use-access";
import { BirthdayForm } from "@/components/BirthdayForm";

const ASKED_PREFIX = "bible-trivia-birth-asked-";

/**
 * Asks for a birthday only when this device has never saved one.
 * It replaces the page under the header, the same way the username screen does.
 */
export function BirthDatePrompt({ children }: { children: ReactNode }) {
  const auth = useSignedIn();
  const [userId, setUserId] = useState<string | null>(null);
  const savedOnDevice = loadDeviceBirthDate();

  useEffect(() => {
    if (!auth.ready || !auth.email) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let active = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      const id = data.user?.id;
      if (!id || !active) return;
      const onDevice = loadDeviceBirthDate();
      if (onDevice) {
        const account = accountBirth();
        if (account) {
          const row = await supabase.from("profiles").select("birth_date").eq("user_id", id).maybeSingle();
          if (!active) return;
          if (!row.error && row.data && !row.data.birth_date) {
            await supabase.from("profiles").update({ birth_date: birthDateIso(account.birth) }).eq("user_id", id);
          }
        }
        window.localStorage.setItem(ASKED_PREFIX + id, "done");
        if (active) setUserId(null);
        return;
      }
      if (window.localStorage.getItem(ASKED_PREFIX + id) === "done") return;
      const row = await supabase.from("profiles").select("birth_date").eq("user_id", id).maybeSingle();
      if (!active || row.error || !row.data || row.data.birth_date) return;
      setUserId(id);
    });
    return () => {
      active = false;
    };
  }, [auth.ready, auth.email]);

  if (!userId || savedOnDevice) return children;

  async function finish(date: CalendarDate) {
    const group = ageGroupFromBirthDate(date);
    const supabase = getSupabaseBrowserClient();
    saveDeviceBirthDate(date);
    if (group === "child") {
      saveAgeGate(ageGateFromBirthDate(date));
      window.localStorage.setItem(ASKED_PREFIX + userId, "done");
      await signOut();
      setUserId(null);
      return;
    }
    if (!supabase) return;
    const { error } = await supabase.from("profiles").update({ birth_date: birthDateIso(date) }).eq("user_id", userId);
    if (error) return;
    saveAgeGate(ageGateFromBirthDate(date));
    window.localStorage.setItem(ASKED_PREFIX + userId, "done");
    setUserId(null);
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl" data-testid="birth-date-prompt" data-frame="below-header">
      <section className="grid min-w-0 max-w-full gap-5 rounded-3xl border border-line bg-card p-5">
        <h1 className="max-w-full text-3xl font-semibold break-words text-grove-deep">When is your birthday?</h1>
        <BirthdayForm onContinue={(date) => void finish(date)} />
      </section>
    </div>
  );
}
