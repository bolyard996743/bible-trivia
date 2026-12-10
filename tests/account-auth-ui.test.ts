// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PASSWORD_RULE } from "@/lib/account/auth-errors";

const harness = vi.hoisted(() => ({
  under13: false,
  age: "adult" as "adult" | "child",
  email: null as string | null,
}));

const signIn = vi.hoisted(() => vi.fn(async (_input: { email: string; password: string }) => undefined));
const google = vi.hoisted(() => vi.fn(async () => undefined));
const updatePassword = vi.hoisted(() => vi.fn(async (_password: string) => undefined));
const completeAuth = vi.hoisted(() =>
  vi.fn(async (): Promise<{ ok: true; next: string } | { ok: false; message: string }> => ({
    ok: true,
    next: "/account",
  })),
);
const replace = vi.hoisted(() => vi.fn());

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/account",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/use-profile", () => ({
  useProfile: () => ({ state: null, ready: true, save: vi.fn() }),
}));

vi.mock("@/lib/account/use-access", () => ({
  useSignedIn: () => ({ email: harness.email, ready: true, configured: true }),
  useAgeGate: () => ({
    value: { version: 1 as const, bracket: harness.age, under13: harness.under13 },
    ready: true,
  }),
}));

vi.mock("@/lib/account/complete-auth", () => ({
  completeAuthRedirect: () => completeAuth(),
}));

vi.mock("@/lib/account/supabase", () => ({
  isSupabaseConfigured: () => true,
  getSupabaseBrowserClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "user-1", email: "old@example.com" } } }),
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  }),
  signInWithPassword: (input: { email: string; password: string }) => signIn(input),
  signInWithGoogle: () => google(),
  signUpWithPassword: vi.fn(),
  isUsernameAvailable: vi.fn(async () => true),
  createProfileForNewAccount: vi.fn(async () => undefined),
  resendSignupConfirmation: vi.fn(),
  sendPasswordReset: vi.fn(),
  signOut: vi.fn(),
  updatePassword: (password: string) => updatePassword(password),
}));

import { AccountScreen } from "@/components/AccountScreen";
import { AuthCallbackScreen } from "@/components/AuthCallbackScreen";
import { UpdatePasswordScreen } from "@/components/UpdatePasswordScreen";
import { EMAIL_CONFIRMED_SIGN_IN, EMAIL_CONFIRMED_WELCOME } from "@/lib/account/confirmed-arrival";
import { LINK_EXPIRED } from "@/lib/account/auth-errors";

