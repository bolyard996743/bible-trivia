/**
 * A cross drawn as seven horizontal strokes, evenly spaced.
 * Top to bottom: two short, one long crossbar, four short,
 * so the beam sits high.
 */
export function MenuCrossIcon() {
  return (
    <svg
      viewBox="0 0 24 28"
      width="24"
      height="28"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      className="menu-cross"
    >
      <line x1="7" y1="2" x2="17" y2="2" />
      <line x1="7" y1="6" x2="17" y2="6" />
      <line x1="2" y1="10" x2="22" y2="10" />
      <line x1="7" y1="14" x2="17" y2="14" />
      <line x1="7" y1="18" x2="17" y2="18" />
      <line x1="7" y1="22" x2="17" y2="22" />
      <line x1="7" y1="26" x2="17" y2="26" />
    </svg>
  );
}
