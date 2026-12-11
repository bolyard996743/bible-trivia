// @vitest-environment happy-dom
import { act, createElement, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/play",
}));

import { setPlayerRepository, type PlayerRepository } from "@/lib/account/repository";
import { emptyProgress } from "@/lib/game/progression";
import { createState, type StoredState } from "@/lib/storage";
import { useProfile } from "@/lib/use-profile";

let root: Root | null = null;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

function player(points: number): StoredState {
  return {
    ...createState("adult", "judah"),
    placementComplete: true,
    placement: { cycle: 1, tier: "foundation", earned: 0, possible: 1, stage: "Seed" },
    progress: { ...emptyProgress(), points },
  };
}

describe("profile reload during Continue", () => {
  it("keeps the saved question when an earlier account reload finishes late", async () => {
    const before = player(1);
    const after = player(9);
    let releaseStale: (state: StoredState) => void = () => {};
    let calls = 0;
    const repo: PlayerRepository = {
      kind: "local",
      load() {
        calls += 1;
        if (calls === 1) return Promise.resolve(before);
        if (calls === 2) {
          return new Promise((resolve) => {
            releaseStale = resolve;
          });
        }
        return new Promise(() => {});
      },
      async save() {},
      async loadMarks() {
        return [];
      },
      async saveMarks() {},
    };
    setPlayerRepository(repo);

    let save: ((next: StoredState) => void) | null = null;
    let points = "";
    function Probe() {
      const profile = useProfile();
      useEffect(() => {
        save = profile.save;
        points = String(profile.state?.progress.points ?? "");
      });
      return createElement("p", { "data-testid": "points" }, profile.state?.progress.points ?? "");
    }

    const container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(Probe));
      await Promise.resolve();
    });
    expect(container.querySelector("[data-testid=points]")?.textContent).toBe("1");

    window.dispatchEvent(new Event("bible-trivia-storage"));
    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      save?.(after);
      releaseStale(before);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector("[data-testid=points]")?.textContent).toBe("9");
    expect(points).toBe("9");
  });

  it("reads the account once when several screens subscribe", async () => {
    let calls = 0;
    const repo: PlayerRepository = {
      kind: "local",
      load() {
        calls += 1;
        return Promise.resolve(player(3));
      },
      async save() {},
      async loadMarks() {
        return [];
      },
      async saveMarks() {},
    };
    setPlayerRepository(repo);

    function Probe({ id }: { id: string }) {
      const profile = useProfile();
      return createElement("p", { "data-testid": id }, profile.ready ? String(profile.state?.progress.points ?? "") : "loading");
    }

    const container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement("div", null, createElement(Probe, { id: "a" }), createElement(Probe, { id: "b" }), createElement(Probe, { id: "c" })));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector("[data-testid=a]")?.textContent).toBe("3");
    expect(container.querySelector("[data-testid=b]")?.textContent).toBe("3");
    expect(container.querySelector("[data-testid=c]")?.textContent).toBe("3");
    expect(calls).toBe(1);
  });
});
