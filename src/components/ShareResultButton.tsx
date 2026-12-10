"use client";

import { useState } from "react";
import { readShareAdapters, shareResultText } from "@/lib/share/result-share";

export function ShareResultButton({ text, testId = "share-result" }: { text: string; testId?: string }) {
  const [phase, setPhase] = useState<"idle" | "copied">("idle");
  const [manual, setManual] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const copied = phase === "copied";

  async function share() {
    if (busy) return;
    setBusy(true);
    setPhase("idle");
    setManual(null);
    try {
      const result = await shareResultText(text, readShareAdapters());
      if (result === "cancelled" || result === "shared") return;
      if (result === "copied") {
        setPhase("copied");
        return;
      }
      setManual(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid w-full min-w-0 justify-items-center gap-3">
      <button
        type="button"
        data-testid={testId}
        data-state={copied ? "copied" : "idle"}
        aria-live="polite"
        disabled={busy}
        onClick={() => void share()}
        className="min-h-12 w-full rounded-2xl border border-grove bg-card px-4 text-lg font-semibold text-grove-deep disabled:opacity-70"
      >
        {copied ? "Copied!" : "Share"}
      </button>
      {manual ? (
        <p data-testid="share-manual" className="w-full min-w-0 text-base break-words text-ink">
          You can copy this. {manual}
        </p>
      ) : null}
    </div>
  );
}
