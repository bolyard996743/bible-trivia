import { afterEach, describe, expect, it, vi } from "vitest";
import { PRODUCTION_ORIGIN, authCallbackUrl, passwordResetRedirectUrl, siteOrigin } from "@/lib/site-url";

describe("site origin", () => {
  const previous = process.env.VERCEL_URL;
  const previousEnv = process.env.VERCEL_ENV;
  const previousPublicEnv = process.env.NEXT_PUBLIC_VERCEL_ENV;

  afterEach(() => {
    if (previous === undefined) delete process.env.VERCEL_URL;
    else process.env.VERCEL_URL = previous;
    if (previousEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previousEnv;
    if (previousPublicEnv === undefined) delete process.env.NEXT_PUBLIC_VERCEL_ENV;
    else process.env.NEXT_PUBLIC_VERCEL_ENV = previousPublicEnv;
    vi.unstubAllGlobals();
  });

  it("uses the browser origin for auth redirects", () => {
    delete process.env.VERCEL_ENV;
    delete process.env.NEXT_PUBLIC_VERCEL_ENV;
    vi.stubGlobal("window", { location: { origin: "http://127.0.0.1:3000" } });
    process.env.VERCEL_URL = "noble-bereans.vercel.app";
    expect(authCallbackUrl()).toBe("http://127.0.0.1:3000/auth/callback");
    expect(passwordResetRedirectUrl()).toBe("http://127.0.0.1:3000/auth/update-password");
    expect(authCallbackUrl().includes("?")).toBe(false);
  });

  it("uses the canonical production host in production, never localhost or a deployment URL", () => {
    process.env.VERCEL_ENV = "production";
    process.env.VERCEL_URL = "noble-bereans-abc123.vercel.app";
    vi.stubGlobal("window", { location: { origin: "http://localhost:3000" } });
    expect(siteOrigin()).toBe(PRODUCTION_ORIGIN);
    expect(authCallbackUrl()).toBe("https://noble-bereans.vercel.app/auth/callback");
    expect(passwordResetRedirectUrl()).toBe("https://noble-bereans.vercel.app/auth/update-password");
  });

  it("ignores an unconfigured browser origin", () => {
    delete process.env.VERCEL_ENV;
    delete process.env.VERCEL_URL;
    vi.stubGlobal("window", { location: { origin: "null" } });
    expect(siteOrigin()).toBe(PRODUCTION_ORIGIN);
  });

  it("uses VERCEL_URL when there is no browser", () => {
    process.env.VERCEL_URL = "https://noble-bereans-git-example.vercel.app";
    expect(siteOrigin()).toBe("https://noble-bereans-git-example.vercel.app");
    expect(authCallbackUrl()).toBe("https://noble-bereans-git-example.vercel.app/auth/callback");
    expect(passwordResetRedirectUrl()).toBe("https://noble-bereans-git-example.vercel.app/auth/update-password");
  });

  it("falls back to the renamed production host", () => {
    delete process.env.VERCEL_URL;
    expect(siteOrigin()).toBe(PRODUCTION_ORIGIN);
    expect(PRODUCTION_ORIGIN).toBe("https://noble-bereans.vercel.app");
  });
});
