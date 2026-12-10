// @vitest-environment happy-dom
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const open = vi.hoisted(() => vi.fn());
const grade = vi.hoisted(() => vi.fn());
const prefetch = vi.hoisted(() => vi.fn());
const cache = vi.hoisted(() => new Map<string, unknown>());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: () => {}, push: () => {} }),
  usePathname: () => "/daily",
}));

vi.mock("@/lib/use-profile", () => ({
  useProfile: () => ({
    ready: true,
    state: {
      ageGroup: "child",
      mascot: "judah",
      soundOn: false,
      placementComplete: true,
      progress: { stage: "Seed" },
    },
    save: () => {},
  }),
}));

vi.mock("@/lib/play/tap-guard", () => ({
  TAP_GUARD_MS: 0,
  acceptGuardedTap: () => ({ accepted: true, submitted: true }),
}));

vi.mock("@/app/daily/actions", () => ({
  openVerseChallengeAction: (...args: unknown[]) => open(...args),
  gradeVerseChallengeAction: (...args: unknown[]) => grade(...args),
}));

vi.mock("@/lib/bible/passage-client", () => ({
  prefetchPassages: (refs: string[]) => {
    prefetch(refs);
    for (const ref of refs) {
      cache.set(ref, {
        bookId: "JHN",
        chapter: 11,
        verses: [{ bookId: "JHN", chapter: 11, verse: 35, text: "Jesus wept." }],
        copyright:
          "Scripture quotations marked NKJV are taken from the New King James Version®. Copyright © 1982 by Thomas Nelson. Used by permission. All rights reserved.",
        fumsToken: null,
        ref,
        verseStart: 35,
        verseEnd: 35,
      });
    }
  },
  peekPassage: (ref: string) => cache.get(ref) ?? null,
  loadPassageCached: async (ref: string) => {
    const data = cache.get(ref);
    return data ? { ok: true, data } : { ok: false, message: "missing" };
  },
}));

import { VerseChallengeClient } from "@/components/VerseChallengeClient";

const ASK = {
  id: "daily-sample",
  prompt: "Who wept?",
  choices: [
    { id: "a", text: "Alpha Unique Choice" },
    { id: "b", text: "Beta Other Choice" },
  ],
  refs: ["John 11:35"],
};

let root: Root | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  cache.clear();
  open.mockReset();
  grade.mockReset();
  prefetch.mockReset();
});

describe("daily wrong-answer verse", () => {
  it("prefetches the verse while the question is open so a miss does not flash the loading line", async () => {
    open.mockResolvedValue({ status: "ready", ask: ASK });
    grade.mockResolvedValue({
      correct: false,
      refs: ["John 11:35"],
      explanation: "The verse is worth reading.",
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(VerseChallengeClient));
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Who wept?");
    expect(prefetch).toHaveBeenCalledWith(["John 11:35"]);
    expect(container.textContent).not.toContain("Opening this verse…");
    expect(container.textContent).not.toContain("Jesus wept.");

    const wrong = container.querySelector("[data-testid=choice-b]");
    expect(wrong).toBeInstanceOf(HTMLButtonElement);
    await act(async () => {
      (wrong as HTMLButtonElement).click();
    });

    expect(container.querySelector("[data-testid=verse-challenge-miss]")).not.toBeNull();
    expect(container.textContent).toContain("Jesus wept.");
    expect(container.textContent).toContain("The verse is worth reading.");
    expect(container.textContent).not.toContain("Opening this verse…");
    expect(container.textContent).not.toContain("Alpha Unique Choice");
    expect(JSON.stringify(grade.mock.calls[0])).not.toContain("Alpha Unique Choice");
    const graded = await grade.mock.results[0]?.value;
    expect(JSON.stringify(graded)).not.toContain("Alpha Unique Choice");
  });
});
