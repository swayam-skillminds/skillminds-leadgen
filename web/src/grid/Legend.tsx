import { accentStyle, type Accent } from "./accents";
import { CELL_STATES, STATE_META, type CellState } from "./states";
import { FailedCorner, StateGlyph } from "./StateGlyph";

const SWATCH: Record<CellState, string> = {
  queued: "border border-rule bg-surface",
  running: "border-2 border-accent bg-accent-soft",
  done: "bg-accent",
  partial: "border-2 border-accent bg-[linear-gradient(to_top,var(--fb-accent)_50%,var(--fb-accent-soft)_50%)]",
  failed: "border-2 border-rule-strong bg-paper-2",
  skipped: "hatch border border-rule bg-surface",
  not_run: "border-2 border-dashed border-sunflower-deep bg-sunflower-soft",
};

/** What each tile means: under every map, and in the style guide. */
export function Legend({ accent = "tangerine" }: { accent?: Accent }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[0.8125rem] text-ink-2" aria-label="What the tiles mean" style={accentStyle(accent)}>
      {CELL_STATES.map((state) => (
        <li key={state} className="flex items-center gap-2" title={STATE_META[state].term}>
          <span className={`flex size-6 items-center justify-center rounded-tile text-ink ${SWATCH[state]}`}>
            <StateGlyph state={state} />
          </span>
          <span>
            <span className="font-semibold text-ink">{STATE_META[state].label}</span>
            {state === "partial" || state === "skipped" || state === "not_run" ? `: ${STATE_META[state].detail}` : ""}
          </span>
        </li>
      ))}
      <li className="flex items-center gap-2">
        <span className="relative inline-block size-6 rounded-tile border border-rule bg-surface text-ink">
          <FailedCorner />
        </span>
        <span>a source failed in this tile</span>
      </li>
    </ul>
  );
}
