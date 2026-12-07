import type { ReactNode } from "react";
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

const PINE = ["#1b4424", "#2a5a32", "#3d6e40", "#234e2c", "#4d7c46"] as const;
const BERRY = "#d0322c";
const BERRY_DEEP = "#a61e1c";
const BERRY_LIT = "#e25848";

type Needle = { x1: number; y1: number; x2: number; y2: number; stroke: string; width: number };
type Berry = { cx: number; cy: number; r: number; fill: string };

function round(n: number) {
  return Math.round(n * 10) / 10;
}

function sprig(x: number, y: number, deg: number, length: number, count = 7, width = 2.2): Needle[] {
  const angle = (deg * Math.PI) / 180;
  const tipX = x + Math.cos(angle) * length;
  const tipY = y + Math.sin(angle) * length;
  const needles: Needle[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : 0.12 + (i / (count - 1)) * 0.78;
    const bx = x + (tipX - x) * t;
    const by = y + (tipY - y) * t;
    const side = i % 2 === 0 ? 1 : -1;
    const fan = side * (0.5 + (i % 3) * 0.18);
    const reach = length * (0.72 - t * 0.28);
    const na = angle + fan;
    needles.push({
      x1: round(bx),
      y1: round(by),
      x2: round(bx + Math.cos(na) * reach),
      y2: round(by + Math.sin(na) * reach),
      stroke: PINE[(i + Math.round(t * 3)) % PINE.length] ?? PINE[0],
      width,
    });
  }
  needles.push({
    x1: round(x),
    y1: round(y),
    x2: round(tipX),
    y2: round(tipY),
    stroke: "#16361c",
    width: round(width * 0.7),
  });
  return needles;
}

function berries(x: number, y: number, r = 3.4): Berry[] {
  return [
    { cx: round(x - r * 0.7), cy: round(y + r * 0.32), r: round(r * 0.78), fill: BERRY_DEEP },
    { cx: round(x + r * 0.72), cy: round(y + r * 0.22), r: round(r * 0.74), fill: BERRY },
    { cx: round(x), cy: round(y - r * 0.48), r: round(r * 0.82), fill: BERRY_LIT },
    { cx: round(x - 0.2), cy: round(y - r * 0.7), r: round(r * 0.2), fill: "#f8d2cc" },
  ];
}

function drawNeedles(needles: Needle[], key: string): ReactNode[] {
  return needles.map((needle, index) => (
    <line
      key={`${key}-${index}`}
      x1={needle.x1}
      y1={needle.y1}
      x2={needle.x2}
      y2={needle.y2}
      stroke={needle.stroke}
      strokeWidth={needle.width}
      strokeLinecap="round"
    />
  ));
}

function drawBerries(marks: Berry[], key: string): ReactNode[] {
  return marks.map((mark, index) => <circle key={`${key}-${index}`} cx={mark.cx} cy={mark.cy} r={mark.r} fill={mark.fill} />);
}

/** Sprigs tucked behind the beam so the garland reads as wrapped around it. */
const CROSS_BACK = [...sprig(58, 36, -30, 14, 5, 2.1), ...sprig(28, 52, 170, 12, 5, 2.1)];

/** A spiral of pine from the crossbar down the post. */
const CROSS_FRONT = [
  ...sprig(20, 33, 196, 16, 7, 2.3),
  ...sprig(62, 24, -68, 18, 8, 2.3),
  ...sprig(74, 32, -6, 11, 5, 2.1),
  ...sprig(56, 50, 132, 22, 8, 2.4),
  ...sprig(32, 72, 48, 22, 8, 2.4),
  ...sprig(56, 90, 128, 16, 6, 2.2),
  ...sprig(40, 104, 112, 11, 5, 2),
];

const CROSS_BERRIES = [
  ...berries(16, 39, 3.4),
  ...berries(66, 29, 3.5),
  ...berries(46, 62, 3.4),
  ...berries(42, 84, 3.3),
  ...berries(50, 100, 3.1),
];

/**
 * One scallop. A phone header (about 284–340px inside the page padding)
 * shows about four of these.
 */
const SWAG_WIDTH = 72;
const SWAG_HEIGHT = 36;
const SWAG_LEFT: readonly [number, number][] = [
  [0, 10],
  [16, 11],
  [26, 24],
  [36, 25],
];
const SWAG_RIGHT: readonly [number, number][] = [
  [36, 25],
  [46, 26],
  [56, 11],
  [72, 10],
];

function cubic(t: number, p0: readonly number[], p1: readonly number[], p2: readonly number[], p3: readonly number[]) {
  const u = 1 - t;
  const at = (i: number) => u * u * u * p0[i]! + 3 * u * u * t * p1[i]! + 3 * u * t * t * p2[i]! + t * t * t * p3[i]!;
  return [at(0), at(1)] as const;
}

function cubicSlope(t: number, p0: readonly number[], p1: readonly number[], p2: readonly number[], p3: readonly number[]) {
  const u = 1 - t;
  const at = (i: number) => 3 * u * u * (p1[i]! - p0[i]!) + 6 * u * t * (p2[i]! - p1[i]!) + 3 * t * t * (p3[i]! - p2[i]!);
  return [at(0), at(1)] as const;
}

