// The numbers on top of a live run (UI-3 §1): new finds, everything found, time against the
// limit, time left (p50 to p90), parts done, and what it is doing now. Each number is the
// API's: the newest `progress` event where there is one, else the run as GET /runs/{id} has it.
import type { ReactNode } from "react";
import type { ActivityEvent, ProgressEvent } from "../api/events";
import type { Schemas } from "../api/client";
import { formatDuration } from "../lib/format";
import { Odometer } from "../motion/Odometer";

type Run = Schemas["Run"];

function Tile({ label, children, sub, testId }: { label: string; children: ReactNode; sub?: ReactNode; testId?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border-2 border-rule bg-surface p-4 shadow-sm" data-testid={testId}>
      <dt className="text-[0.8125rem] font-semibold tracking-wide text-ink-2 uppercase">{label}</dt>
      <dd className="font-display text-[clamp(1.75rem,2vw+1rem,2.5rem)] leading-none font-extrabold tabular">{children}</dd>
      {sub ? <dd className="text-sm text-ink-2">{sub}</dd> : null}
    </div>
  );
}

/** A bar that fills to a share the API's numbers give (time used of the limit, parts done). */
function Bar({ share, label }: { share: number; label: string }) {
  const clamped = Math.max(0, Math.min(1, share));
  return (
    <div className="mt-1 h-2 overflow-hidden rounded-pill bg-paper-2" role="img" aria-label={label}>
      <div className="fb-bar h-full rounded-pill bg-navy" style={{ transform: `scaleX(${clamped})` }} />
    </div>
  );
}

export function budgetSecondsOf(run: Run): number | null {
  const request = run.request as { time_budget_minutes?: number | null };
  const config = run.config as { time_budget_minutes?: number | null };
  const minutes = request.time_budget_minutes ?? config.time_budget_minutes ?? null;
  return minutes ? minutes * 60 : null;
}

export function foundOf(run: Run): number {
  return run.per_source.reduce((sum, row) => sum + Number((row as { found?: number }).found ?? 0), 0);
}

export function RunNumbers({ run, progress, activity, format }: { run: Run; progress: ProgressEvent | null; activity: ActivityEvent | null; format: (n: number) => string }) {
  const newCount = Math.max(run.new, progress?.new ?? 0);
  const updated = Math.max(run.updated, progress?.merged ?? 0);
  const elapsed = Math.max(run.active_seconds, progress?.elapsed_seconds ?? 0);
  const budget = budgetSecondsOf(run);
  const done = progress?.units_done ?? run.units_done ?? 0;
  const total = progress?.units_total ?? run.units_total ?? 0;
  const skipped = progress?.units_skipped ?? 0;
  const status = run.status;

  let left: ReactNode;
  let leftSub: ReactNode = null;
  if (status === "queued") {
    left = "Not yet";
    leftSub = run.estimate_p50_seconds ? `About ${formatDuration(run.estimate_p50_seconds)} once it starts` : "Starts when the worker is free";
  } else if (status === "paused") {
    left = "Paused";
    leftSub = "The clock stops while it waits";
  } else if (progress && progress.eta_p50_seconds != null) {
    const p50 = formatDuration(progress.eta_p50_seconds);
    const p90 = progress.eta_p90_seconds != null ? formatDuration(progress.eta_p90_seconds) : null;
    left = p50;
    leftSub = p90 && p90 !== p50 ? `Could be up to ${p90}` : "Best guess, updated as parts finish";
  } else if (run.estimate_p50_seconds) {
    left = formatDuration(run.estimate_p50_seconds);
    leftSub = "The first estimate, for the whole search";
  } else {
    left = "Working it out";
  }

  return (
    <section aria-labelledby="run-numbers-title" className="grid gap-3">
      <h2 id="run-numbers-title" className="sr-only">
        How it’s going
      </h2>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label="New finds" testId="run-new" sub={updated ? `${format(updated)} already known, updated` : "Businesses new to this project"}>
          <Odometer value={newCount} format={format} />
        </Tile>
        <Tile label="Found" testId="run-found" sub="Listings seen, before duplicates merge">
          <Odometer value={foundOf(run)} format={format} />
        </Tile>
        <Tile
          label={budget ? "Time used" : "Time so far"}
          testId="run-time"
          sub={budget ? <Bar share={elapsed / budget} label={`${formatDuration(elapsed)} of a ${formatDuration(budget)} limit`} /> : "No time limit set"}
        >
          {formatDuration(elapsed) || "0 min"}
          {budget ? <span className="text-lg font-bold whitespace-nowrap text-ink-2"> of {formatDuration(budget)}</span> : null}
        </Tile>
        <Tile label="Time left" testId="run-eta" sub={leftSub}>
          {left}
        </Tile>
        <Tile
          label="Parts done"
          testId="run-parts"
          sub={total ? <Bar share={(done + skipped) / total} label={`${done} of ${total} parts done${skipped ? `, ${skipped} skipped` : ""}`} /> : "Planning the parts"}
        >
          {format(done)}
          <span className="text-lg font-bold whitespace-nowrap text-ink-2"> of {format(total)}</span>
        </Tile>
      </dl>
      <p className="flex min-h-7 items-center gap-2 text-ink-2" data-testid="run-activity">
        <span className="rounded-pill bg-paper-2 px-2.5 py-0.5 text-[0.8125rem] font-semibold text-ink">Now</span>
        <span className="min-w-0 truncate">
          {activity?.text ? activity.text : status === "queued" ? "Waiting for the worker" : status === "paused" ? "Resting until you resume" : done > 0 ? "Exploring the map, part by part" : "Getting started"}
        </span>
      </p>
    </section>
  );
}
