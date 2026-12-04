// Home's status board (A.7, UI-5 §1): Running now (a mini map, % done, time left p50 to p90),
// Finished since you last looked (counts and the workbook), Needs attention (unread inbox
// items that ask for something) and Coming up (the next schedules, in their own timezone).
// Every number comes from the API; "last looked" is this browser's own moment, kept in
// localStorage and moved on only when the visitor says they've seen them.
import { useFirstLoadStagger } from "../motion/stagger";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { accentStyle, type Accent } from "../grid/accents";
import { STATE_RANK, type CellState } from "../grid/states";
import { useLiveGrid } from "../grid/useLiveGrid";
import { ATTENTION_KINDS, ItemLink, KIND_WORDS } from "../inbox/Inbox";
import { formatDateTime, formatDuration } from "../lib/format";
import { schedulesQuery } from "../records/queries";
import { queueQuery } from "../run/queries";
import { describeCron } from "../schedules/cron";
import { Firing } from "../schedules/Schedules";
import { buttonClass } from "../ui/buttons";
import { Pill, plural, Problem, Skeleton } from "../ui/kit";

type RunSummary = Schemas["RunSummary"];

export const LAST_LOOKED = "fieldbook.lastLooked";
const WEEK = 7 * 24 * 3600 * 1000;
const ACCENTS: Accent[] = ["tangerine", "mint", "sky", "sunflower"];
const TILES = 48;

function readLastLooked(): string {
  try {
    const stored = localStorage.getItem(LAST_LOOKED);
    if (stored && !Number.isNaN(Date.parse(stored))) return stored;
  } catch {
    /* storage blocked: fall back to a week */
  }
  return new Date(Date.now() - WEEK).toISOString();
}

function BoardCard({ title, count, children, testId }: { title: string; count?: number; children: ReactNode; testId: string }) {
  return (
    <section className="grid content-start gap-3 bg-surface p-5 sm:p-6" aria-labelledby={`${testId}-title`} data-testid={testId}>
      <h3 id={`${testId}-title`} className="flex items-center gap-2 font-display text-xl font-bold">
        {title}
        {count ? <span className="rounded-pill bg-paper-2 px-2 font-mono text-sm tabular">{count}</span> : null}
      </h3>
      {children}
    </section>
  );
}

const TILE_CLASS: Record<CellState, string> = {
  done: "bg-accent",
  partial: "bg-accent opacity-60",
  running: "fb-pulse border border-accent bg-paper",
  queued: "border border-rule bg-paper",
  failed: "bg-tangerine-deep",
  not_run: "border border-dashed border-rule-strong bg-paper",
  skipped: "border border-dashed border-rule-strong bg-paper",
};

/** One running search: its units from the live stream, drawn as a strip of tiles. */
function RunningCard({ run }: { run: RunSummary }) {
  const live = useLiveGrid(run.id, `attempt-${run.attempts}`);
  const units = useMemo(() => [...live.grid.units.values()].sort((a, b) => STATE_RANK[b.state] - STATE_RANK[a.state]), [live.grid.units]);
  const total = live.progress?.units_total ?? run.units_total ?? units.length;
  const done = live.progress?.units_done ?? run.units_done ?? 0;
  const pct = total ? Math.round((done / total) * 100) : null;
  const p50 = live.progress?.eta_p50_seconds ?? null;
  const p90 = live.progress?.eta_p90_seconds ?? null;
  const count = Math.min(TILES, units.length);
  const tiles = Array.from({ length: count }, (_, i) => units[Math.floor((i * units.length) / count)].state);
  const name = run.config_name || run.project || `Search ${run.id}`;
  return (
    <li
      className="relative grid gap-2 rounded-lg border-2 border-rule p-4"
      style={accentStyle(ACCENTS[run.id % ACCENTS.length])}
      data-testid="running-run"
      data-run={run.id}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link
          to="/runs/$runId"
          params={{ runId: String(run.id) }}
          className="font-semibold outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-navy"
        >
          {name}
        </Link>
        {pct != null ? <span className="font-display text-2xl font-extrabold tabular">{pct}%</span> : null}
      </div>
      {tiles.length ? (
        <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-0.5" aria-hidden="true">
          {tiles.map((state, i) => (
            <span key={i} className={`h-2.5 rounded-[2px] ${TILE_CLASS[state]}`} />
          ))}
        </div>
      ) : null}
      <p className="text-sm text-ink-2">
        {total ? `${done} of ${plural(total, "part", "parts")} explored` : "Starting"}
        {p50 != null ? `, about ${formatDuration(p50)} left${p90 != null && formatDuration(p90) !== formatDuration(p50) ? ` (up to ${formatDuration(p90)})` : ""}` : ""}
        {live.activity ? `. ${live.activity.text}` : ""}
      </p>
    </li>
  );
}

