import { seasonFor, seasonGreeting } from "@/lib/season";

const FLAKES: { top: string; size: string; delay: string; left?: string; right?: string }[] = [
  { top: "6%", left: "2px", size: "4px", delay: "0s" },
  { top: "28%", left: "8px", size: "3px", delay: "1.4s" },
  { top: "52%", left: "3px", size: "5px", delay: "0.6s" },
  { top: "16%", right: "3px", size: "4px", delay: "0.3s" },
  { top: "44%", right: "8px", size: "3px", delay: "1.7s" },
  { top: "68%", right: "2px", size: "4px", delay: "1s" },
];

/** A few still or slowly drifting flakes in the side gutter. Clicks pass through. */
export function ChristmasSnow({ now, reducedMotion = false }: { now: Date; reducedMotion?: boolean }) {
  if (seasonFor(now) !== "christmas") return null;
  return (
    <div
      className="christmas-snow pointer-events-none absolute inset-y-0 -left-4 -right-4 z-0 overflow-hidden sm:-left-6 sm:-right-6"
      data-testid="christmas-snow"
      data-motion={reducedMotion ? "still" : "drift"}
      aria-hidden="true"
    >
      {FLAKES.map((flake, index) => (
        <span
          key={index}
          data-testid="christmas-flake"
          className={reducedMotion ? "christmas-flake christmas-flake-still" : "christmas-flake"}
          style={{
            top: flake.top,
            width: flake.size,
            height: flake.size,
            animationDelay: flake.delay,
            ...(flake.left ? { left: flake.left } : { right: flake.right }),
          }}
        />
      ))}
    </div>
  );
}

/** A thin still garland on the header rule. It does not cover the logo or the sound control. */
export function ChristmasGarland({ now }: { now: Date }) {
  if (seasonFor(now) !== "christmas") return null;
  return (
    <svg
      className="christmas-garland pointer-events-none absolute inset-x-0 bottom-0 z-0 h-2 w-full text-grove"
      data-testid="christmas-garland"
      viewBox="0 0 360 8"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 6 C30 1 50 1 80 6 S130 11 160 6 S210 1 240 6 S290 11 320 6 S350 2 360 6"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.25"
      />
      <circle cx="80" cy="5.5" r="1.15" fill="currentColor" fillOpacity="0.7" />
      <circle cx="180" cy="5.5" r="1.15" fill="currentColor" fillOpacity="0.7" />
      <circle cx="280" cy="5.5" r="1.15" fill="currentColor" fillOpacity="0.7" />
    </svg>
  );
}

export function ChristmasGreeting({ now, mascot }: { now: Date; mascot: string | null }) {
  const text = seasonGreeting(seasonFor(now), mascot);
  if (!text) return null;
  return (
    <span data-testid="christmas-greeting" className="block">
      {text}
    </span>
  );
}
