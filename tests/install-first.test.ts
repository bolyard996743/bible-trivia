// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetInstallCapture } from "@/lib/installCapture";

const push = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
}));

import { AgeGate } from "@/components/AgeGate";

const IOS_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

let root: Root | null = null;

function setDevice(userAgent: string, standalone = false) {
  Object.defineProperty(navigator, "userAgent", { configurable: true, value: userAgent });
  Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: standalone ? 5 : 0 });
  Object.defineProperty(navigator, "standalone", { configurable: true, value: standalone });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: standalone && query.includes("display-mode: standalone"),
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      onchange: null,
      dispatchEvent() {
        return false;
      },
    }),
  });
}

function mount(node: ReactNode) {
  const container = document.createElement("div");
  container.style.width = "375px";
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return container;
}

async function flush() {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function setSelect(testId: string, value: string) {
  const input = document.querySelector<HTMLSelectElement>(`[data-testid=${testId}]`);
  if (!input) throw new Error(`missing ${testId}`);
  const setValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
  setValue?.call(input, value);
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

async function enterBirthday(year: string) {
  await flush();
  await act(async () => {
    setSelect("birth-month", "6");
    setSelect("birth-day", "15");
    setSelect("birth-year", year);
  });
  await act(async () => {
    document.querySelector<HTMLButtonElement>("[data-testid=birth-continue]")?.click();
  });
  await flush();
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  resetInstallCapture();
  window.localStorage.clear();
  window.sessionStorage.clear();
  push.mockClear();
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  resetInstallCapture();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("install-first onboarding", () => {
  it("shows Add to Home Screen before account creation on iPhone Safari, with a skip", async () => {
    setDevice(IOS_SAFARI);
    const view = mount(createElement(AgeGate));
    await enterBirthday("1990");
    expect(view.querySelector("[data-testid=install-first]")).not.toBeNull();
    expect(view.querySelector("[data-testid=age-choice]")).toBeNull();
    expect(view.textContent).toContain("Tap the Share button.");
    expect(view.textContent).toContain("Tap Add to Home Screen.");
    const skip = view.querySelector<HTMLButtonElement>("[data-testid=continue-in-browser]");
    expect(skip?.textContent).toBe("Continue in browser");
    expect(view.scrollWidth).toBeLessThanOrEqual(375);
    await act(async () => {
      skip?.click();
    });
    expect(view.querySelector("[data-testid=install-first]")).toBeNull();
    expect(view.querySelector("[data-testid=choose-create-account]")?.textContent).toBe("Create an account");
    expect(view.textContent).toContain("Sign in");
    expect(push).not.toHaveBeenCalled();
  });

  it("skips the install step in the installed Home Screen app", async () => {
    setDevice(IOS_SAFARI, true);
    const view = mount(createElement(AgeGate));
    await enterBirthday("1990");
    expect(view.querySelector("[data-testid=install-first]")).toBeNull();
    expect(view.querySelector("[data-testid=continue-in-browser]")).toBeNull();
    expect(view.querySelector("[data-testid=age-choice]")).not.toBeNull();
    expect(view.querySelector("[data-testid=choose-create-account]")?.textContent).toBe("Create an account");
  });

  it("skips the install step on a desktop browser", async () => {
    setDevice(DESKTOP);
    const view = mount(createElement(AgeGate));
    await enterBirthday("1990");
    expect(view.querySelector("[data-testid=install-first]")).toBeNull();
    expect(view.querySelector("[data-testid=age-choice]")).not.toBeNull();
  });

  it("sends a child to choose a guide and skips account creation", async () => {
    setDevice(IOS_SAFARI);
    const view = mount(createElement(AgeGate));
    await enterBirthday("2016");
    expect(view.querySelector("[data-testid=install-first]")).toBeNull();
    expect(view.querySelector("[data-testid=choose-create-account]")).toBeNull();
    expect(push).toHaveBeenCalledWith("/profile");
  });
});
