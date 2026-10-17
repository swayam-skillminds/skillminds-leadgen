// The territory grid's cell states (UI-BUILD-PROMPT A.5). A state is always shown as a
// glyph shape plus a label, never by colour alone.
export type CellState = "running" | "queued" | "partial" | "done" | "failed" | "not_run" | "skipped";

export const CELL_STATES: CellState[] = [
  "done",
  "running",
  "queued",
  "partial",
  "failed",
  "skipped",
  "not_run",
];

export interface StateMeta {
  label: string;
  /** What the state means, for the legend and screen readers. */
  detail: string;
}

export const STATE_META: Record<CellState, StateMeta> = {
  done: { label: "done", detail: "finished" },
  running: { label: "running", detail: "in progress" },
  queued: { label: "queued", detail: "waiting" },
  partial: { label: "partial", detail: "re-runs on resume" },
  failed: { label: "failed", detail: "ended with an error" },
  skipped: { label: "skipped", detail: "didn't fit the time budget" },
  not_run: { label: "not run", detail: "key missing" },
};

/**
 * The least-finished state wins in a mixed cell (A.5: running > queued > partial >
 * done). States that ended without results only show when nothing else is in the
 * cell: failed before not run before skipped. A failure among finished units is the
 * cell's corner mark instead.
 */
export const STATE_RANK: Record<CellState, number> = {
  running: 0,
  queued: 1,
  partial: 2,
  done: 3,
  failed: 4,
  not_run: 5,
  skipped: 6,
};
