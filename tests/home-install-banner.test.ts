// @vitest-environment happy-dom
import fs from "fs";
import path from "path";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetInstallCapture } from "@/lib/installCapture";
import { createLocalPlayerRepository, setPlayerRepository } from "@/lib/account/repository";
import { createState, writeLocalState } from "@/lib/storage";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/home",
}));

import { HomeClient } from "@/components/HomeClient";
import { HomeWithInstall } from "@/components/HomeWithInstall";
import { ProfileEditor } from "@/components/ProfileEditor";

const IOS_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

let root: Root | null = null;

function setIosSafari() {
  Object.defineProperty(navigator, "userAgent", { configurable: true, value: IOS_SAFARI });
  Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: 0 });
  Object.defineProperty(navigator, "standalone", { configurable: true, value: false });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({
      matches: false,
      media: "",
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
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  resetInstallCapture();
  window.localStorage.clear();
  replace.mockClear();
  setIosSafari();
  setPlayerRepository(createLocalPlayerRepository(window.localStorage));
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  resetInstallCapture();
  window.localStorage.clear();
});

describe("Add to Home Screen on /home", () => {
  it("renders the iOS Safari steps at the top of home, before the rest of the page", async () => {
    const page = fs.readFileSync(path.join(process.cwd(), "src/app/home/page.tsx"), "utf8");
    const frame = page.indexOf("<HomeWithInstall>");
    expect(frame).toBeGreaterThan(-1);
    expect(frame).toBeLessThan(page.indexOf("<DailyDevotionCard"));
    expect(frame).toBeLessThan(page.indexOf("<HomeClient"));

    const view = mount(
      createElement(HomeWithInstall, null, createElement("p", { "data-testid": "home-after-install" }, "Badge shelf")),
    );
    await flush();
    const html = view.innerHTML;
    const bannerAt = html.indexOf('data-testid="add-to-home-banner"');
    const restAt = html.indexOf('data-testid="home-after-install"');
    expect(bannerAt).toBeGreaterThan(-1);
    expect(restAt).toBeGreaterThan(bannerAt);
    const banner = view.querySelector("[data-testid=add-to-home-banner]");
    expect(banner?.textContent).toContain("Tap the Share button.");
    expect(banner?.textContent).toContain("Tap Add to Home Screen.");
    expect(banner?.textContent).toContain("Tap Add.");
    expect(view.scrollWidth).toBeLessThanOrEqual(375);
  });

  it("does not repeat the banner under the path once home itself has rendered", async () => {
    const state = createState("adult", "judah");
    state.placementComplete = true;
    state.placement = { cycle: 1, tier: "foundation", earned: 4, possible: 8, stage: "Seed" };
    writeLocalState(state, window.localStorage);
    const view = mount(
      createElement(HomeClient, { questions: [], nowIso: "2026-06-01T12:00:00.000Z", reducedMotion: true }),
    );
    await flush();
    expect(view.textContent).toContain("Badge shelf");
    expect(view.textContent).not.toContain("Your Knowledge Path");
    expect(view.querySelector("[data-testid=add-to-home-banner]")).toBeNull();
    expect(replace).not.toHaveBeenCalledWith("/placement");
  });

  it("puts the settings instructions above the guide list", async () => {
    const state = createState("adult", "judah");
    state.placementComplete = true;
    state.placement = { cycle: 1, tier: "foundation", earned: 1, possible: 4, stage: "Seed" };
    writeLocalState(state, window.localStorage);
    const view = mount(createElement(ProfileEditor, { lines: [], audioFiles: [], mode: "settings" }));
    await flush();
    const html = view.innerHTML;
    const settingsAt = html.indexOf('data-testid="add-to-home-settings"');
    const guideAt = html.indexOf("Choose a guide");
    expect(settingsAt).toBeGreaterThan(-1);
    expect(guideAt).toBeGreaterThan(settingsAt);
    expect(view.textContent?.indexOf("Add to Home Screen")).toBeLessThan(view.textContent?.indexOf("Choose a guide") ?? 0);
  });
});
