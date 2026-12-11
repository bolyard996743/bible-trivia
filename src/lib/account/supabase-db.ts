import type { SupabaseClient } from "@supabase/supabase-js";
import type { VerseMark } from "../bible/marks";
import type { StoredState } from "../storage";
import { hasDeviceProgress } from "./merge";
import { isAccountAge } from "./policy";
import {
  assertReferenceOnly,
  markToRow,
  profileToRow,
  questionsToRows,
  rowToMark,
  rowToState,
  type ProfileRow,
  type QuestionRow,
  type VerseMarkRow,
} from "./rows";

type Result<T> = { data: T | null; error: { message: string } | null };

export interface AccountQuery {
  select(columns?: string): AccountQuery;
  eq(column: string, value: string): AccountQuery;
  maybeSingle(): Promise<Result<ProfileRow>>;
  upsert(values: unknown): Promise<{ error: { message: string } | null }>;
  delete(): AccountQuery;
  then<TResult1 = { data: unknown; error: { message: string } | null }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: { message: string } | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2>;
}

export interface AccountClient {
  from(table: "profiles" | "question_progress" | "verse_marks"): AccountQuery;
}

const OPTIONAL_PROFILE_COLUMNS = ["badge_retries", "verse_streak"] as const;

function missingOptionalColumn(message: string): (typeof OPTIONAL_PROFILE_COLUMNS)[number] | null {
  if (!/column|schema cache/i.test(message)) return null;
  for (const column of OPTIONAL_PROFILE_COLUMNS) {
    if (message.includes(column)) return column;
  }
  return null;
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }, label: string): T | null {
  if (result.error) throw new Error(result.error.message || label);
  return result.data;
}

function isEmptyUnplaced(state: StoredState): boolean {
  return !state.placementComplete && !hasDeviceProgress(state, []);
}

export function createSupabasePlayerRepository(client: AccountClient | SupabaseClient, userId: string) {
  const db = client as AccountClient;
  let cached: Promise<StoredState | null> | null = null;
  const repo = {
    kind: "supabase" as const,
    async load(): Promise<StoredState | null> {
      if (cached) return cached;
      const promise = (async () => {
        const profileResult = await db.from("profiles").select("*").eq("user_id", userId).maybeSingle();
        const profile = unwrap(profileResult, "Could not load the account.");
        if (!profile) return null;
        const questionsResult = await db.from("question_progress").select("*").eq("user_id", userId);
        const questions = (unwrap(questionsResult, "Could not load question progress.") ?? []) as QuestionRow[];
        return rowToState(profile, questions);
      })();
      cached = promise;
      promise.catch(() => {
        if (cached === promise) cached = null;
      });
      return promise;
    },
    async save(state: StoredState): Promise<void> {
      cached = null;
      if (!isAccountAge(state.ageGroup)) {
        throw new Error("Children cannot have accounts.");
      }
      // A fresh Home Screen must not replace a finished placement with an empty profile.
      // If the account cannot be read, skip the write rather than risk wiping it.
      if (isEmptyUnplaced(state)) {
        try {
          const existing = await repo.load();
          if (existing && (existing.placementComplete || hasDeviceProgress(existing, []))) return;
        } catch {
          return;
        }
      }
      const profile = profileToRow(userId, state);
      const rows = questionsToRows(userId, state.progress);
      // Profile and question rows go out together. Deleting every question
      // row first was an extra round trip and left the account empty until
      // the insert finished. Upsert matches the primary key.
      const profileWrite = (async () => {
        let payload: ProfileRow = { ...profile };
        for (let attempt = 0; attempt < OPTIONAL_PROFILE_COLUMNS.length + 1; attempt += 1) {
          const saved = await db.from("profiles").upsert(payload);
          if (!saved.error) return;
          const missing = missingOptionalColumn(saved.error.message);
          if (!missing || !(missing in payload)) throw new Error(saved.error.message);
          const next: ProfileRow = { ...payload };
          delete next[missing];
          payload = next;
        }
        throw new Error("Could not save the account.");
      })();
      const questionWrite = (async () => {
        if (rows.length === 0) {
          const removed = await db.from("question_progress").delete().eq("user_id", userId);
          if (removed.error) throw new Error(removed.error.message);
          return;
        }
        const written = await db.from("question_progress").upsert(rows);
        if (written.error) throw new Error(written.error.message);
      })();
      await Promise.all([profileWrite, questionWrite]);
      cached = null;
    },
    async loadMarks(): Promise<VerseMark[]> {
      const result = await db.from("verse_marks").select("*").eq("user_id", userId);
      const rows = (unwrap(result, "Could not load notes.") ?? []) as VerseMarkRow[];
      return rows.flatMap((row) => {
        const mark = rowToMark(row);
        return mark ? [mark] : [];
      });
    },
    async saveMarks(marks: VerseMark[]): Promise<void> {
      const removed = await db.from("verse_marks").delete().eq("user_id", userId);
      if (removed.error) throw new Error(removed.error.message);
      if (marks.length === 0) return;
      const rows = marks.map((mark) => {
        const row = markToRow(userId, mark);
        assertReferenceOnly(row);
        return row;
      });
      const written = await db.from("verse_marks").upsert(rows);
      if (written.error) throw new Error(written.error.message);
    },
  };
  return repo;
}
