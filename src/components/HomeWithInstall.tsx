"use client";

import type { ReactNode } from "react";
import { AddToHomeBanner } from "@/components/AddToHomeScreen";

/** Home puts Add to Home Screen above every other card so a phone sees it without scrolling. */
export function HomeWithInstall({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-w-0 max-w-full gap-5">
      <AddToHomeBanner />
      {children}
    </div>
  );
}
