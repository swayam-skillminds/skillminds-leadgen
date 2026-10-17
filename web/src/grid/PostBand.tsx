import { ProgressBar } from "react-aria-components";
import { StateGlyph } from "./StateGlyph";
import type { CellState } from "./states";
import type { PostProgress } from "./types";

const STATUS: Record<PostProgress["status"], { glyph: CellState; label: string }> = {
  running: { glyph: "running", label: "in progress" },
  done: { glyph: "done", label: "done" },
  skipped: { glyph: "skipped", label: "skipped" },
  failed: { glyph: "failed", label: "failed" },
};

/** The post-discovery band under a block (A.5), fed by `post_progress`: the finishing
 * touches after the map is explored (enrichment, audits, people). */
export function PostBand({
  label,
  progress,
  formatNumber,
}: {
  label: string;
  progress?: PostProgress;
  formatNumber: (value: number) => string;
}) {
  if (!progress) {
    return (
      <div className="mt-3 flex items-center gap-2 border-t-2 border-dashed border-rule pt-3 text-[0.8125rem] text-ink-2" data-post-band="waiting">
        <StateGlyph state="queued" />
        <span>
          <span className="font-semibold text-ink">{label}</span>: starts once the map is explored
        </span>
      </div>
    );
  }
  const status = STATUS[progress.status];
  const known = progress.total !== null && progress.total > 0;
  // A skipped band says why (its step is the reason); counts would mean nothing there.
  const count =
    progress.status === "skipped"
      ? ""
      : known
        ? `${formatNumber(progress.done)} of ${formatNumber(progress.total!)}`
        : `${formatNumber(progress.done)} done, total not known yet`;
  const step = progress.step ? `${progress.step}${count ? ": " : ""}` : "";
  return (
    <ProgressBar
      aria-label={`${label}: ${status.label}`}
      value={known ? progress.done : undefined}
      minValue={0}
      maxValue={known ? progress.total! : 100}
      isIndeterminate={!known}
      valueLabel={`${step}${count}`}
      className="mt-3 grid max-w-2xl grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 border-t-2 border-dashed border-rule pt-3 text-[0.8125rem]"
      data-post-band={progress.status}
    >
      {({ percentage }) => (
        <>
          <span className="flex items-center gap-2">
            <StateGlyph state={status.glyph} />
            <span className="font-semibold">{label}</span>
            <span className="text-ink-2">{status.label}</span>
          </span>
          <span className="font-mono text-ink-2 tabular">
            {step}
            {count}
          </span>
          <span className="col-span-2 block h-2 w-full overflow-hidden rounded-pill bg-paper-2">
            {/* scaleX, not width: the bar animates on the compositor. */}
            <span
              className={[
                "block h-full origin-left rounded-pill transition-transform duration-[var(--fb-dur-slow)] ease-[var(--fb-ease-move)]",
                known ? "bg-accent" : "hatch bg-transparent",
              ].join(" ")}
              style={{ transform: `scaleX(${known ? (percentage ?? 0) / 100 : 1})` }}
            />
          </span>
        </>
      )}
    </ProgressBar>
  );
}
