// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgeGate } from "@/lib/account/age-gate";
import { REPORT_SAVED } from "@/lib/report/problem";

const access = vi.hoisted(() => ({
  age: { version: 1, bracket: "child", under13: true } as AgeGate,
  email: "player@example.com" as string | null,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {} }),
}));

vi.mock("@/lib/use-profile", () => ({
  useProfile: () => ({ state: null, ready: true }),
}));

vi.mock("@/lib/account/use-access", () => ({
  useAgeGate: () => ({ value: access.age, ready: true }),
  useSignedIn: () => ({ email: access.email, ready: true, configured: Boolean(access.email) }),
}));

import { ProfileEditor } from "@/components/ProfileEditor";

let root: Root | null = null;

/** Assembled only in the test, so the suite can look for an address the app must not print. */
function hiddenAddress(): string {
  return ["BolyardGarage", "gmail.com"].join(String.fromCharCode(64));
}

function mount(node: ReactNode) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return container;
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("report a problem", () => {
  it("sits above Delete account for a child and keeps the address off the page", async () => {
    const address = hiddenAddress();
    access.age = { version: 1, bracket: "child", under13: true };
    access.email = "player@example.com";

    const view = mount(createElement(ProfileEditor, { lines: [], audioFiles: [], mode: "settings" }));
    const report = view.querySelector("[data-testid=report-problem]");
    const remove = view.querySelector("[data-testid=delete-account]");
    if (!(report instanceof HTMLButtonElement) || !(remove instanceof HTMLButtonElement)) {
      throw new Error("missing settings controls");
    }
    expect(report.textContent).toBe("Report a problem");
    expect(report.getAttribute("type")).toBe("button");
    expect(report.getAttribute("href")).toBeNull();
    expect(remove.textContent).toBe("Delete account");

    const buttons = [...view.querySelectorAll("button")];
    expect(buttons.at(-1)).toBe(remove);
    expect(buttons.at(-2)).toBe(report);
    expect(report.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(view.textContent).not.toContain(address);
    expect(view.innerHTML).not.toContain(address);
    expect(view.innerHTML).not.toContain(address.split("@")[0] ?? "");
    expect(view.innerHTML).not.toContain("mailto:");
    expect(view.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(view.querySelector("[data-testid=report-problem-form]")).toBeNull();

    const assigned: string[] = [];
    const assign = vi.spyOn(window.location, "assign").mockImplementation((url) => {
      assigned.push(String(url));
    });
    const calls: { url: string; body: string }[] = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), body: String(init?.body ?? "") });
      return { ok: true, json: async () => ({ ok: true }) };
    });
    vi.stubGlobal("fetch", fetchMock);
    act(() => {
      report.click();
    });
    const form = view.querySelector("[data-testid=report-problem-form]");
    const area = view.querySelector("[data-testid=report-problem-message]");
    expect(form).toBeInstanceOf(HTMLFormElement);
    expect(area).toBeInstanceOf(HTMLTextAreaElement);
    expect(view.textContent).toContain("You do not need to share your name.");
    expect(area?.getAttribute("placeholder")).toBeNull();
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      setter?.call(area, "The verse page looked stuck.");
      area?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const send = [...view.querySelectorAll("button")].find((button) => button.textContent === "Send");
    expect(send).toBeInstanceOf(HTMLButtonElement);
    await act(async () => {
      (send as HTMLButtonElement).click();
    });
    expect(assigned).toEqual([]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("/api/report-problem");
    const sent = JSON.parse(calls[0]?.body ?? "{}") as { topic?: string; message?: string; page?: string };
    expect(sent.topic).toBe("problem");
    expect(sent.message).toBe("The verse page looked stuck.");
    expect(sent).not.toHaveProperty("email");
    expect(JSON.stringify(sent)).not.toContain(address);
    expect(view.textContent).toContain(REPORT_SAVED);
    expect(view.innerHTML).not.toContain(address);
    expect(view.innerHTML).not.toContain("mailto:");
    assign.mockRestore();
    vi.unstubAllGlobals();

    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";

    access.email = null;
    const child = mount(createElement(ProfileEditor, { lines: [], audioFiles: [], mode: "settings" }));
    const childReport = child.querySelector("[data-testid=report-problem]");
    expect(childReport).toBeInstanceOf(HTMLButtonElement);
    expect(childReport?.textContent).toBe("Report a problem");
    expect(child.querySelector("[data-testid=delete-account]")).toBeNull();
    expect(child.textContent).toContain("Your progress is saved on this device.");
    expect(child.innerHTML).not.toContain(address);
    expect(child.innerHTML).not.toContain("mailto:");
    expect(child.querySelector('a[href^="mailto:"]')).toBeNull();

    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";

    const setup = mount(createElement(ProfileEditor, { lines: [], audioFiles: [], mode: "setup" }));
    expect(setup.querySelector("[data-testid=report-problem]")).toBeNull();
    expect(setup.innerHTML).not.toContain("mailto:");
  });
});
