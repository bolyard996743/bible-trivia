// @vitest-environment happy-dom
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { BeforeSendEvent } from "@vercel/analytics/next";

const seen = vi.hoisted(() => ({
  props: [] as Array<{ beforeSend?: (event: BeforeSendEvent) => BeforeSendEvent | null }>,
}));

vi.mock("../src/app/globals.css", () => ({}));

vi.mock("next/script", () => ({
  default: () => null,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

vi.mock("@vercel/analytics/next", () => ({
  Analytics: (props: { beforeSend?: (event: BeforeSendEvent) => BeforeSendEvent | null }) => {
    seen.props.push(props);
    return createElement("div", { "data-testid": "vercel-analytics" });
  },
}));

import RootLayout from "@/app/layout";

describe("root layout", () => {
  it("renders cookieless Vercel Analytics once and strips query strings", () => {
    seen.props.length = 0;
    const html = renderToStaticMarkup(createElement(RootLayout, null, "page-body"));
    expect(html.match(/data-testid="vercel-analytics"/g)).toHaveLength(1);
    const body = html.slice(html.indexOf("<body>"), html.indexOf("</body>"));
    expect(body).toContain('data-testid="vercel-analytics"');

    expect(seen.props).toHaveLength(1);
    const props = seen.props[0];
    expect(Object.keys(props ?? {})).toEqual(["beforeSend"]);

    const event: BeforeSendEvent = {
      type: "pageview",
      url: "https://noble-bereans.vercel.app/home?asOf=2026-12-01&ref=share",
    };
    expect(props?.beforeSend?.(event)).toEqual({
      type: "pageview",
      url: "https://noble-bereans.vercel.app/home",
    });
    expect(event.url).toBe("https://noble-bereans.vercel.app/home?asOf=2026-12-01&ref=share");
  });
});
