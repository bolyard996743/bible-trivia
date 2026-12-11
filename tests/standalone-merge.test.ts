// @vitest-environment happy-dom
import { act, createElement, useEffect, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountQuery } from "@/lib/account/supabase-db";

const replace = vi.hoisted(() => vi.fn());

const harness = vi.hoisted(() => {
  const tables: Record<string, Record<string, unknown>[]> = {
    profiles: [],
    question_progress: [],
    verse_marks: [],
  };
  const state = {
    tables,
    failLoad: 0,
    holdSave: false,
    waiters: [] as Array<(result: { error: { message: string } | null }) => void>,
  };

  function from(table: string): AccountQuery {
    const eqs: [string, string][] = [];
    let deleting = false;
    const matching = () =>
      (state.tables[table] ?? []).filter((row) => eqs.every(([column, value]) => row[column] === value));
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
        if (state.failLoad > 0) {
          state.failLoad -= 1;
          return { data: null, error: { message: "offline" } };
        }
        return { data: (matching()[0] as never) ?? null, error: null };
      },
      async upsert(values: unknown) {
        if (state.holdSave) {
          const result = await new Promise<{ error: { message: string } | null }>((resolve) => {
            state.waiters.push(resolve);
          });
          if (result.error) return result;
        }
        const rows = Array.isArray(values) ? values : [values];
        for (const value of rows as Record<string, unknown>[]) {
          const list = state.tables[table] ?? [];
          const index = list.findIndex((row) => {
            if (table === "profiles") return row.user_id === value.user_id;
            if (table === "verse_marks") return row.user_id === value.user_id && row.id === value.id;
            return row.user_id === value.user_id && row.question_id === value.question_id;
          });
          if (index >= 0) list[index] = { ...list[index], ...value };
          else list.push(value);
          state.tables[table] = list;
        }
        return { error: null };
      },
      then(onfulfilled: (value: { data: unknown; error: null }) => unknown) {
        if (deleting) {
          state.tables[table] = (state.tables[table] ?? []).filter(
            (row) => !eqs.every(([column, value]) => row[column] === value),
          );
        }
        return Promise.resolve({ data: matching(), error: null }).then(onfulfilled);
      },
    };
    return api as AccountQuery;
  }

  const client = {
    from,
    auth: {
      async getSession() {
        return { data: { session: { user: { id: "user-1", email: "player@example.com" } } } };
      },
      async getUser() {
        return { data: { user: { id: "user-1", email: "player@example.com", user_metadata: {} } } };
      },
      onAuthStateChange() {
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
  };

  return Object.assign(state, { client });
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/account",
}));

vi.mock("@/lib/account/supabase", () => ({
  isSupabaseConfigured: () => true,
  getSupabaseBrowserClient: () => harness.client,
  createProfileForNewAccount: vi.fn(async () => undefined),
  signInWithPassword: vi.fn(async () => undefined),
  signInWithGoogle: vi.fn(async () => undefined),
  signOut: vi.fn(async () => undefined),
  resendSignupConfirmation: vi.fn(async () => undefined),
  sendPasswordReset: vi.fn(async () => undefined),
}));

import { AccountScreen } from "@/components/AccountScreen";
import { HomeClient } from "@/components/HomeClient";
import { createSupabasePlayerRepository } from "@/lib/account/supabase-db";
import { createLocalPlayerRepository, setPlayerRepository } from "@/lib/account/repository";
import { acceptMerge, getMergeOffer, resetAccountCarryForTests, settleSignedInPlayer } from "@/lib/account/session";
import { emptyProgress } from "@/lib/game/progression";
import { createState, readLocalState, writeLocalState, type StoredState } from "@/lib/storage";
import { useProfile } from "@/lib/use-profile";

let root: Root | null = null;

function cloudProfile(): Record<string, unknown> | undefined {
  return harness.tables.profiles.find((row) => row.user_id === "user-1");
}

function placedCloud(): StoredState {
  const remote = createState("adult", "judah");
  remote.placementComplete = true;
  remote.placement = { cycle: 1, tier: "foundation", earned: 8, possible: 13, stage: "Sprout" };
  remote.progress = {
    ...emptyProgress(),
    masteredIds: ["q-cloud"],
    streak: 4,
    bestStreak: 6,
    stage: "Sprout",
    points: 20,
  };
  return remote;
}

function mount(node: ReactNode) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return container;
}

