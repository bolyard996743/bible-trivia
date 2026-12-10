// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const route = vi.hoisted(() => ({ pathname: "/home" }));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: () => undefined, push: () => undefined }),
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

import { HomeClient } from "@/components/HomeClient";
import { PlacementClient } from "@/components/PlacementClient";
import { PlayClient } from "@/components/PlayClient";
import { ProfileEditor } from "@/components/ProfileEditor";
import { ResultsClient } from "@/components/ResultsClient";
import { Shell } from "@/components/Shell";

const routes = ["/home", "/play", "/profile", "/placement", "/results"] as const;

describe("first paint for a fresh visitor", () => {
  it("does not flash Opening… or home content on the gated routes", () => {
    for (const file of [
      "src/components/HomeClient.tsx",
      "src/components/PlayClient.tsx",
      "src/components/ProfileEditor.tsx",
      "src/components/PlacementClient.tsx",
      "src/components/ResultsClient.tsx",
      "src/app/home/page.tsx",
      "src/app/play/page.tsx",
      "src/app/placement/page.tsx",
      "src/app/profile/page.tsx",
      "src/app/results/page.tsx",
    ]) {
      expect(readFileSync(path.join(process.cwd(), file), "utf8")).not.toContain("Opening…");
    }

    const home = renderToStaticMarkup(
      createElement(HomeClient, { questions: [], lines: [], nowIso: "2026-06-01T12:00:00.000Z" }),
    );
    const play = renderToStaticMarkup(
      createElement(PlayClient, { questions: [], lines: [], audioFiles: [], badgeId: null }),
    );
    const profile = renderToStaticMarkup(createElement(ProfileEditor, { lines: [], audioFiles: [], mode: "setup" }));
    const placement = renderToStaticMarkup(
      createElement(PlacementClient, { questions: [], lines: [], audioFiles: [] }),
    );
    const results = renderToStaticMarkup(createElement(ResultsClient, { questions: [], lines: [] }));
    for (const html of [home, play, profile, placement, results]) {
      expect(html).not.toContain("Opening…");
      expect(html).not.toContain("Your Knowledge Path");
    }

    for (const pathname of routes) {
      route.pathname = pathname;
      const html = renderToStaticMarkup(
        createElement(Shell, null, createElement("p", null, "Fresh route body")),
      );
      expect(html).not.toContain("Opening…");
      expect(html).not.toContain("Fresh route body");
      expect(html).not.toContain("Your Knowledge Path");
      expect(html).not.toContain("When is your birthday?");
    }
  });
});
