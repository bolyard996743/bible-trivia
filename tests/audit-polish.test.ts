// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGE_GATE_KEY, DEVICE_BIRTH_KEY } from "@/lib/account/age-gate";
import { readDevotionCommentCount } from "@/lib/devotion/comment-count";
import type { DailyDevotionView } from "@/lib/devotion/types";

const auth = vi.hoisted(() => ({
  userId: "user-1" as string | null,
  email: "player@example.com" as string | null,
  username: null as string | null,
  birthDate: null as string | null,
  updates: [] as Record<string, unknown>[],
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/image", () => ({
  default: (props: { alt?: string }) => createElement("img", { alt: props.alt ?? "" }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/account",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

vi.mock("@/lib/account/supabase", () => ({
  isSupabaseConfigured: () => true,
  isUsernameAvailable: async () => true,
  signOut: vi.fn(async () => undefined),
  getSupabaseBrowserClient: () => ({
    auth: {
      getUser: async () => ({
        data: { user: auth.userId ? { id: auth.userId, email: auth.email } : null },
      }),
      getSession: async () => ({
        data: { session: auth.userId ? { user: { id: auth.userId, email: auth.email } } : null },
      }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: auth.userId ? { username: auth.username, birth_date: auth.birthDate } : null,
            error: null,
          }),
        }),
      }),
      update(values: Record<string, unknown>) {
        auth.updates.push(values);
        if (typeof values.username === "string") auth.username = values.username;
        if (typeof values.birth_date === "string") auth.birthDate = values.birth_date;
        return { eq: async () => ({ error: null }) };
      },
    }),
  }),
}));

import { AuthCallbackScreen } from "@/components/AuthCallbackScreen";
import { DailyDevotionCard } from "@/components/DailyDevotionCard";
import { Shell } from "@/components/Shell";

const devotion: DailyDevotionView = {
  id: "joshua-1",
  date: "2026-12-10",
  label: "Joshua 1:8 NKJV",
  imageSrc: "/devotion/coast.webp",
  imageAlt: "A quiet coast",
  bibleHref: "/bible?book=JOS&chapter=1",
  text: "This Book of the Law shall not depart from your mouth.",
  copyright: "Scripture taken from the New King James Version.",
  fumsToken: null,
};

let root: Root | null = null;

function mount(node: ReactNode, width = 375) {
  const container = document.createElement("div");
  container.style.width = `${width}px`;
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

function follows(earlier: Element | null, later: Element | null) {
  expect(earlier).not.toBeNull();
  expect(later).not.toBeNull();
  expect(earlier!.compareDocumentPosition(later!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}

function adultGate() {
  window.localStorage.setItem(AGE_GATE_KEY, JSON.stringify({ version: 1, bracket: "adult", under13: false }));
}

function accountPage() {
  return createElement(
    "section",
    { "data-testid": "account-body" },
    createElement("button", { type: "button", "data-testid": "merge-progress" }, "Merge progress"),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  auth.userId = "user-1";
  auth.email = "player@example.com";
  auth.username = null;
  auth.birthDate = null;
  auth.updates = [];
  adultGate();
  window.history.replaceState(null, "", "/account?asOf=2026-12-15");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ available: true, comments: [] }), { status: 200 })),
  );
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("daily devotion home card", () => {
  it("shows the Bible tab link with the verse, and keeps it when the verse is missing", () => {
    const loaded = mount(createElement(DailyDevotionCard, { devotion }));
    const link = loaded.querySelector("[data-testid=devotion-bible-link]");
    expect(link?.getAttribute("href")).toBe("/bible?book=JOS&chapter=1");
    expect(link?.textContent).toBe("Read it in the Bible tab");
    expect(loaded.querySelector("[data-testid=devotion-verse]")?.textContent).toContain("Book of the Law");
    expect(loaded.querySelector("[data-testid=devotion-fallback]")).toBeNull();
    expect(loaded.scrollWidth).toBeLessThanOrEqual(375);

    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    const missing = mount(createElement(DailyDevotionCard, { devotion: { ...devotion, text: null, copyright: null } }));
    expect(missing.querySelector("[data-testid=devotion-fallback] [data-testid=devotion-bible-link]")?.getAttribute("href")).toBe(
      "/bible?book=JOS&chapter=1",
    );
    expect(missing.querySelector("[data-testid=devotion-verse]")).toBeNull();
  });

  it("shows the comment count on the first render, including zero, and hides it when offline", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ available: true, comments: [{ id: "a" }, { id: "b" }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const view = mount(createElement(DailyDevotionCard, { devotion }));
    expect(view.querySelector("[data-testid=devotion-comment]")?.getAttribute("aria-expanded")).toBe("false");
    await flush();
    expect(view.querySelector("[data-testid=devotion-comment-count]")?.textContent).toBe("2");
    expect(view.querySelector("[data-testid=comment-sheet]")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/devotion/comments?date=2026-12-10", { cache: "no-store" });

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ available: true, comments: [] }), { status: 200 })));
    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    const zero = mount(createElement(DailyDevotionCard, { devotion }));
    await flush();
    expect(zero.querySelector("[data-testid=devotion-comment-count]")?.textContent).toBe("0");

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    const offline = mount(createElement(DailyDevotionCard, { devotion }));
    await flush();
    expect(offline.querySelector("[data-testid=devotion-comment-count]")).toBeNull();
    expect(offline.querySelector("[data-testid=devotion-bible-link]")).not.toBeNull();
    expect(await readDevotionCommentCount("2026-12-10", fetch)).toBeNull();
  });
});