async function flush() {
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function releaseSaves(error: { message: string } | null) {
  const pending = harness.waiters.splice(0);
  for (const resolve of pending) resolve({ error });
}

function Probe() {
  const profile = useProfile();
  useEffect(() => {
    profile.save;
  }, [profile]);
  return createElement(
    "p",
    { "data-testid": "placed" },
    profile.ready ? String(Boolean(profile.state?.placementComplete)) : "loading",
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  harness.tables.profiles = [];
  harness.tables.question_progress = [];
  harness.tables.verse_marks = [];
  harness.failLoad = 0;
  harness.holdSave = false;
  harness.waiters = [];
  window.localStorage.clear();
  resetAccountCarryForTests();
  setPlayerRepository(createLocalPlayerRepository(window.localStorage));
  replace.mockClear();
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  resetAccountCarryForTests();
  window.localStorage.clear();
});

describe("Home Screen sign-in keeps cloud placement", () => {
  it("hydrates a guide-only Home Screen from the cloud and does not send /home to placement", async () => {
    const remoteRepo = createSupabasePlayerRepository(harness.client, "user-1");
    await remoteRepo.save(placedCloud());
    const before = JSON.stringify(harness.tables);
    const local = createState("adult", "hunter");
    writeLocalState(local, window.localStorage);

    await act(async () => {
      await settleSignedInPlayer("user-1");
    });

    const stored = readLocalState(window.localStorage);
    expect(stored?.placementComplete).toBe(true);
    expect(stored?.placement?.stage).toBe("Sprout");
    expect(stored?.progress.masteredIds).toEqual(["q-cloud"]);
    expect(stored?.progress.streak).toBe(4);
    expect(JSON.stringify(harness.tables)).toBe(before);
    expect(cloudProfile()?.placement_complete).toBe(true);
    expect(getMergeOffer()).toBeNull();

    replace.mockClear();
    const view = mount(
      createElement(HomeClient, { questions: [], nowIso: "2026-06-01T12:00:00.000Z", reducedMotion: true }),
    );
    await flush();
    expect(view.textContent).toContain("Badge shelf");
    expect(view.textContent).not.toContain("Your Knowledge Path");
    expect(replace).not.toHaveBeenCalledWith("/placement");
  });

  it("keeps cloud placement when Merge progress is tapped and the account write fails", async () => {
    const remoteRepo = createSupabasePlayerRepository(harness.client, "user-1");
    await remoteRepo.save(placedCloud());
    const local = createState("adult", "hunter");
    local.progress = { ...local.progress, missCounts: { "q-local": 1 } };
    writeLocalState(local, window.localStorage);

    const view = mount(
      createElement(
        "div",
        null,
        createElement(AccountScreen),
        createElement(Probe),
      ),
    );
    await flush();
    await act(async () => {
      await settleSignedInPlayer("user-1");
    });
    await flush();

    expect(view.querySelector("[data-testid=merge-progress]")?.textContent).toBe("Merge progress");
    expect(view.querySelector("[data-testid=placed]")?.textContent).toBe("false");
    harness.holdSave = true;
    await act(async () => {
      view.querySelector<HTMLButtonElement>("[data-testid=merge-progress]")?.click();
    });
    await flush();

    expect(view.querySelector("[data-testid=merge-progress]")?.textContent).toBe("Merging…");
    expect(view.querySelector("[data-testid=merge-progress]")?.getAttribute("aria-busy")).toBe("true");
    const hydrated = readLocalState(window.localStorage);
    expect(hydrated?.placementComplete).toBe(true);
    expect(hydrated?.placement?.stage).toBe("Sprout");
    expect(hydrated?.progress.masteredIds).toContain("q-cloud");
    expect(hydrated?.progress.missCounts?.["q-local"]).toBe(1);
    expect(view.querySelector("[data-testid=placed]")?.textContent).toBe("true");
    expect(cloudProfile()?.placement_complete).toBe(true);
    expect(harness.tables.question_progress.some((row) => row.question_id === "q-cloud")).toBe(true);

    await act(async () => {
      releaseSaves({ message: "The network dropped." });
    });
    await flush();
    harness.holdSave = false;

    expect(view.querySelector("[data-testid=merge-error]")?.textContent).toContain("Saving it to your account did not finish");
    expect(readLocalState(window.localStorage)?.placementComplete).toBe(true);
    expect(cloudProfile()?.placement_complete).toBe(true);
    expect(view.querySelector("[data-testid=placed]")?.textContent).toBe("true");

    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    replace.mockClear();
    const home = mount(
      createElement(HomeClient, { questions: [], nowIso: "2026-06-01T12:00:00.000Z", reducedMotion: true }),
    );
    await flush();
    expect(home.textContent).toContain("Badge shelf");
    expect(home.textContent).not.toContain("Your Knowledge Path");
    expect(replace).not.toHaveBeenCalledWith("/placement");
  });

  it("refetches a null offer snapshot and still hydrates placement", async () => {
    const remoteRepo = createSupabasePlayerRepository(harness.client, "user-1");
    await remoteRepo.save(placedCloud());
    const local = createState("adult", "agnes");
    local.progress = { ...local.progress, streak: 2, bestStreak: 2 };
    writeLocalState(local, window.localStorage);
    harness.failLoad = 1;

    await act(async () => {
      await settleSignedInPlayer("user-1");
    });
    expect(getMergeOffer()?.remote).toBeNull();

    const view = mount(createElement(AccountScreen));
    await flush();
    expect(view.querySelector("[data-testid=merge-progress]")?.textContent).toBe("Merge progress");
    await act(async () => {
      view.querySelector<HTMLButtonElement>("[data-testid=merge-progress]")?.click();
    });
    await flush();

    const stored = readLocalState(window.localStorage);
    expect(stored?.placementComplete).toBe(true);
    expect(stored?.progress.masteredIds).toContain("q-cloud");
    expect(stored?.progress.streak).toBeGreaterThanOrEqual(2);
    expect(cloudProfile()?.placement_complete).toBe(true);
    expect(view.querySelector("[data-testid=merge-error]")).toBeNull();
  });

  it("hydrates a fresh device from the cloud and skips Merge progress", async () => {
    const remoteRepo = createSupabasePlayerRepository(harness.client, "user-1");
    await remoteRepo.save(placedCloud());
    writeLocalState(createState("adult", "hunter"), window.localStorage);
    const view = mount(createElement(AccountScreen));
    await flush();
    await act(async () => {
      await settleSignedInPlayer("user-1");
    });
    await flush();
    expect(view.querySelector("[data-testid=merge-progress]")).toBeNull();
    expect(getMergeOffer()).toBeNull();
    expect(readLocalState(window.localStorage)?.placementComplete).toBe(true);
    expect(readLocalState(window.localStorage)?.progress.masteredIds).toContain("q-cloud");
  });

  it("still hydrates a fresh device when the first cloud read fails, without offering a merge", async () => {
    const remoteRepo = createSupabasePlayerRepository(harness.client, "user-1");
    await remoteRepo.save(placedCloud());
    writeLocalState(createState("adult", "hunter"), window.localStorage);
    harness.failLoad = 1;
    const view = mount(createElement(AccountScreen));
    await flush();
    await act(async () => {
      await settleSignedInPlayer("user-1");
    });
    await flush();
    expect(view.querySelector("[data-testid=merge-progress]")).toBeNull();
    expect(getMergeOffer()).toBeNull();
    expect(readLocalState(window.localStorage)?.placementComplete).toBe(true);
  });

  it("keeps the account username and does not offer Merge progress again after a merge and a reload", async () => {
    const remoteRepo = createSupabasePlayerRepository(harness.client, "user-1");
    const remote = placedCloud();
    remote.username = "Player1Test";
    await remoteRepo.save(remote);
    const local = createState("adult", "hunter");
    local.progress = { ...local.progress, missCounts: { "q-local": 1 } };
    writeLocalState(local, window.localStorage);

    await act(async () => {
      await settleSignedInPlayer("user-1");
    });
    expect(getMergeOffer()).not.toBeNull();
    expect(readLocalState(window.localStorage)?.username).toBe("Player1Test");

    await act(async () => {
      await acceptMerge();
    });
    expect(getMergeOffer()).toBeNull();
    expect(readLocalState(window.localStorage)?.username).toBe("Player1Test");
    expect(readLocalState(window.localStorage)?.progress.missCounts?.["q-local"]).toBe(1);
    expect(cloudProfile()?.username).toBe("Player1Test");

    resetAccountCarryForTests();
    await act(async () => {
      await settleSignedInPlayer("user-1");
    });
    expect(getMergeOffer()).toBeNull();
    expect(readLocalState(window.localStorage)?.username).toBe("Player1Test");
  });

  it("does not offer Merge progress when the device already matches the account", async () => {
    const remoteRepo = createSupabasePlayerRepository(harness.client, "user-1");
    const remote = placedCloud();
    remote.username = "Player2Test";
    await remoteRepo.save(remote);
    writeLocalState({ ...remote, mascot: "hunter" }, window.localStorage);
    const view = mount(createElement(AccountScreen));
    await flush();
    await act(async () => {
      await settleSignedInPlayer("user-1");
    });
    await flush();
    expect(view.querySelector("[data-testid=merge-progress]")).toBeNull();
    expect(getMergeOffer()).toBeNull();
    expect(readLocalState(window.localStorage)?.username).toBe("Player2Test");
  });

  it("does not upload a child device over a finished account", async () => {
    const remoteRepo = createSupabasePlayerRepository(harness.client, "user-1");
    await remoteRepo.save(placedCloud());
    const before = JSON.stringify(harness.tables);
    writeLocalState(createState("child", "agnes"), window.localStorage);
    await act(async () => {
      await settleSignedInPlayer("user-1");
    });
    expect(readLocalState(window.localStorage)?.ageGroup).toBe("child");
    expect(readLocalState(window.localStorage)?.placementComplete).toBe(false);
    expect(JSON.stringify(harness.tables)).toBe(before);
  });

  it("refuses to overwrite a finished account with an empty device profile", async () => {
    const remoteRepo = createSupabasePlayerRepository(harness.client, "user-1");
    await remoteRepo.save(placedCloud());
    await remoteRepo.save(createState("adult", "hunter"));
    const loaded = await remoteRepo.load();
    expect(loaded?.placementComplete).toBe(true);
    expect(loaded?.progress.masteredIds).toEqual(["q-cloud"]);
    expect(cloudProfile()?.placement_complete).toBe(true);
  });
});
