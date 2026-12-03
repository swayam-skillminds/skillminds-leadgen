// Where Run lands (UI-2): the run's state in plain words, its live map (GET /runs/{id}/units,
// then the event stream) and, once it ends, the workbook. The full run page (controls,
// failures, what changed) is UI-3's.
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { api, unwrap, type Schemas } from "../api/client";
import { leadTypesQuery } from "../api/queries";
import { Pip, type PipState } from "../brand/Pip";
import { TerritoryGrid } from "../grid/TerritoryGrid";
import type { GridBlockData } from "../grid/types";
import { useLiveGrid } from "../grid/useLiveGrid";
import { formatDuration, MIDPOINT, sourceLabel } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { Container, PageTitle } from "../ui/Page";

type Run = Schemas["Run"];
const ENDED = new Set<Run["status"]>(["completed", "failed", "cancelled"]);

const STATUS: Record<Run["status"], { text: string; pip: PipState }> = {
  queued: { text: "Waiting for its turn. The worker picks it up shortly.", pip: "thinking" },
  running: { text: "Searching now.", pip: "exploring" },
  pausing: { text: "Pausing after the parts in progress finish.", pip: "thinking" },
  paused: { text: "Paused. It carries on from here when resumed.", pip: "idle" },
  stopping: { text: "Stopping.", pip: "thinking" },
  completed: { text: "Done. Your workbook is ready.", pip: "celebrating" },
  failed: { text: "This search stopped with a problem.", pip: "oops" },
  cancelled: { text: "Cancelled. What it found so far is kept.", pip: "idle" },
};

export function RunLanding({ runId }: { runId: number }) {
  const run = useQuery({
    queryKey: ["runs", runId],
    queryFn: () => unwrap(api.GET("/api/v1/runs/{run_id}", { params: { path: { run_id: runId } } })),
    refetchInterval: (query) => (query.state.data && ENDED.has(query.state.data.status) ? false : 2000),
  });
  const leadTypes = useQuery(leadTypesQuery);
  const live = useLiveGrid(Number.isFinite(runId) ? runId : null);

  const blocks: GridBlockData[] = useMemo(() => {
    if (!leadTypes.data) return [];
    const units = [...live.grid.units.values()];
    return leadTypes.data
      .filter((lt) => units.some((u) => u.lead_type === lt.key))
      .map((lt) => ({ leadType: lt.key, title: lt.title, descriptor: lt.grid, units: units.filter((u) => u.lead_type === lt.key) }));
  }, [live.grid, leadTypes.data]);

  if (run.isPending) {
    return (
      <Container className="py-12">
        <p className="text-ink-2">Finding this search…</p>
      </Container>
    );
  }
  if (run.isError) {
    return (
      <Container className="py-12">
        <PageTitle lead={run.error.message}>Couldn’t open this search</PageTitle>
        <Link to="/" className={buttonClass("primary")}>
          Back to Home
        </Link>
      </Container>
    );
  }
  const data = run.data;
  const status = STATUS[data.status];
  const place = ((data.config as { geography?: { places?: string[] } }).geography?.places ?? [])[0] ?? null;
  const facts = [
    data.units_total ? `${data.units_done ?? 0} of ${data.units_total} parts done` : null,
    `${data.new} new`,
    data.updated ? `${data.updated} updated` : null,
    data.estimate_p50_seconds && !ENDED.has(data.status) ? `about ${formatDuration(data.estimate_p50_seconds)} in all` : null,
    data.active_seconds ? `${formatDuration(data.active_seconds)} so far` : null,
  ].filter(Boolean);

  return (
    <Container className="py-12">
      <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
        <Pip state={status.pip} size={120} />
        <div className="min-w-0">
          <PageTitle lead={status.text}>{data.config_name ?? data.project ?? `Search ${data.id}`}</PageTitle>
          <p className="-mt-4 text-ink-2" data-testid="run-facts" aria-live="polite">
            <span className="sr-only">Status: {data.status}. </span>
            {facts.join(MIDPOINT)}
          </p>
          {data.status === "failed" && data.error ? <p className="mt-2 font-semibold text-tangerine-deep">{data.error}</p> : null}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {data.status === "completed" ? (
              <a href={`/api/v1/runs/${data.id}/export.xlsx`} className={buttonClass("primary")} download data-testid="run-workbook">
                Download the workbook
              </a>
            ) : null}
            <Link to="/new" className={buttonClass(data.status === "completed" ? "secondary" : "quiet")}>
              Start another search
            </Link>
          </div>
        </div>
      </div>
      <section aria-labelledby="run-map-title" className="mt-12">
        <h2 id="run-map-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
          The map
        </h2>
        {live.status === "error" ? <p className="mt-2 text-sm text-ink-2">{live.error} Refresh to reconnect.</p> : null}
        <div className="mt-5">
          {blocks.length ? (
            <TerritoryGrid blocks={blocks} post={live.grid.post} place={place} sourceLabel={sourceLabel} activity={!ENDED.has(data.status)} label="This search's map" />
          ) : (
            <p className="text-ink-2">{live.status === "loading" ? "Drawing the map…" : "This search has no parts to show yet."}</p>
          )}
        </div>
      </section>
    </Container>
  );
}
