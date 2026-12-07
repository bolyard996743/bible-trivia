"use client";

import { useEffect, useState } from "react";
import { dateFromSeasonParam } from "@/lib/season";

/** Seasonal clock for the header and the stage map. `?asOf=YYYY-MM-DD` injects a Chicago day. */
export function useSeasonNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const parsed = dateFromSeasonParam(new URLSearchParams(window.location.search).get("asOf"));
    if (!parsed) return;
    setNow(parsed);
  }, []);
  return now;
}
