import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { mergeAccountProgress } from "@/lib/account/merge";
import { mergeBestPlayerState } from "@/lib/account/player-progress";
import { createLocalPlayerRepository, createSyncingRepository } from "@/lib/account/repository";
import { profileToRow, rowToState, type ProfileRow } from "@/lib/account/rows";
import { createSupabasePlayerRepository, type AccountQuery } from "@/lib/account/supabase-db";
import { createState, parseState, readLocalState, type StoredState } from "@/lib/storage";
import {
  applyVerseCompletion,
  daysBetween,
  graceAvailable,
  mergeVerseStreaks,
  normalizeVerseStreak,
  verseStreakLabel,
  verseStreakToJson,
  visibleVerseStreak,
  type VerseStreakRecord,
} from "@/lib/play/verse-streak";

function memory() {
  const items = new Map<string, string>();
  return {
    getItem(key: string) {
      return items.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      items.set(key, value);
    },
    removeItem(key: string) {
      items.delete(key);
    },
  };
}

function finished(day: string, streak: number, lastGraceOn: string | null = null, best = streak): VerseStreakRecord {
  return { lastCompletedOn: day, streak, best, lastGraceOn };
}

function tablesClient(options?: { reject?: Array<"badge_retries" | "verse_streak"> }) {
  const tables: Record<string, Record<string, unknown>[]> = {
    profiles: [],
    question_progress: [],
    verse_marks: [],
  };
  const rejected = new Set(options?.reject ?? []);
  function from(table: string): AccountQuery {
    const eqs: [string, string][] = [];
    let deleting = false;
    const matching = () => (tables[table] ?? []).filter((row) => eqs.every(([column, value]) => row[column] === value));
    const api = {
      select() {
        return api;
      },
      delete() {
        deleting = true;
        return api;
      },
      eq(column: string, value: string) {
        eqs.push([column, value]);
        return api;
      },
      async maybeSingle() {
        return { data: (matching()[0] as ProfileRow | undefined) ?? null, error: null };
      },
      async upsert(values: unknown) {
        const rows = Array.isArray(values) ? values : [values];
        for (const value of rows as Record<string, unknown>[]) {
          for (const column of rejected) {
            if (column in value) {
              return { error: { message: `Could not find the '${column}' column of 'profiles' in the schema cache` } };
            }
          }
          const list = tables[table] ?? [];
          const index = list.findIndex((row) => row.user_id === value.user_id && (table === "profiles" || row.question_id === value.question_id));
          if (index >= 0) list[index] = value;
          else list.push(value);
          tables[table] = list;
        }
        return { error: null };
      },
      then(onfulfilled: (value: { data: unknown; error: null }) => unknown) {
        if (deleting) {
          tables[table] = (tables[table] ?? []).filter((row) => !eqs.every(([column, value]) => row[column] === value));
        }
        return Promise.resolve({ data: matching(), error: null }).then(onfulfilled);
      },
    };
    return api as AccountQuery;
  }
  return { from, tables };
}

