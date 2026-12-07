/**
 * A cross drawn as seven horizontal strokes on a 24-unit square.
 * Top to bottom: two short, one long crossbar, four short.
 * The short strokes are the upright post; the long stroke is the beam.
 */
export function MenuCrossIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      className="menu-cross"
    >
      <line x1="11" y1="3" x2="13" y2="3" />
      <line x1="11" y1="6" x2="13" y2="6" />
      <line x1="2.5" y1="9" x2="21.5" y2="9" />
      <line x1="11" y1="12" x2="13" y2="12" />
      <line x1="11" y1="15" x2="13" y2="15" />
      <line x1="11" y1="18" x2="13" y2="18" />
      <line x1="11" y1="21" x2="13" y2="21" />
    </svg>
  );
}