describe("birthday gate framing", () => {
  it("renders the birthday card in main below the garland and not over the account page", async () => {
    auth.username = "BraveLamb";
    const view = mount(createElement(Shell, null, accountPage()));
    await flush();
    const prompt = view.querySelector("[data-testid=birth-date-prompt]");
    const header = view.querySelector("header.site-header");
    expect(header?.getAttribute("data-season")).toBe("christmas");
    expect(view.querySelector("main")?.contains(prompt ?? null)).toBe(true);
    expect(header?.contains(prompt ?? null)).toBe(false);
    expect(prompt?.getAttribute("data-frame")).toBe("below-header");
    expect(prompt?.className ?? "").not.toMatch(/\bfixed\b|\babsolute\b|\binset-0\b/);
    follows(view.querySelector("[data-testid=christmas-garland]"), prompt);
    expect(prompt?.textContent).toContain("When is your birthday?");
    expect(view.querySelector("[data-testid=merge-progress]")).toBeNull();
    expect(view.querySelector("[data-testid=username-prompt]")).toBeNull();
    expect(view.scrollWidth).toBeLessThanOrEqual(375);
  });

  it("does not bring the birthday gate back after a username save when the birthday is already on the device", async () => {
    window.localStorage.setItem(
      DEVICE_BIRTH_KEY,
      JSON.stringify({ year: 1990, month: 4, day: 9, recordedUnder13: false }),
    );
    const view = mount(createElement(Shell, null, accountPage()));
    await flush();
    expect(view.querySelector("[data-testid=username-prompt]")).not.toBeNull();
    expect(view.querySelector("[data-testid=birth-date-prompt]")).toBeNull();

    const input = view.querySelector<HTMLInputElement>("[data-testid=pick-username]");
    expect(input).not.toBeNull();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(input, "BraveLamb");
      input?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      view.querySelector("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(view.querySelector("[data-testid=username-prompt]")).toBeNull();
    expect(view.querySelector("[data-testid=birth-date-prompt]")).toBeNull();
    expect(view.querySelector("[data-testid=merge-progress]")).not.toBeNull();
    expect(window.localStorage.getItem(DEVICE_BIRTH_KEY)).toContain("1990");
    expect(auth.updates).toContainEqual({ birth_date: "1990-04-09" });
    expect(auth.updates).toContainEqual({ username: "BraveLamb" });
    expect(auth.birthDate).toBe("1990-04-09");
    expect(auth.username).toBe("BraveLamb");
  });

  it("leaves under-13 players on the page without a birthday or username form", async () => {
    window.localStorage.setItem(AGE_GATE_KEY, JSON.stringify({ version: 1, bracket: "child", under13: true }));
    const view = mount(createElement(Shell, null, accountPage()));
    await flush();
    expect(view.querySelector("[data-testid=birth-date-prompt]")).toBeNull();
    expect(view.querySelector("[data-testid=username-prompt]")).toBeNull();
    expect(view.textContent).not.toContain("When is your birthday?");
    expect(view.textContent).not.toContain("Choose a username");
    expect(view.querySelector("[data-testid=merge-progress]")).not.toBeNull();
    expect(auth.updates).toEqual([]);
  });
});

describe("fresh profile and confirm paint", () => {
  it("does not render Opening… or Signing you in… before /confirm settles", () => {
    const html = renderToStaticMarkup(createElement(AuthCallbackScreen));
    expect(html).not.toContain("Opening…");
    expect(html).not.toContain("Signing you in…");
    const confirm = readFileSync(path.join(process.cwd(), "src/app/confirm/page.tsx"), "utf8");
    const profile = readFileSync(path.join(process.cwd(), "src/app/profile/page.tsx"), "utf8");
    expect(confirm).toContain("fallback={null}");
    expect(profile).toContain("fallback={null}");
    expect(confirm).not.toContain("Opening…");
    expect(profile).not.toContain("Opening…");
  });
});