describe("gentle daily verse streak", () => {
  it("starts at one on the first completion", () => {
    expect(applyVerseCompletion(undefined, "2026-12-01")).toEqual(finished("2026-12-01", 1));
  });

  it("does not count the same Chicago day twice", () => {
    const first = applyVerseCompletion(undefined, "2026-12-01");
    const again = applyVerseCompletion(first, "2026-12-01");
    expect(again).toBe(first);
    expect(again?.streak).toBe(1);
  });

  it("adds one on the next calendar day", () => {
    const first = applyVerseCompletion(undefined, "2026-12-31");
    expect(applyVerseCompletion(first, "2027-01-01")).toEqual(finished("2027-01-01", 2));
  });

  it("keeps the streak when one day is missed and grace is free", () => {
    const current = finished("2026-12-03", 5);
    const next = applyVerseCompletion(current, "2026-12-05");
    expect(next).toEqual(finished("2026-12-05", 6, "2026-12-05"));
    expect(graceAvailable(null, "2026-12-05")).toBe(true);
  });

  it("starts again at one when another day is missed within 7 days of grace", () => {
    const current = finished("2026-12-07", 6, "2026-12-03");
    expect(daysBetween("2026-12-03", "2026-12-09")).toBe(6);
    expect(graceAvailable("2026-12-03", "2026-12-09")).toBe(false);
    const next = applyVerseCompletion(current, "2026-12-09");
    expect(next).toEqual({ lastCompletedOn: "2026-12-09", streak: 1, best: 6, lastGraceOn: "2026-12-03" });
    expect(verseStreakLabel(0)).toBeNull();
    expect(visibleVerseStreak(next, "2026-12-09")).toBe(1);
  });

  it("covers one missed day again once 7 days have passed since grace", () => {
    const current = finished("2026-12-08", 7, "2026-12-03");
    expect(daysBetween("2026-12-03", "2026-12-10")).toBe(7);
    expect(graceAvailable("2026-12-03", "2026-12-10")).toBe(true);
    expect(applyVerseCompletion(current, "2026-12-10")).toEqual(finished("2026-12-10", 8, "2026-12-10"));
  });

  it("starts again at one when two or more days are missed", () => {
    const current = finished("2026-12-01", 4);
    const next = applyVerseCompletion(current, "2026-12-04");
    expect(next).toEqual({ lastCompletedOn: "2026-12-04", streak: 1, best: 4, lastGraceOn: null });
    expect(applyVerseCompletion(finished("2026-12-01", 4, "2026-11-01"), "2026-12-06")?.streak).toBe(1);
  });

  it("walks grace once, ignores a same-day repeat, and resets a second miss inside the week", () => {
    let record = applyVerseCompletion(undefined, "2026-12-01");
    record = applyVerseCompletion(record, "2026-12-03");
    expect(record).toEqual(finished("2026-12-03", 2, "2026-12-03"));
    record = applyVerseCompletion(record, "2026-12-04");
    const repeated = applyVerseCompletion(record, "2026-12-04");
    expect(repeated).toBe(record);
    expect(record?.streak).toBe(3);
    expect(applyVerseCompletion(record, "2026-12-06")).toEqual({
      lastCompletedOn: "2026-12-06",
      streak: 1,
      best: 3,
      lastGraceOn: "2026-12-03",
    });
    expect(applyVerseCompletion(finished("2026-12-10", 9, "2026-12-03"), "2026-12-12")?.streak).toBe(10);
  });

  it("hides a quiet count and keeps the label warm", () => {
    const active = finished("2026-12-08", 4, "2026-12-01");
    expect(visibleVerseStreak(active, "2026-12-08")).toBe(4);
    expect(visibleVerseStreak(active, "2026-12-09")).toBe(4);
    expect(visibleVerseStreak(active, "2026-12-10")).toBe(4);
    expect(visibleVerseStreak(finished("2026-12-08", 4, "2026-12-08"), "2026-12-10")).toBe(0);
    expect(visibleVerseStreak(active, "2026-12-11")).toBe(0);
    expect(visibleVerseStreak(undefined, "2026-12-08")).toBe(0);
    expect(verseStreakLabel(1)).toBe("1 day in a row");
    expect(verseStreakLabel(4)).toBe("4 days in a row");
    const copy = `${verseStreakLabel(1)} ${verseStreakLabel(4)}`;
    expect(copy).not.toMatch(/shame|guilt|broke|broken|failed|missed|hurry|lazy|oops|too bad/i);
  });

  it("ignores a day that is not a calendar key and does not move backward", () => {
    const current = finished("2026-12-04", 2);
    expect(applyVerseCompletion(current, "yesterday")).toBe(current);
    expect(applyVerseCompletion(current, "2026-12-03")).toBe(current);
    expect(applyVerseCompletion(undefined, "nope")).toBeUndefined();
  });
});

