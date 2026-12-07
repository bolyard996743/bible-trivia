"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { AgeGate } from "@/components/AgeGate";
import { AppMenu } from "@/components/AppMenu";
import { BirthDatePrompt } from "@/components/BirthDatePrompt";
import { ChristmasGarland } from "@/components/ChristmasDecor";
import { MainNav } from "@/components/MainNav";
import { SiteLogo } from "@/components/SiteLogo";
import { ThemeSync } from "@/components/ThemeSync";
import { Turn13Prompt } from "@/components/Turn13Prompt";
import { UsernamePrompt } from "@/components/UsernamePrompt";
import { useAgeGate } from "@/lib/account/use-access";
import { useProfile } from "@/lib/use-profile";
import { skipsAgeGate } from "@/lib/shell-routes";
import { seasonFor } from "@/lib/season";
import { useSeasonNow } from "@/lib/use-season";
import { SiteFooter } from "@/components/SiteFooter";
import { usePathname } from "next/navigation";

export function Shell({ children }: { children: ReactNode }) {
  const { state } = useProfile();
  const gate = useAgeGate();
  const pathname = usePathname();
  const now = useSeasonNow();
  const season = seasonFor(now);
  const openWithoutBirthday = skipsAgeGate(pathname || "/");
  const showNav = gate.ready && Boolean(gate.value);

  return (
    <div className="shell-frame mx-auto flex min-h-screen w-full max-w-3xl min-w-0 flex-col px-4 pt-4 sm:px-6">
      <ThemeSync />
      <header className="site-header relative z-40 mb-4 flex flex-nowrap items-center justify-between gap-3" data-season={season}>
        <ChristmasGarland now={now} />
        <Link href={state?.placementComplete ? "/home" : "/"} className="relative z-10 inline-flex min-w-0 items-center">
          <SiteLogo />
        </Link>
        {showNav ? <AppMenu /> : null}
      </header>
      {showNav ? <MainNav /> : null}
      <main className="min-w-0 flex-1">
        {!gate.ready ? (
          <p className="text-lg text-ink-soft">Opening…</p>
        ) : gate.value || openWithoutBirthday ? (
          children
        ) : (
          <AgeGate />
        )}
      </main>
      <SiteFooter />
      {gate.value && !gate.value.under13 ? <BirthDatePrompt /> : null}
      {gate.value && !gate.value.under13 ? <UsernamePrompt /> : null}
      {gate.value ? <Turn13Prompt /> : null}
    </div>
  );
}