function RunningNow() {
  const queue = useQuery(queueQuery);
  const active = queue.data?.active ?? [];
  const waiting = queue.data?.queued ?? [];
  return (
    <BoardCard title="Running now" count={active.length || undefined} testId="board-running">
      {queue.isPending ? <Skeleton className="h-20" label="Loading what is running" /> : null}
      {queue.isError ? <Problem title="Couldn’t load the queue." error={queue.error} onRetry={() => void queue.refetch()} /> : null}
      {queue.data ? (
        active.length ? (
          <ul className="grid gap-3">
            {active.map((run) => (
              <RunningCard key={`${run.id}-${run.attempts}`} run={run} />
            ))}
          </ul>
        ) : (
          <p className="text-ink-2">Nothing is running.</p>
        )
      ) : null}
      {waiting.length ? <p className="text-sm text-ink-2">{plural(waiting.length, "search is", "searches are")} waiting in line.</p> : null}
    </BoardCard>
  );
}

function runName(run: RunSummary) {
  return run.config_name || run.project || `Search ${run.id}`;
}

function FinishedSince() {
  const [since, setSince] = useState(readLastLooked);
  const runs = useQuery({
    queryKey: ["runs", "finished-since", since],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/runs", {
          params: { query: { finished_after: since, kind: "run", limit: 50 } },
        }),
      ),
    refetchInterval: 30_000,
  });
  const items = runs.data?.items ?? [];
  const totals = items.reduce(
    (acc, run) => ({
      new: acc.new + (run.new ?? 0),
      updated: acc.updated + (run.updated ?? 0),
    }),
    { new: 0, updated: 0 },
  );
  const failed = items.filter((r) => r.status === "failed").length;
  return (
    <BoardCard title="Finished since you last looked" count={items.length || undefined} testId="board-finished">
      {runs.isPending ? <Skeleton className="h-20" label="Loading finished searches" /> : null}
      {runs.isError ? <Problem title="Couldn’t load finished searches." error={runs.error} onRetry={() => void runs.refetch()} /> : null}
      {runs.data ? (
        items.length ? (
          <>
            <p>
              <span className="font-semibold">{plural(totals.new, "new find", "new finds")}</span>, {totals.updated} updated
              {failed ? `, ${failed} failed` : ""}, since <time dateTime={since}>{formatDateTime(since)}</time>.
            </p>
            <ul className="grid gap-2">
              {items.slice(0, 5).map((run) => (
                <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-2 last:border-b-0">
                  <span className="min-w-0">
                    <Link
                      to="/runs/$runId"
                      params={{ runId: String(run.id) }}
                      className="font-semibold underline decoration-rule-strong decoration-2 underline-offset-4 hover:decoration-ink"
                    >
                      {runName(run)}
                    </Link>{" "}
                    <span className="text-sm text-ink-2">
                      {run.status === "completed" ? `${run.new ?? 0} new, ${run.updated ?? 0} updated` : run.status === "failed" ? "failed" : "stopped early"}
                    </span>
                  </span>
                  {run.status !== "failed" ? (
                    <a href={`/api/v1/runs/${run.id}/export.xlsx`} download className={buttonClass("secondary")} aria-label={`Download the workbook of ${runName(run)}`}>
                      Workbook
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
            {items.length > 5 ? <p className="text-sm text-ink-2">and {items.length - 5} more below in Recent searches.</p> : null}
            <div>
              <Button
                className={buttonClass("quiet")}
                onPress={() => {
                  const now = new Date().toISOString();
                  try {
                    localStorage.setItem(LAST_LOOKED, now);
                  } catch {
                    /* storage blocked: only this view moves on */
                  }
                  setSince(now);
                }}
              >
                Seen them
              </Button>
            </div>
          </>
        ) : (
          <p className="text-ink-2">
            Nothing finished since <time dateTime={since}>{formatDateTime(since)}</time>.
          </p>
        )
      ) : null}
    </BoardCard>
  );
}

function NeedsAttention() {
  const inbox = useQuery({
    queryKey: ["inbox", { unread: true, limit: 50 }],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/inbox", {
          params: { query: { unread: true, limit: 50 } },
        }),
      ),
    refetchInterval: 30_000,
  });
  const items = (inbox.data?.items ?? []).filter((item) => ATTENTION_KINDS.has(item.kind));
  return (
    <BoardCard title="Needs attention" count={items.length || undefined} testId="board-attention">
      {inbox.isPending ? <Skeleton className="h-20" label="Loading what needs attention" /> : null}
      {inbox.isError ? <Problem title="Couldn’t load the inbox." error={inbox.error} onRetry={() => void inbox.refetch()} /> : null}
      {inbox.data ? (
        items.length ? (
          <ul className="grid gap-3">
            {items.slice(0, 5).map((item) => (
              <li key={item.id} className="grid justify-items-start gap-1">
                <Pill tone={KIND_WORDS[item.kind]?.tone ?? "warn"}>{KIND_WORDS[item.kind]?.label ?? item.kind}</Pill>
                <ItemLink item={item} className="font-semibold underline decoration-rule-strong decoration-2 underline-offset-4 hover:decoration-ink">
                  {item.title}
                </ItemLink>
              </li>
            ))}
            {items.length > 5 ? (
              <li>
                <Link to="/inbox" className="text-sm font-semibold underline decoration-2 underline-offset-4">
                  {items.length - 5} more in the inbox
                </Link>
              </li>
            ) : null}
          </ul>
        ) : (
          <p className="text-ink-2">Nothing waiting on you.</p>
        )
      ) : null}
    </BoardCard>
  );
}

function ComingUp() {
  const schedules = useQuery(schedulesQuery);
  const next = (schedules.data?.items ?? [])
    .filter((s) => s.enabled && s.next_run_at)
    .sort((a, b) => Date.parse(a.next_run_at as string) - Date.parse(b.next_run_at as string))
    .slice(0, 4);
  return (
    <BoardCard title="Coming up" testId="board-coming">
      {schedules.isPending ? <Skeleton className="h-20" label="Loading the schedules" /> : null}
      {schedules.isError ? <Problem title="Couldn’t load the schedules." error={schedules.error} onRetry={() => void schedules.refetch()} /> : null}
      {schedules.data ? (
        next.length ? (
          <ul className="grid gap-2">
            {next.map((s) => (
              <li key={s.id} className="grid gap-0.5 border-b border-rule pb-2 last:border-b-0">
                <span className="font-semibold">{s.name || s.config_name}</span>
                <span className="text-sm text-ink-2">
                  <Firing when={s.next_run_at as string} timezone={s.timezone} />. {describeCron(s.cron)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-2">No schedules. A project’s Schedules tab can repeat a saved search every week or month.</p>
        )
      ) : null}
    </BoardCard>
  );
}

export function StatusBoard() {
  // The four entries rise in turn the first time Home opens in a tab (never on a refetch).
  const stagger = useFirstLoadStagger("home:board", true);
  return (
    // One ledger page, ruled into quarters (hairlines from the rule colour showing through a
    // 2 px gap), rather than four identical cards.
    <div className={`grid gap-[2px] overflow-hidden rounded-xl border-2 border-rule bg-rule shadow-sm md:grid-cols-2 ${stagger}`} data-testid="status-board">
      <RunningNow />
      <FinishedSince />
      <NeedsAttention />
      <ComingUp />
    </div>
  );
}