describe("verse streak storage", () => {
  it("keeps a guest or child streak on this device and drops anything extra", () => {
    const state = createState("child", "judah");
    state.placementComplete = true;
    state.verseStreak = applyVerseCompletion(undefined, "2026-12-02");
    const storage = memory();
    storage.setItem("bible-trivia-v1", JSON.stringify({ ...state, verseStreak: { ...state.verseStreak, questionId: "c1", note: "Alpha Unique Choice" } }));
    const loaded = readLocalState(storage);
    expect(loaded?.verseStreak).toEqual(finished("2026-12-02", 1));
    expect(JSON.stringify(loaded?.verseStreak)).not.toContain("Alpha Unique Choice");
    expect(JSON.stringify(loaded)).not.toContain("@");
  });

  it("drops an empty or broken streak", () => {
    const state = createState("adult", "agnes");
    const raw = JSON.parse(JSON.stringify(state)) as StoredState & { verseStreak: unknown };
    raw.verseStreak = { lastCompletedOn: "2026-12-01", streak: 0, best: 3, lastGraceOn: null };
    expect(parseState(JSON.stringify(raw))?.verseStreak).toBeUndefined();
    expect(normalizeVerseStreak({})).toBeUndefined();
    expect(verseStreakToJson(undefined)).toEqual({});
  });

  it("round-trips the count on a profile without a question, name, or email", () => {
    const state = createState("adult", "shalom");
    state.verseStreak = finished("2026-12-09", 3, "2026-12-02", 5);
    const row = profileToRow("player-1", state);
    expect(row.verse_streak).toEqual({
      lastCompletedOn: "2026-12-09",
      streak: 3,
      best: 5,
      lastGraceOn: "2026-12-02",
    });
    expect(JSON.stringify(row.verse_streak)).not.toMatch(/question|answer|email|username|child|teen|adult|foundation/i);
    const loaded = rowToState(row, []);
    expect(loaded?.verseStreak).toEqual(state.verseStreak);
  });

  it("merges the later finish and keeps the later grace day", () => {
    const local = finished("2026-12-09", 2, "2026-12-09", 2);
    const remote = finished("2026-12-08", 6, "2026-12-01", 6);
    expect(mergeVerseStreaks(local, remote)).toEqual({
      lastCompletedOn: "2026-12-09",
      streak: 2,
      best: 6,
      lastGraceOn: "2026-12-09",
    });
    const device = createState("adult", "judah");
    device.verseStreak = local;
    const account = createState("adult", "judah");
    account.verseStreak = remote;
    expect(mergeAccountProgress(device, account).state?.verseStreak).toEqual(mergeVerseStreaks(local, remote));
    const child = createState("child", "judah");
    child.verseStreak = local;
    const kept = mergeAccountProgress(child, account);
    expect(kept.upload).toBe(false);
    expect(kept.state?.verseStreak).toEqual(local);
    expect(mergeBestPlayerState([device, account])?.verseStreak?.best).toBe(6);
  });

  it("saves the device copy when the account column is not applied yet", async () => {
    const storage = memory();
    const local = createLocalPlayerRepository(storage);
    const client = tablesClient({ reject: ["verse_streak"] });
    const remote = createSupabasePlayerRepository(client, "ada");
    const sync = createSyncingRepository(local, remote, true);
    const state = createState("adult", "zion");
    state.placementComplete = true;
    state.verseStreak = finished("2026-12-09", 4, null, 4);
    await expect(sync.save(state)).resolves.toBeUndefined();
    expect(readLocalState(storage)?.verseStreak).toEqual(state.verseStreak);
    const row = client.tables.profiles[0];
    expect(row?.user_id).toBe("ada");
    expect(row).not.toHaveProperty("verse_streak");
    expect(row).toHaveProperty("badge_retries");
  });

  it("still saves when both newer profile columns are missing", async () => {
    const client = tablesClient({ reject: ["badge_retries", "verse_streak"] });
    const remote = createSupabasePlayerRepository(client, "ada");
    const state = createState("teen", "hunter");
    state.verseStreak = finished("2026-12-01", 1);
    await expect(remote.save(state)).resolves.toBeUndefined();
    const row = client.tables.profiles[0];
    expect(row).not.toHaveProperty("verse_streak");
    expect(row).not.toHaveProperty("badge_retries");
    expect(row?.mascot).toBe("hunter");
  });

  it("leaves a child's streak on the device", async () => {
    const storage = memory();
    const client = tablesClient();
    const sync = createSyncingRepository(
      createLocalPlayerRepository(storage),
      createSupabasePlayerRepository(client, "ada"),
      true,
    );
    const state = createState("child", "judah");
    state.verseStreak = finished("2026-12-09", 2);
    await sync.save(state);
    expect(client.tables.profiles).toEqual([]);
    expect(readLocalState(storage)?.verseStreak?.streak).toBe(2);
  });
});

describe("verse streak migration", () => {
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261209200000_verse_streak.sql"), "utf8");

  it("adds an idempotent object column and does not store a question or open a new policy", () => {
    expect(sql).toContain("add column if not exists verse_streak jsonb not null default '{}'::jsonb");
    expect(sql).toContain("drop constraint if exists profiles_verse_streak_is_object");
    expect(sql).toContain("jsonb_typeof(verse_streak) = 'object'");
    expect(sql).toContain("Do not run this from the app");
    expect(sql).toContain("No question, answer, name, or email");
    expect(sql.toLowerCase()).not.toContain("create policy");
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql.toLowerCase()).not.toContain("grant ");
    expect(sql).not.toMatch(/question_id|verse_text/);
    expect(sql).not.toMatch(/create table/i);
  });
});
