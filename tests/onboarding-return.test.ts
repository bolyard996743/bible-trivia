// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGE_GATE_KEY } from "@/lib/account/age-gate";
import { useSyncExternalStore } from "react";

const nav = vi.hoisted(() => {
  let pathname = "/song/1";
  let search = "";
  const listeners = new Set<() => void>();
  const replaces: string[] = [];
  return {
    replaces,
    pathname: () => pathname,
    search: () => search,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    replace(href: string) {
      replaces.push(href);
      const url = new URL(href, "http://localhost:3000");
      pathname = url.pathname;
      search = url.search;
      window.history.replaceState(null, "", `${pathname}${search}`);
      for (const listener of listeners) listener();
    },
    set(path: string, nextSearch = "") {
      pathname = path;
      search = nextSearch;
      window.history.replaceState(null, "", `${pathname}${search}`);
      for (const listener of listeners) listener();
    },
    reset(path: string, nextSearch = "") {
      pathname = path;
      search = nextSearch;
      replaces.length = 0;
      window.history.replaceState(null, "", `${pathname}${search}`);
    },
  };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", async () => {
  const { useSyncExternalStore: subscribe } = await import("react");
  return {
    useRouter: () => ({ replace: (href: string) => nav.replace(href), push: vi.fn() }),
    usePathname: () => subscribe(nav.subscribe, nav.pathname, nav.pathname),
    useSearchParams: () => {
      const search = subscribe(nav.subscribe, nav.search, nav.search);
      return new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    },
  };
});

import { ResultsClient } from "@/components/ResultsClient";
import { Shell } from "@/components/Shell";
import {
  clearReturnPathIfArrived,
  pathAfterOnboarding,
  RETURN_PATH_KEY,
  routeSkipsOnboardingRedirect,
  safeReturnPath,
} from "@/lib/onboarding-return";
import { createState, writeLocalState } from "@/lib/storage";

let root: Root | null = null;

function Routed() {
  const pathname = useSyncExternalStore(nav.subscribe, nav.pathname, nav.pathname);
  const search = useSyncExternalStore(nav.subscribe, nav.search, nav.search);
  return createElement("p", { "data-testid": "routed" }, `${pathname}${search}`);
}