function swagPoint(u: number) {
  const first = u < 0.5;
  const t = first ? u * 2 : (u - 0.5) * 2;
  const [p0, p1, p2, p3] = first ? SWAG_LEFT : SWAG_RIGHT;
  const [x, y] = cubic(t, p0!, p1!, p2!, p3!);
  const [dx, dy] = cubicSlope(t, p0!, p1!, p2!, p3!);
  return { x, y, ang: Math.atan2(dy, dx) };
}

const SWAG_NEEDLES: Needle[] = [];
for (let step = 0; step <= 26; step++) {
  const { x, y, ang } = swagPoint(step / 26);
  for (let layer = 0; layer < 3; layer++) {
    for (const side of [-1, 1]) {
      const fan = side * (0.62 + layer * 0.32);
      const reach = 6.6 - layer * 1.15 + ((step + layer) % 3) * 0.35;
      const na = ang + fan;
      const y2 = y + Math.sin(na) * reach;
      if (y2 < 0.6 || y2 > SWAG_HEIGHT - 0.6) continue;
      SWAG_NEEDLES.push({
        x1: round(x),
        y1: round(y),
        x2: round(x + Math.cos(na) * reach),
        y2: round(y2),
        stroke: PINE[(step + layer + (side > 0 ? 2 : 0)) % PINE.length] ?? PINE[0],
        width: 1.35,
      });
    }
  }
}

const SWAG_BERRIES = [0.12, 0.37, 0.62, 0.87].flatMap((u) => {
  const { x, y, ang } = swagPoint(u);
  return berries(x + Math.cos(ang - Math.PI / 2) * 1.1, y + Math.sin(ang - Math.PI / 2) * 1.1, 2.35);
});

/** A small wooden cross beside the logo. Its height tracks the logo. */
export function ChristmasCross({ now }: { now: Date }) {
  if (seasonFor(now) !== "christmas") return null;
  return (
    <svg
      className="christmas-cross pointer-events-none"
      data-testid="christmas-cross"
      viewBox="0 0 86 118"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="christmas-wood-upright" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#efd09a" />
          <stop offset="0.22" stopColor="#d0a15e" />
          <stop offset="0.55" stopColor="#a56c38" />
          <stop offset="0.8" stopColor="#7c4e28" />
          <stop offset="1" stopColor="#5a3618" />
        </linearGradient>
        <linearGradient id="christmas-wood-bar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0d4a4" />
          <stop offset="0.4" stopColor="#c48a48" />
          <stop offset="1" stopColor="#6b401e" />
        </linearGradient>
      </defs>
      {drawNeedles(CROSS_BACK, "back")}
      <rect x="33" y="3" width="20" height="112" rx="2.2" fill="url(#christmas-wood-upright)" stroke="#4a3016" strokeWidth="1.15" />
      <rect x="4" y="26" width="78" height="16" rx="2.2" fill="url(#christmas-wood-bar)" stroke="#4a3016" strokeWidth="1.15" />
      <g fill="none" stroke="#5c3818" strokeWidth="0.85" opacity="0.4" strokeLinecap="round">
        <path d="M38 8 C39 40, 37 70, 39 108" />
        <path d="M43 6 C42 46, 44 78, 42 110" />
        <path d="M48 8 C49 44, 47 80, 49 106" />
        <path d="M10 31 C30 30, 56 32, 76 31" />
        <path d="M8 35 C32 36, 58 34, 78 35" />
        <path d="M12 39 C34 38, 60 40, 74 39" />
      </g>
      <rect x="34.2" y="5" width="2.4" height="106" rx="1" fill="#f6e4bc" opacity="0.35" />
      <rect x="6" y="27.2" width="74" height="2.2" rx="1" fill="#f8e6c4" opacity="0.4" />
      <path
        d="M22 34 C36 28, 54 26, 68 32 C58 46, 40 54, 36 68 C40 80, 54 86, 46 100"
        fill="none"
        stroke="#16361c"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {drawNeedles(CROSS_FRONT, "front")}
      {drawBerries(CROSS_BERRIES, "berry")}
    </svg>
  );
}

/** A pine-needle rope in gentle scallops under the header. */
export function ChristmasGarland({ now }: { now: Date }) {
  if (seasonFor(now) !== "christmas") return null;
  return (
    <svg
      className="christmas-garland pointer-events-none absolute inset-x-0 bottom-0 z-0 w-full"
      data-testid="christmas-garland"
      height={SWAG_HEIGHT}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id="christmas-pine-swag" width={SWAG_WIDTH} height={SWAG_HEIGHT} patternUnits="userSpaceOnUse">
          <path d="M 0 10 C 16 11, 26 24, 36 25 C 46 26, 56 11, 72 10" fill="none" stroke="#16361c" strokeWidth="2.4" strokeLinecap="round" />
          {drawNeedles(SWAG_NEEDLES, "swag")}
          {drawBerries(SWAG_BERRIES, "swag-berry")}
        </pattern>
      </defs>
      <rect width="100%" height={SWAG_HEIGHT} fill="url(#christmas-pine-swag)" />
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
