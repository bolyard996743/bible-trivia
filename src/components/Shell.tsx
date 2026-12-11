"use client";

import { Suspense, useEffect, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AgeGate } from "@/components/AgeGate";
import { AppMenu } from "@/components/AppMenu";
import { BirthDatePrompt } from "@/components/BirthDatePrompt";
import { ChristmasCross, ChristmasGarland } from "@/components/ChristmasDecor";
import { MainNav } from "@/components/MainNav";
import { SiteLogo } from "@/components/SiteLogo";
import { ThemeSync } from "@/components/ThemeSync";
import { Turn13Prompt } from "@/components/Turn13Prompt";
import { UsernamePrompt } from "@/components/UsernamePrompt";
import {
  clearConfirmationArrival,
  hasConfirmationArrival,
  noteConfirmationDestination,
  subscribeConfirmationArrival,
} from "@/lib/account/confirmed-arrival";
import { loadAgeGate, loadDeviceBirthDate } from "@/lib/account/age-gate";
import { useAgeGate } from "@/lib/account/use-access";
import { useProfile } from "@/lib/use-profile";
import { clearReturnPathIfArrived, rememberReturnPath, routeSkipsOnboardingRedirect } from "@/lib/onboarding-return";
import { skipsAgeGate } from "@/lib/shell-routes";
import { seasonFor } from "@/lib/season";
import { useSeasonNow } from "@/lib/use-season";
import { SiteFooter } from "@/components/SiteFooter";

/**
 * router.replace updates the App Router search params without popstate.
 * Note the landing before paint so a fresh browser does not keep the birthday gate.
 */
function ConfirmationRouteSync() {
  const pathname = usePathname();
  const params = useSearchParams();
  const confirmed = params.get("confirmed");
  const mode = params.get("mode");

  useLayoutEffect(() => {
    if (pathname !== "/account" || confirmed !== "1") return;
    const query = new URLSearchParams();
    if (mode) query.set("mode", mode);
    query.set("confirmed", "1");
    noteConfirmationDestination(`/account?${query.toString()}`);
  }, [pathname, confirmed, mode]);

  return null;
}

/** A fresh visitor on a shared link finishes onboarding at `/`, then goes back. */
function OnboardingRedirect() {
  const pathname = usePathname() || "/";
  const params = useSearchParams();
  const router = useRouter();
  const gate = useAgeGate();
  const { state, ready: profileReady } = useProfile();
  const search = params.toString();

  useEffect(() => {
    if (!gate.ready) return;
    const livePath = window.location.pathname || pathname;
    const liveSearch = window.location.search || "";
    const hookSearch = search ? `?${search}` : "";
    // Client navigations update the hook and the address bar separately.
    // Wait until they match so a confirmed=1 query is not missed.
    if (livePath !== pathname || liveSearch !== hookSearch) return;
    const placed = Boolean(profileReady && state?.placementComplete);
    const target = hookSearch ? `${pathname}${hookSearch}` : pathname;
    if (!placed && !routeSkipsOnboardingRedirect(pathname, search)) rememberReturnPath(target);
    if (placed) clearReturnPathIfArrived(pathname, search);
    if (gate.value || loadAgeGate() || loadDeviceBirthDate() || hasConfirmationArrival()) return;
    if (routeSkipsOnboardingRedirect(pathname, search)) return;
    router.replace("/");
  }, [gate.ready, gate.value, pathname, profileReady, router, search, state?.placementComplete]);

  return null;
}

export function Shell({ children }: { children: ReactNode }) {
  const { state } = useProfile();
  const gate = useAgeGate();
  const pathname = usePathname();
  const now = useSeasonNow();
  const season = seasonFor(now);
  const confirmedAccount = useSyncExternalStore(subscribeConfirmationArrival, hasConfirmationArrival, () => false);
  useEffect(() => {
    if (pathname !== "/account") clearConfirmationArrival();
  }, [pathname]);
  const route = pathname || "/";
  const openWithoutBirthday = skipsAgeGate(route) || (route === "/account" && confirmedAccount);
  const holdForWelcome = !openWithoutBirthday && route !== "/";
  const showNav = gate.ready && Boolean(gate.value);

  return (
    <div className="shell-frame mx-auto flex min-h-screen w-full max-w-3xl min-w-0 flex-col px-4 pt-4 sm:px-6">
      <Suspense fallback={null}>
        <ConfirmationRouteSync />
        <OnboardingRedirect />
      </Suspense>
      <ThemeSync />
      <header className="site-header relative z-40 mb-4 flex flex-nowrap items-center justify-between gap-3" data-season={season}>
        <ChristmasGarland now={now} />
        <div className="relative z-10 flex min-w-0 items-center gap-1.5 sm:gap-2">
          <Link href={state?.placementComplete ? "/home" : "/"} className="inline-flex min-w-0 items-center">
            <SiteLogo />
          </Link>
          <ChristmasCross now={now} />
        </div>
        {showNav ? <AppMenu /> : null}
      </header>
      {showNav ? <MainNav /> : null}
      <main className="min-w-0 flex-1">
        {openWithoutBirthday || (gate.ready && gate.value) ? (
          gate.value && !gate.value.under13 ? (
            <UsernamePrompt>
              <BirthDatePrompt>{children}</BirthDatePrompt>
            </UsernamePrompt>
          ) : (
            children
          )
        ) : !gate.ready || holdForWelcome ? null : (
          <AgeGate />
        )}
      </main>
      <SiteFooter />
      {gate.value ? <Turn13Prompt /> : null}
    </div>
  );
}
