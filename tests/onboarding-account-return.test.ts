// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createState, type StoredState } from "@/lib/storage";

const replace = vi.hoisted(() => vi.fn());
const profile = vi.hoisted(() => ({
  state: null as StoredState | null,
  email: null as string | null,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/account",
  useSearchParams: () => new URLSearchParams("mode=sign-in"),
}));

vi.mock("@/lib/use-profile", () => ({
  useProfile: () => ({ state: profile.state, ready: true, save: vi.fn() }),
}));

vi.mock("@/lib/account/use-access", () => ({
  useSignedIn: () => ({ email: profile.email, ready: true, configured: true }),
  useAgeGate: () => ({ value: { version: 1, bracket: "adult", under13: false }, ready: true }),
}));

vi.mock("@/lib/account/supabase", () => ({
  isSupabaseConfigured: () => true,
  getSupabaseBrowserClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: null } }),
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  }),
  signInWithPassword: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOut: vi.fn(),
  createProfileForNewAccount: vi.fn(),
  resendSignupConfirmation: vi.fn(),
  sendPasswordReset: vi.fn(),
}));

import { AccountScreen } from "@/components/AccountScreen";
import { RETURN_PATH_KEY } from "@/lib/onboarding-return";

let root: Root | null = null;

function render() {
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(createElement(AccountScreen));
  });
  return container;
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  window.history.replaceState(null, "", "/account?mode=sign-in");
  replace.mockClear();
  const state = createState("adult", "judah");
  state.placementComplete = true;
  profile.state = state;
  profile.email = "player@example.com";
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

describe("return after sign-in", () => {
  it("sends a placed player to the saved deep link and does not keep it", async () => {
    window.localStorage.setItem(RETURN_PATH_KEY, "/daily");
    render();
    await flush();
    expect(replace).toHaveBeenCalledWith("/daily");
    expect(window.localStorage.getItem(RETURN_PATH_KEY)).toBeNull();
  });

  it("stays on sign-in when placement is not finished", async () => {
    profile.state = createState("adult", "judah");
    window.localStorage.setItem(RETURN_PATH_KEY, "/path");
    const view = render();
    await flush();
    expect(replace).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(RETURN_PATH_KEY)).toBe("/path");
    expect(view.textContent).toContain("Signed in as player@example.com.");
  });
});
