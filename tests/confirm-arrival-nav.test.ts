// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasConfirmationArrival } from "@/lib/account/confirmed-arrival";

const nav = vi.hoisted(() => {
  let pathname = "/auth/callback";
  let search = "?code=test-cross-browser";
  const listeners = new Set<() => void>();
  let onReplace: ((href: string) => void) | null = null;
  return {
    pathname: () => pathname,
    search: () => search,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setOnReplace(check: ((href: string) => void) | null) {
      onReplace = check;
    },
    replace(href: string) {
      onReplace?.(href);
      const url = new URL(href, "http://localhost:3000");
      pathname = url.pathname;
      search = url.search;
      // App Router client navigations notify React state only.
      // They do not fire popstate, and window.location can still show the link page.
      for (const listener of listeners) listener();
    },
    reset() {
      pathname = "/auth/callback";
      search = "?code=test-cross-browser";
      onReplace = null;
    },
  };
});

const completeAuth = vi.hoisted(() =>
  vi.fn(async (): Promise<{ ok: true; next: string } | { ok: false; message: string }> => ({
    ok: true,
    next: "/account?mode=sign-in&confirmed=1",
  })),
);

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

vi.mock("@/lib/account/complete-auth", () => ({
  completeAuthRedirect: () => completeAuth(),
}));

import { usePathname } from "next/navigation";
import { AccountScreen } from "@/components/AccountScreen";
import { AuthCallbackScreen } from "@/components/AuthCallbackScreen";
import { Shell } from "@/components/Shell";
import { EMAIL_CONFIRMED_SIGN_IN } from "@/lib/account/confirmed-arrival";

let root: Root | null = null;
let popstateCount = 0;

function onPopState() {
  popstateCount += 1;
}

function Outlet() {
  const pathname = usePathname();
  if (pathname === "/account") return createElement(AccountScreen);
  return createElement(AuthCallbackScreen);
}

function render(node: ReactNode) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return container;
}

async function settle() {
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

beforeEach(() => {
  nav.reset();
  completeAuth.mockClear();
  completeAuth.mockResolvedValue({ ok: true, next: "/account?mode=sign-in&confirmed=1" });
  popstateCount = 0;
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/auth/callback?code=test-cross-browser");
  window.addEventListener("popstate", onPopState);
});

afterEach(() => {
  window.removeEventListener("popstate", onPopState);
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  nav.reset();
});

describe("cross-browser confirmation navigation", () => {
  it("skips the birthday gate when a fresh browser is redirected from the confirmation link", async () => {
    expect(window.localStorage.getItem("bible-trivia-birth-v1")).toBeNull();
    nav.setOnReplace((href) => {
      expect(href).toBe("/account?mode=sign-in&confirmed=1");
      expect(window.location.pathname).toBe("/auth/callback");
      expect(window.location.search).toBe("?code=test-cross-browser");
      expect(hasConfirmationArrival()).toBe(true);
    });

    render(createElement(Shell, null, createElement(Outlet)));
    await settle();

    expect(popstateCount).toBe(0);
    expect(document.querySelector("[data-testid=age-gate]")).toBeNull();
    expect(document.body.textContent).not.toContain("When is your birthday?");
    expect(document.body.textContent).not.toContain("Tell us your birthday first.");
    expect(document.querySelector("[data-testid=email-confirmed-banner]")?.textContent).toBe(EMAIL_CONFIRMED_SIGN_IN);
    expect(document.querySelector("[data-testid=account-email]")).not.toBeNull();
    expect(document.querySelector("[data-testid=account-submit]")?.textContent).toBe("Sign in");
  });
});
