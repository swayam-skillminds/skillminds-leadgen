import { CELL_STATES, STATE_META } from "./states";
import { FailedCorner, StateGlyph } from "./StateGlyph";

/** What each glyph means: under every grid, and on the specimen. */
export function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-ink-2" aria-label="Cell states">
      {CELL_STATES.map((state) => (
        <li key={state} className="flex items-center gap-1.5">
          <span className="text-ink">
            <StateGlyph state={state} />
          </span>
          <span>
            <span className="text-ink">{STATE_META[state].label}</span>
            {state === "partial" || state === "skipped" || state === "not_run" ? `: ${STATE_META[state].detail}` : ""}
          </span>
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="relative inline-block size-3 border border-rule text-ink">
          <FailedCorner />
        </span>
        <span>a source failed in this cell</span>
      </li>
    </ul>
  );
}