function mount() {
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(createElement(Shell, null, createElement(Routed)));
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

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  nav.reset("/song/1");
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/song/1");
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

describe("safe return paths", () => {
  it("accepts in-app paths and rejects off-site, protocol, and onboarding loops", () => {
    expect(safeReturnPath("/song/1")).toBe("/song/1");
    expect(safeReturnPath("/play?badge=foo")).toBe("/play?badge=foo");
    expect(safeReturnPath("/daily")).toBe("/daily");
    expect(safeReturnPath("/path")).toBe("/path");
    expect(safeReturnPath("/account?mode=sign-in")).toBe("/account?mode=sign-in");
    expect(safeReturnPath("https://evil.com")).toBeNull();
    expect(safeReturnPath("//evil.com")).toBeNull();
    expect(safeReturnPath("/\\evil.com")).toBeNull();
    expect(safeReturnPath("/%2F%2Fevil.com")).toBeNull();
    expect(safeReturnPath("/%5Cevil.com")).toBeNull();
    expect(safeReturnPath("/auth/callback")).toBeNull();
    expect(safeReturnPath("/auth/confirm?code=1")).toBeNull();
    expect(safeReturnPath("/confirm")).toBeNull();
    expect(safeReturnPath("/auth/update-password")).toBeNull();
    expect(safeReturnPath("/")).toBeNull();
    expect(safeReturnPath("/profile")).toBeNull();
    expect(safeReturnPath("/placement")).toBeNull();
    expect(safeReturnPath("/results")).toBeNull();
  });

  it("keeps auth links and a confirmed account off the welcome redirect", () => {
    expect(routeSkipsOnboardingRedirect("/auth/callback", "code=test-cross-browser")).toBe(true);
    expect(routeSkipsOnboardingRedirect("/auth/confirm", "")).toBe(true);
    expect(routeSkipsOnboardingRedirect("/confirm", "")).toBe(true);
    expect(routeSkipsOnboardingRedirect("/auth/update-password", "")).toBe(true);
    expect(routeSkipsOnboardingRedirect("/privacy", "")).toBe(true);
    expect(routeSkipsOnboardingRedirect("/account", "mode=sign-in&confirmed=1")).toBe(true);
    expect(routeSkipsOnboardingRedirect("/account", "confirmed=1")).toBe(true);
    expect(routeSkipsOnboardingRedirect("/account", "mode=sign-in")).toBe(false);
    expect(routeSkipsOnboardingRedirect("/song/1", "")).toBe(false);
    expect(routeSkipsOnboardingRedirect("/", "")).toBe(true);
  });

  it("returns to the deep link only after placement is complete, then forgets it", () => {
    const storage = {
      value: "/song/1",
      getItem: () => storage.value,
      setItem: (_key: string, value: string) => {
        storage.value = value;
      },
      removeItem: () => {
        storage.value = "";
      },
    };
    expect(pathAfterOnboarding(false, "/placement", storage)).toBe("/placement");
    expect(storage.value).toBe("/song/1");
    expect(pathAfterOnboarding(true, "/results", storage)).toBe("/song/1");
    expect(storage.value).toBe("/song/1");
    expect(pathAfterOnboarding(true, "/results", storage)).toBe("/song/1");
  });
});

describe("deep-link onboarding", () => {
  it("sends a fresh /song/1 visit through / and comes back only after onboarding", async () => {
    const view = mount();
    expect(view.textContent).not.toContain("Opening…");
    expect(view.textContent).not.toContain("routed");
    await flush();
    expect(nav.replaces).toEqual(["/"]);
    expect(window.localStorage.getItem(RETURN_PATH_KEY)).toBe("/song/1");
    expect(view.textContent).toContain("When is your birthday?");
    expect(view.textContent).not.toContain("Opening…");
    expect(document.querySelector("[data-testid=routed]")).toBeNull();
    expect(nav.replaces).toEqual(["/"]);
  });

  it("sends a fresh /challenge/[code] visit through onboarding and back to that link", async () => {
    nav.reset("/challenge/ab12cd34");
    mount();
    await flush();
    expect(nav.replaces).toEqual(["/"]);
    expect(window.localStorage.getItem(RETURN_PATH_KEY)).toBe("/challenge/ab12cd34");
    expect(safeReturnPath("/challenge/ab12cd34")).toBe("/challenge/ab12cd34");
    expect(routeSkipsOnboardingRedirect("/challenge/ab12cd34", "")).toBe(false);
    const storage = {
      value: "/challenge/ab12cd34",
      getItem: () => storage.value,
      setItem: (_key: string, value: string) => {
        storage.value = value;
      },
      removeItem: () => {
        storage.value = "";
      },
    };
    expect(pathAfterOnboarding(false, "/placement", storage)).toBe("/placement");
    expect(storage.value).toBe("/challenge/ab12cd34");
    expect(pathAfterOnboarding(true, "/results", storage)).toBe("/challenge/ab12cd34");
    expect(storage.value).toBe("/challenge/ab12cd34");
  });

  it("remembers a challenge link when a birthday is already saved and placement is not", async () => {
    window.localStorage.setItem(AGE_GATE_KEY, JSON.stringify({ version: 1, bracket: "adult", under13: false }));
    nav.reset("/challenge/ab12cd34");
    const view = mount();
    await flush();
    expect(nav.replaces).toEqual([]);
    expect(window.localStorage.getItem(RETURN_PATH_KEY)).toBe("/challenge/ab12cd34");
    expect(view.querySelector("[data-testid=age-gate]")).toBeNull();
    expect(view.querySelector("[data-testid=routed]")?.textContent).toBe("/challenge/ab12cd34");
  });

  it("sends the results step on to the challenge and clears the path only on arrival", async () => {
    const placed = createState("adult", "judah");
    placed.placementComplete = true;
    placed.placement = { cycle: 1, tier: "foundation", earned: 1, possible: 13, stage: "Seed" };
    writeLocalState(placed, window.localStorage);
    window.localStorage.setItem(RETURN_PATH_KEY, "/challenge/ab12cd34");
    nav.reset("/results");
    const container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(createElement(ResultsClient, { questions: [], lines: [] }));
    });
    await flush();
    expect(nav.replaces).toContain("/challenge/ab12cd34");
    expect(window.localStorage.getItem(RETURN_PATH_KEY)).toBe("/challenge/ab12cd34");
    clearReturnPathIfArrived("/challenge/ab12cd34");
    expect(window.localStorage.getItem(RETURN_PATH_KEY)).toBeNull();
    clearReturnPathIfArrived("/results");
    expect(window.localStorage.getItem(RETURN_PATH_KEY)).toBeNull();
  });

  it("keeps the query string for a shared play link", async () => {
    nav.reset("/play", "?badge=foo");
    mount();
    await flush();
    expect(nav.replaces).toEqual(["/"]);
    expect(window.localStorage.getItem(RETURN_PATH_KEY)).toBe("/play?badge=foo");
    expect(document.body.textContent).not.toContain("Opening…");
  });

  it("leaves confirmation links on their own page", async () => {
    for (const [path, search] of [
      ["/auth/callback", "?code=test-cross-browser"],
      ["/auth/confirm", "?token_hash=hash&type=signup"],
      ["/confirm", ""],
      ["/account", "?mode=sign-in&confirmed=1"],
    ] as const) {
      nav.reset(path, search);
      window.localStorage.clear();
      const view = mount();
      await flush();
      expect(nav.replaces).toEqual([]);
      expect(view.querySelector("[data-testid=age-gate]")).toBeNull();
      expect(view.textContent).not.toContain("When is your birthday?");
      expect(view.querySelector("[data-testid=routed]")?.textContent).toBe(`${path}${search}`);
      act(() => root?.unmount());
      root = null;
      document.body.innerHTML = "";
    }
  });

  it("does not trap Sign in in a redirect loop", async () => {
    nav.reset("/song/1");
    mount();
    await flush();
    expect(nav.replaces).toEqual(["/"]);
    window.localStorage.setItem(AGE_GATE_KEY, JSON.stringify({ version: 1, bracket: "adult", under13: false }));
    act(() => {
      window.dispatchEvent(new Event("bible-trivia-age-gate"));
      nav.set("/account", "?mode=sign-in");
    });
    await flush();
    expect(nav.replaces).toEqual(["/"]);
    expect(document.querySelector("[data-testid=age-gate]")).toBeNull();
    expect(document.querySelector("[data-testid=routed]")?.textContent).toBe("/account?mode=sign-in");
    expect(window.localStorage.getItem(RETURN_PATH_KEY)).toBe("/song/1");
  });
});
