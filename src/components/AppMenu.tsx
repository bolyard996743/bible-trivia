"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MenuCrossIcon } from "@/components/MenuCrossIcon";
import { canOfferAccount } from "@/lib/account/policy";
import { useAgeGate } from "@/lib/account/use-access";
import { useProfile } from "@/lib/use-profile";

const MENU_ID = "app-menu";

const LINKS = [
  { href: "/leaderboards", label: "Leaderboards" },
  { href: "/settings", label: "Settings" },
] as const;

function focusable(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]")];
}

export function AppMenu() {
  const pathname = usePathname();
  const { state, ready, save } = useProfile();
  const gate = useAgeGate();
  const showAccount = gate.value ? !gate.value.under13 : canOfferAccount(state?.ageGroup);
  const links = showAccount ? [...LINKS, { href: "/account", label: "Account" }] : [...LINKS];
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (open) {
      const first = panelRef.current ? focusable(panelRef.current)[0] : undefined;
      first?.focus();
      return;
    }
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    buttonRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        restoreFocus.current = true;
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const root = panelRef.current;
      if (!root) return;
      const items = focusable(root);
      if (items.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !(active instanceof Node) || !root.contains(active);
      if (event.shiftKey && (active === first || outside)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (active === last || outside)) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function closeFromOutside() {
    restoreFocus.current = true;
    setOpen(false);
  }

  function toggle() {
    if (open) restoreFocus.current = true;
    setOpen((value) => !value);
  }

  function toggleSound() {
    if (!state) return;
    save({ ...state, soundOn: !state.soundOn });
  }

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="menu-button relative z-40 inline-flex shrink-0 items-center justify-center rounded-2xl text-ink"
        data-testid="nav-menu"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls={MENU_ID}
        onClick={toggle}
      >
        <MenuCrossIcon />
      </button>
      {open ? (
        <>
          <div className="app-menu-backdrop" data-testid="app-menu-backdrop" onClick={closeFromOutside} />
          <div
            ref={panelRef}
            id={MENU_ID}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            tabIndex={-1}
            data-testid="app-menu"
            className="app-menu-panel"
          >
            {ready && state ? (
              <button
                type="button"
                role="switch"
                aria-checked={state.soundOn}
                aria-label={state.soundOn ? "Sound on" : "Sound off"}
                data-testid="sound-toggle"
                onClick={toggleSound}
                className="tap inline-flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-line bg-parchment px-3 text-base text-ink"
              >
                Sound {state.soundOn ? "on" : "off"}
              </button>
            ) : null}
            {links.map((link) => {
              const current = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={current ? "page" : undefined}
                  data-testid={`menu-link-${link.href.slice(1)}`}
                  className={`tap inline-flex min-h-[44px] w-full items-center justify-center rounded-2xl border px-3 text-center text-base ${
                    current ? "border-grove bg-grove font-semibold text-white" : "border-line bg-parchment text-ink"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
