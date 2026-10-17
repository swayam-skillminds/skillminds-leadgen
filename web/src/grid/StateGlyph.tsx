import type { CellState } from "./states";

// One glyph per state, told apart by shape alone (A.5): filled, ringed, outlined,
// half-filled, crossed, hatched, and a key for "not run (key missing)". Drawn in
// currentColor on a 12-unit box so they sit on the text baseline.
const PATHS: Record<CellState, React.ReactNode> = {
  done: <rect x="1.5" y="1.5" width="9" height="9" fill="currentColor" stroke="currentColor" />,
  running: (
    <>
      <rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="currentColor" />
      <rect x="4" y="4" width="4" height="4" fill="currentColor" />
    </>
  ),
  queued: <rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="currentColor" />,
  partial: (
    <>
      <rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="currentColor" />
      <rect x="1.5" y="6" width="9" height="4.5" fill="currentColor" />
    </>
  ),
  failed: (
    <>
      <rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="currentColor" />
      <path d="M3.5 3.5l5 5M8.5 3.5l-5 5" stroke="currentColor" strokeWidth="1.25" />
    </>
  ),
  skipped: (
    <>
      <rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="currentColor" />
      <path d="M1.5 5.5l4-4M1.5 9.5l8-8M5.5 10.5l5-5" stroke="currentColor" strokeWidth="0.9" />
    </>
  ),
  not_run: (
    <>
      <circle cx="4" cy="6" r="2.5" fill="none" stroke="currentColor" />
      <path d="M6.5 6h4.5M9 6v2.5M10.5 6v1.75" stroke="currentColor" strokeWidth="1.1" />
    </>
  ),
};

export function StateGlyph({ state, size = 12 }: { state: CellState; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      aria-hidden="true"
      focusable="false"
      className="shrink-0 overflow-visible"
      data-state={state}
    >
      {PATHS[state]}
    </svg>
  );
}

/** The corner mark of a cell where some source failed: a filled triangle, top right. */
export function FailedCorner() {
  return (
    <svg
      width="7"
      height="7"
      viewBox="0 0 7 7"
      aria-hidden="true"
      focusable="false"
      className="absolute top-0 right-0"
      data-corner="failed"
    >
      <path d="M0 0h7v7z" fill="currentColor" />
    </svg>
  );
}
