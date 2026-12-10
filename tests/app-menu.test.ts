// @vitest-environment happy-dom
import fs from "fs";
import path from "path";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGE_GATE_KEY } from "@/lib/account/age-gate";
import { createState, STORAGE_KEY, type StoredState } from "@/lib/storage";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/home",
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
}));

import { AppMenu } from "@/components/AppMenu";
import { MainNav } from "@/components/MainNav";

let root: Root | null = null;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  window.localStorage.clear();
});

function seed(age: "adult" | "child", soundOn = true) {
  const state: StoredState = createState(age, "judah");
  state.placementComplete = true;
  state.soundOn = soundOn;
  state.placement = { cycle: 1, tier: "foundation", earned: 0, possible: 1, stage: "Seed" };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  window.localStorage.setItem(
    AGE_GATE_KEY,
    JSON.stringify({ version: 1, bracket: age, under13: age === "child" }),
  );
}

async function mount() {
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(
      createElement("div", null, createElement(AppMenu), createElement(MainNav)),
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  return container;
}

function button() {
  const node = document.querySelector("[data-testid=nav-menu]");
  if (!(node instanceof HTMLButtonElement)) throw new Error("missing menu button");
  return node;
}

function press(key: string, init: KeyboardEventInit = {}) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...init }));
  });
}

describe("header menu", () => {
  it("opens and closes, traps focus, and returns focus on Escape and an outside click", async () => {
    seed("adult");
    await mount();
    const menu = button();
    expect(menu.tagName).toBe("BUTTON");
    expect(menu.getAttribute("aria-label")).toBe("Menu");
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(menu.getAttribute("aria-controls")).toBe("app-menu");
    expect(menu.textContent?.trim()).toBe("");
    expect(document.getElementById("app-menu")).toBeNull();

    const svg = menu.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("stroke")).toBe("currentColor");
    expect(svg?.getAttribute("stroke-linecap")).toBe("round");
    const lines = [...(svg?.querySelectorAll("line") ?? [])];
    expect(lines).toHaveLength(7);
    const lengths = lines.map((line) => Math.abs(Number(line.getAttribute("x2")) - Number(line.getAttribute("x1"))));
    const ys = lines.map((line) => Number(line.getAttribute("y1")));
    expect(lengths[2]).toBeGreaterThan(lengths[0] ?? 0);
    expect(lengths.filter((_, index) => index !== 2).every((length) => length === lengths[0])).toBe(true);
    const gaps = ys.slice(1).map((y, index) => y - (ys[index] ?? 0));
    expect(new Set(gaps).size).toBe(1);
    expect(ys[2]).toBeLessThan((ys[0] ?? 0) + ((ys[6] ?? 0) - (ys[0] ?? 0)) / 2);

    const main = document.querySelector('nav[aria-label="Main"]');
    expect([...main?.querySelectorAll("a") ?? []].map((link) => link.textContent)).toEqual([
      "Home",
      "Play",
      "Bible",
      "My Verses",
    ]);
    expect(main?.textContent).not.toContain("Leaderboards");
    expect(main?.textContent).not.toContain("Settings");
    expect(main?.textContent).not.toContain("Account");

    menu.focus();
    act(() => menu.click());
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    const panel = document.getElementById("app-menu");
    expect(panel?.getAttribute("role")).toBe("dialog");
    expect(panel?.getAttribute("aria-modal")).toBe("true");
    expect(panel?.textContent).toContain("Leaderboards");
    expect(panel?.textContent).toContain("Settings");
    expect(panel?.textContent).toContain("Account");
    const sound = document.querySelector("[data-testid=sound-toggle]");
    expect(sound?.getAttribute("role")).toBe("switch");
    expect(document.activeElement).toBe(sound);

    const items = [...(panel?.querySelectorAll<HTMLElement>("button, a[href]") ?? [])];
    expect(items.length).toBeGreaterThan(1);
    items[items.length - 1]?.focus();
    press("Tab");
    expect(document.activeElement).toBe(items[0]);
    press("Tab", { shiftKey: true });
    expect(document.activeElement).toBe(items[items.length - 1]);

    press("Escape");
    expect(document.getElementById("app-menu")).toBeNull();
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menu);

    act(() => menu.click());
    expect(document.getElementById("app-menu")).not.toBeNull();
    const backdrop = document.querySelector("[data-testid=app-menu-backdrop]");
    act(() => {
      if (backdrop instanceof HTMLElement) backdrop.click();
    });
    expect(document.getElementById("app-menu")).toBeNull();
    expect(document.activeElement).toBe(menu);

    act(() => menu.click());
    act(() => menu.click());
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menu);
  });

  it("hides Account for a player under 13 and still toggles sound", async () => {
    seed("child", true);
    await mount();
    act(() => button().click());
    const panel = document.getElementById("app-menu");
    expect(panel?.textContent).toContain("Leaderboards");
    expect(panel?.textContent).toContain("Settings");
    expect(panel?.querySelector('a[href="/account"]')).toBeNull();
    expect(panel?.textContent).not.toContain("Account");

    const sound = document.querySelector("[data-testid=sound-toggle]");
    expect(sound?.getAttribute("aria-checked")).toBe("true");
    expect(sound?.getAttribute("aria-label")).toBe("Sound on");
    act(() => {
      if (sound instanceof HTMLElement) sound.click();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    const next = document.querySelector("[data-testid=sound-toggle]");
    expect(next?.getAttribute("aria-checked")).toBe("false");
    expect(next?.getAttribute("aria-label")).toBe("Sound off");
    expect(next?.textContent).toContain("Sound off");
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { soundOn?: boolean };
    expect(stored.soundOn).toBe(false);

    act(() => {
      document.querySelector("[data-testid=sound-toggle]")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(document.querySelector("[data-testid=sound-toggle]")?.getAttribute("aria-checked")).toBe("true");
    const back = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { soundOn?: boolean };
    expect(back.soundOn).toBe(true);
  });

  it("keeps the menu motion off when the player prefers less motion", () => {
    const css = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
    const allowed = css.slice(
      css.indexOf("@media (prefers-reduced-motion: no-preference)"),
      css.indexOf("@media (prefers-reduced-motion: reduce)"),
    );
    const reduced = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
    expect(allowed).toContain(".app-menu-panel");
    expect(allowed).toContain("app-menu-in");
    expect(reduced).toContain(".app-menu-panel");
    expect(reduced).toContain("animation: none");
    const home = fs.readFileSync(path.join(process.cwd(), "src/app/home/page.tsx"), "utf8");
    const devotion = home.indexOf("<DailyDevotionCard");
    const challenge = home.indexOf("<VerseChallengeCard");
    const song = home.indexOf("<SongOfWeekCard");
    const client = home.indexOf("<HomeClient");
    expect(devotion).toBeGreaterThanOrEqual(0);
    expect(devotion).toBeLessThan(challenge);
    expect(challenge).toBeLessThan(song);
    expect(song).toBeLessThan(client);
    const homeClient = fs.readFileSync(path.join(process.cwd(), "src/components/HomeClient.tsx"), "utf8");
    const pathPanel = fs.readFileSync(path.join(process.cwd(), "src/components/KnowledgePathPanel.tsx"), "utf8");
    expect(homeClient).not.toContain('variant="reached"');
    expect(homeClient).not.toContain("Your Knowledge Path");
    expect(pathPanel).toContain('variant="reached"');
    expect(homeClient.toLowerCase()).not.toMatch(/\b(difficulty|easy|intermediate|advanced|expert)\b/);
  });
});
