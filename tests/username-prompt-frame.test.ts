// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGE_GATE_KEY } from "@/lib/account/age-gate";

const auth = vi.hoisted(() => ({
  userId: "user-1" as string | null,
  email: "player@example.com" as string | null,
  username: null as string | null,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/account",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

vi.mock("@/lib/account/supabase", () => ({
  isSupabaseConfigured: () => true,
  isUsernameAvailable: async () => true,
  signOut: vi.fn(),
  getSupabaseBrowserClient: () => ({
    auth: {
      getUser: async () => ({
        data: { user: auth.userId ? { id: auth.userId, email: auth.email } : null },
      }),
      getSession: async () => ({
        data: {
          session: auth.userId ? { user: { id: auth.userId, email: auth.email } } : null,
        },
      }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: auth.userId ? { username: auth.username, birth_date: "1990-04-09" } : null,
            error: null,
          }),
          update() {
            return { eq: async () => ({ error: null }) };
          },
        }),
      }),
    }),
  }),
}));

import { Shell } from "@/components/Shell";

let root: Root | null = null;

function accountPage() {
  return createElement(
    "section",
    { "data-testid": "account-body" },
    createElement("h1", null, "Account"),
    createElement(
      "div",
      { "data-testid": "merge-offer" },
      createElement("p", null, "Move this device's progress into your account?"),
      createElement("button", { type: "button", "data-testid": "merge-progress" }, "Merge progress"),
    ),
  );
}

function mount(width = 375) {
  const container = document.createElement("div");
  container.style.width = `${width}px`;
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(createElement(Shell, null, accountPage()));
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

function follows(earlier: Element | null, later: Element | null) {
  expect(earlier).not.toBeNull();
  expect(later).not.toBeNull();
  expect(earlier!.compareDocumentPosition(later!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}

function adultGate() {
  window.localStorage.setItem(AGE_GATE_KEY, JSON.stringify({ version: 1, bracket: "adult", under13: false }));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  auth.userId = "user-1";
  auth.email = "player@example.com";
  auth.username = null;
  adultGate();
  window.history.replaceState(null, "", "/account?asOf=2026-12-15");
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  window.localStorage.clear();
});

describe("choose a username framing", () => {
  it("sits in main below the Christmas header and does not keep Merge progress mounted", async () => {
    const view = mount(375);
    await flush();

    const header = view.querySelector("header.site-header");
    const garland = view.querySelector("[data-testid=christmas-garland]");
    const prompt = view.querySelector("[data-testid=username-prompt]");
    const main = view.querySelector("main");

    expect(header?.getAttribute("data-season")).toBe("christmas");
    expect(header?.contains(garland ?? null)).toBe(true);
    expect(main?.contains(prompt ?? null)).toBe(true);
    expect(header?.contains(prompt ?? null)).toBe(false);
    expect(prompt?.getAttribute("data-frame")).toBe("below-header");
    expect(prompt?.className ?? "").not.toMatch(/\bfixed\b|\babsolute\b|\binset-0\b/);
    follows(garland, prompt);
    follows(view.querySelector("[data-testid=christmas-cross]"), prompt);
    follows(view.querySelector(".logo-lockup"), prompt);

    expect(prompt?.textContent).toContain("Choose a username");
    expect(prompt?.textContent).toContain("This is your name on the leaderboard.");
    expect(view.querySelector("[data-testid=pick-username]")).not.toBeNull();
    expect(view.querySelector("[data-testid=merge-progress]")).toBeNull();
    expect(view.querySelector("[data-testid=merge-offer]")).toBeNull();
    expect(view.querySelector("[data-testid=account-body]")).toBeNull();
    expect(view.textContent).not.toContain("Merge progress");
    expect(view.scrollWidth).toBeLessThanOrEqual(375);
  });

  it("keeps the same in-flow frame when the header has no garland", async () => {
    window.history.replaceState(null, "", "/account?asOf=2026-06-15");
    const view = mount(375);
    await flush();

    const prompt = view.querySelector("[data-testid=username-prompt]");
    const header = view.querySelector("header.site-header");
    expect(header?.getAttribute("data-season")).not.toBe("christmas");
    expect(view.querySelector("[data-testid=christmas-garland]")).toBeNull();
    expect(view.querySelector("main")?.contains(prompt ?? null)).toBe(true);
    expect(header?.contains(prompt ?? null)).toBe(false);
    expect(prompt?.className ?? "").not.toMatch(/\bfixed\b|\babsolute\b|\binset-0\b/);
    follows(header, prompt);
    expect(view.querySelector("[data-testid=merge-progress]")).toBeNull();
    expect(view.textContent).toContain("Choose a username");
    expect(view.scrollWidth).toBeLessThanOrEqual(375);
  });

  it("shows the account page, including Merge progress, once a username exists", async () => {
    auth.username = "BraveLamb";
    const view = mount();
    await flush();
    expect(view.querySelector("[data-testid=username-prompt]")).toBeNull();
    expect(view.querySelector("[data-testid=merge-progress]")?.textContent).toBe("Merge progress");
    expect(view.querySelector("[data-testid=account-body]")).not.toBeNull();
  });

  it("leaves under-13 players on the account page without a username form", async () => {
    window.localStorage.setItem(AGE_GATE_KEY, JSON.stringify({ version: 1, bracket: "child", under13: true }));
    const view = mount();
    await flush();
    expect(view.querySelector("[data-testid=username-prompt]")).toBeNull();
    expect(view.textContent).not.toContain("Choose a username");
    expect(view.querySelector("[data-testid=merge-progress]")?.textContent).toBe("Merge progress");
  });
});