let root: Root | null = null;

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
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function setInput(testId: string, value: string) {
  const input = document.querySelector<HTMLInputElement>(`[data-testid=${testId}]`);
  if (!input) throw new Error(`missing ${testId}`);
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setValue?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

beforeEach(() => {
  harness.under13 = false;
  harness.age = "adult";
  harness.email = null;
  signIn.mockClear();
  signIn.mockResolvedValue(undefined);
  google.mockClear();
  google.mockResolvedValue(undefined);
  updatePassword.mockClear();
  updatePassword.mockResolvedValue(undefined);
  completeAuth.mockClear();
  completeAuth.mockResolvedValue({ ok: true, next: "/account" });
  replace.mockClear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/account");
});

describe("Google on the account screen", () => {
  it("shows Continue with Google on sign-in and on create account", async () => {
    render(createElement(AccountScreen));
    const googleButton = document.querySelector("[data-testid=continue-with-google]");
    expect(googleButton?.textContent).toBe("Continue with Google");
    expect(document.querySelector("[data-testid=password-rule]")).toBeNull();

    await act(async () => {
      googleButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(google).toHaveBeenCalledOnce();

    const create = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Create account" && button.getAttribute("type") === "button",
    );
    await act(async () => {
      create?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(document.querySelector("[data-testid=continue-with-google]")?.textContent).toBe("Continue with Google");
    expect(document.querySelector("[data-testid=password-rule]")?.textContent).toBe(PASSWORD_RULE);
  });

  it("hides Continue with Google for a child under 13", () => {
    harness.under13 = true;
    harness.age = "child";
    render(createElement(AccountScreen));
    expect(document.querySelector("[data-testid=child-local-only]")).not.toBeNull();
    expect(document.querySelector("[data-testid=continue-with-google]")).toBeNull();
    expect(document.querySelector("[data-testid=account-email]")).toBeNull();
    expect(document.querySelector("[data-testid=password-rule]")).toBeNull();
  });
});

describe("password rule on create account and sign-in", () => {
  it("rejects a simple new password on create account and still signs in with an older one", async () => {
    render(createElement(AccountScreen));
    const create = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Create account" && button.getAttribute("type") === "button",
    );
    await act(async () => {
      create?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await act(async () => {
      setInput("account-username", "River_1");
      setInput("account-email", "new@example.com");
      setInput("account-password", "longpassword1");
    });
    await act(async () => {
      document.querySelector<HTMLButtonElement>("[data-testid=account-submit]")?.click();
    });
    await settle();
    expect(document.querySelector("[data-testid=account-message]")?.textContent).toBe(PASSWORD_RULE);
    expect(signIn).not.toHaveBeenCalled();

    const signInMode = [...document.querySelectorAll("button")].find((button) => button.textContent === "Sign in" && button.getAttribute("type") === "button");
    await act(async () => {
      signInMode?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await act(async () => {
      setInput("account-email", "old@example.com");
      setInput("account-password", "short");
    });
    await act(async () => {
      document.querySelector<HTMLButtonElement>("[data-testid=account-submit]")?.click();
    });
    await settle();
    expect(signIn).toHaveBeenCalledWith({ email: "old@example.com", password: "short" });
    expect(document.querySelector("[data-testid=account-message]")?.textContent).toBe("You're signed in.");

    signIn.mockClear();
    await act(async () => {
      setInput("account-password", "longpassword1");
    });
    await act(async () => {
      document.querySelector<HTMLButtonElement>("[data-testid=account-submit]")?.click();
    });
    await settle();
    expect(signIn).toHaveBeenCalledWith({ email: "old@example.com", password: "longpassword1" });
    expect(document.querySelector("[data-testid=password-rule]")).toBeNull();
  });
});

describe("password rule on a new password", () => {
  it("shows the rule and blocks a simple password without calling the update", async () => {
    render(createElement(UpdatePasswordScreen));
    await settle();
    expect(document.querySelector("[data-testid=password-rule]")?.textContent).toBe(PASSWORD_RULE);

    await act(async () => {
      setInput("new-password", "longpassword1");
      setInput("confirm-password", "longpassword1");
    });
    await act(async () => {
      document.querySelector<HTMLButtonElement>("[data-testid=update-password-submit]")?.click();
    });
    await settle();
    expect(document.querySelector("[data-testid=update-password-message]")?.textContent).toBe(PASSWORD_RULE);
    expect(updatePassword).not.toHaveBeenCalled();

    await act(async () => {
      setInput("new-password", "short");
      setInput("confirm-password", "short");
    });
    await act(async () => {
      document.querySelector<HTMLButtonElement>("[data-testid=update-password-submit]")?.click();
    });
    await settle();
    expect(updatePassword).not.toHaveBeenCalled();

    await act(async () => {
      setInput("new-password", "Longpass1!");
      setInput("confirm-password", "Longpass1!");
    });
    await act(async () => {
      document.querySelector<HTMLButtonElement>("[data-testid=update-password-submit]")?.click();
    });
    await settle();
    expect(updatePassword).toHaveBeenCalledWith("Longpass1!");
  });
});

describe("email confirmed banners", () => {
  it("shows the sign-in banner and drops confirmed=1 from the address bar", async () => {
    window.history.replaceState(null, "", "/account?mode=sign-in&confirmed=1");
    render(createElement(AccountScreen));
    await settle();
    expect(document.querySelector("[data-testid=email-confirmed-banner]")?.textContent).toBe(EMAIL_CONFIRMED_SIGN_IN);
    expect(document.body.textContent).not.toContain("We couldn't open that link");
    expect(window.location.search).not.toContain("confirmed=");
    expect(window.location.search).toContain("mode=sign-in");
  });

  it("shows the welcome banner when the player is already signed in", async () => {
    harness.email = "player@example.com";
    window.history.replaceState(null, "", "/account?confirmed=1");
    render(createElement(AccountScreen));
    await settle();
    expect(document.querySelector("[data-testid=email-confirmed-banner]")?.textContent).toBe(EMAIL_CONFIRMED_WELCOME);
    expect(document.body.textContent).toContain("Signed in as player@example.com");
    expect(window.location.search).not.toContain("confirmed=");
  });
});

describe("auth callback screen", () => {
  it("sends a cross-browser confirmation to sign-in instead of an error", async () => {
    completeAuth.mockResolvedValue({ ok: true, next: "/account?mode=sign-in&confirmed=1" });
    render(createElement(AuthCallbackScreen));
    await settle();
    expect(replace).toHaveBeenCalledWith("/account?mode=sign-in&confirmed=1");
    expect(document.querySelector("[data-testid=auth-callback-error]")).toBeNull();
    expect(document.body.textContent).not.toContain("We couldn't open that link");
  });

  it("keeps an expired link on a friendly screen with a way to sign in or request a new email", async () => {
    completeAuth.mockResolvedValue({ ok: false, message: LINK_EXPIRED });
    render(createElement(AuthCallbackScreen));
    await settle();
    expect(replace).not.toHaveBeenCalled();
    expect(document.querySelector("[data-testid=auth-callback-error]")?.textContent).toContain(LINK_EXPIRED);
    expect(document.querySelector("[data-testid=auth-callback-error]")?.textContent).toContain("Sign in");
    expect(document.querySelector("[data-testid=auth-callback-error]")?.textContent).toContain("Request a new confirmation email");
    expect(document.body.textContent).not.toContain("We couldn't open that link");
  });

  it("refuses a redirect that is not a real page", async () => {
    completeAuth.mockResolvedValue({ ok: true, next: "https://evil.example/phish" });
    render(createElement(AuthCallbackScreen));
    await settle();
    expect(replace).not.toHaveBeenCalled();
    expect(document.querySelector("[data-testid=auth-callback-error]")).not.toBeNull();
  });
});
