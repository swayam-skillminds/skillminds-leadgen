// The run page (UI-BUILD-PROMPT Phase UI-3): watch, steer and receive a search.
//
// While it runs: the numbers on top, the line it waits in, the full-width map with its source
// chips (live over SSE, replayed from the event history when reopened), then the Failures /
// Parts / Estimate vs actual tabs. Once it ends it becomes its report: downloads (the workbook
// first), what didn't finish, the Overview mirror, and the map below as the record.
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { leadTypesQuery } from "../api/queries";
import type { Schemas } from "../api/client";
import { Pip } from "../brand/Pip";
import { StateGlyph } from "../grid/StateGlyph";
import { TerritoryGrid } from "../grid/TerritoryGrid";
import type { GridBlockData, PostProgress } from "../grid/types";
import { useLiveGrid } from "../grid/useLiveGrid";
import { ENDED_STATUSES, formatDateTime, formatDuration, MIDPOINT, numberFormatter, sourceLabel } from "../lib/format";
import { shouldCelebrate } from "../motion/Celebration";
import { sourcesQuery } from "../new/live";
import { buttonClass } from "../ui/buttons";
import { Container } from "../ui/Page";
import { RunControls } from "./Controls";
import { RunNumbers } from "./Numbers";
import { runQuery } from "./queries";
import { QueueLane } from "./QueueLane";
import { Downloads, OverviewMirror, Unfinished } from "./Report";
import { RunTabs, type RunTab } from "./Tabs";
import { RUN_STATUS } from "./words";

type Run = Schemas["Run"];

interface RunConfig {
  geography?: { country?: string; places?: string[]; areas?: { name: string }[] };
  verticals?: string[];
  lead_types?: { local_business?: { categories?: { name: string }[] } };
}

function Header({ run, ended }: { run: Run; ended: boolean }) {
  const meta = RUN_STATUS[run.status];
  const name = run.config_name || run.project || `Search ${run.id}`;
  const facts = [
    run.kind === "preview" ? "Preview" : null,
    run.started_at ? `Started ${formatDateTime(run.started_at)}` : `Queued ${formatDateTime(run.created_at)}`,
    ended && run.active_seconds ? `took ${formatDuration(run.active_seconds)}` : null,
    run.attempts > 1 ? `${run.attempts} attempts` : null,
    run.project ? `project ${run.project}` : null,
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
      <Pip state={meta.pip} size={112} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="mb-2 inline-flex items-center gap-2 rounded-pill bg-paper-2 px-3 py-1 text-sm font-semibold" title={`Status: ${run.status}`}>
          <StateGlyph state={meta.glyph} />
          {meta.label}
        </p>
        <h1 className="font-display text-[clamp(2rem,3vw+1rem,3.25rem)] leading-[1.04] font-extrabold tracking-[-0.015em] [overflow-wrap:anywhere]">{name}</h1>
        <p className="mt-2 max-w-[60ch] text-lg text-ink-2" data-testid="run-facts" aria-live="polite">
          <span className="sr-only">Status: {meta.label}. </span>
          {meta.lead}
        </p>
        {run.status === "failed" && run.error ? (
          <p className="mt-2 max-w-[70ch] font-semibold text-tangerine-deep [overflow-wrap:anywhere]" role="alert">
            {run.error}
          </p>
        ) : null}
        <p className="mt-1 text-sm text-ink-2">{facts.join(MIDPOINT)}</p>
      </div>
      <div className="lg:max-w-[24rem]">
        <RunControls run={run} />
      </div>
    </div>
  );
}

export function RunPage({ runId, tab, onTabChange }: { runId: number; tab: RunTab; onTabChange: (tab: RunTab) => void }) {
  const run = useQuery(runQuery(runId));
  const leadTypes = useQuery(leadTypesQuery);
  const data = run.data;
  const status = data?.status;
  const ended = status ? ENDED_STATUSES.has(status) : false;
  const config = (data?.config ?? {}) as RunConfig;
  const sources = useQuery({ ...sourcesQuery(config.geography?.country, config.verticals ?? []), enabled: Boolean(data) });

  // Follow the stream while the run can still change; a resumed run reconnects (new key).
  const streamKey = !data || ended || status === "paused" ? null : `attempt-${data.attempts}`;
  const live = useLiveGrid(Number.isFinite(runId) ? runId : null, streamKey);

  // Celebrate once, only when this page watched it finish (never on a reload).
  const watched = useRef(false);
  const [celebrate, setCelebrate] = useState(false);
  useEffect(() => {
    if (!status) return;
    if (!ENDED_STATUSES.has(status)) watched.current = true;
    else if (status === "completed" && watched.current && shouldCelebrate(runId)) setCelebrate(true);
  }, [status, runId]);

  const country = config.geography?.country;
  const format = useMemo(() => numberFormatter(country), [country]);
  const titles = useMemo(() => new Map((leadTypes.data ?? []).map((lt) => [lt.key, lt.title])), [leadTypes.data]);
  const leadTypeTitle = (key: string) => titles.get(key) ?? key.replaceAll("_", " ");

  const blocks: GridBlockData[] = useMemo(() => {
    if (!leadTypes.data) return [];
    const units = [...live.grid.units.values()];
    return leadTypes.data
      .filter((lt) => units.some((u) => u.lead_type === lt.key))
      .map((lt) => ({ leadType: lt.key, title: lt.title, descriptor: lt.grid, units: units.filter((u) => u.lead_type === lt.key) }));
  }, [live.grid, leadTypes.data]);
  const areas = config.geography?.areas;
  const categories = config.lead_types?.local_business?.categories;
  const order = useMemo(() => ({ area: areas?.map((a) => a.name), category: categories?.map((c) => c.name) }), [areas, categories]);
  const keyOf = (source: string) => (sources.data?.find((s) => s.name === source)?.key as { secret_name?: string } | null | undefined)?.secret_name;
  const post = useMemo(() => [...live.grid.post.values()] as PostProgress[], [live.grid.post]);

  if (run.isPending) {
    return (
      <Container className="py-12">
        <div className="flex items-center gap-6" aria-busy="true">
          <Pip state="thinking" size={112} />
          <div className="grid flex-1 gap-3">
            <div className="h-6 w-32 rounded-pill bg-paper-2" />
            <div className="h-12 w-2/3 rounded-md bg-paper-2" />
            <p className="text-ink-2">Finding this search…</p>
          </div>
        </div>
      </Container>
    );
  }
  if (run.isError || !data) {
    return (
      <Container className="py-12">
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center" role="alert">
          <Pip state="oops" size={120} />
          <div>
            <h1 className="font-display text-[clamp(2rem,3vw+1rem,3.25rem)] font-extrabold tracking-[-0.015em]">Couldn’t open this search</h1>
            <p className="mt-2 text-lg text-ink-2">{run.error?.message ?? "It isn’t there."}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/" className={buttonClass("primary")}>
                Back to Home
              </Link>
              <Link to="/new" className={buttonClass("secondary")}>
                Start a new search
              </Link>
            </div>
          </div>
        </div>
      </Container>
    );
  }

  const map = (
    <section aria-labelledby="run-map-title" className="grid gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="run-map-title" className="font-display text-[clamp(1.5rem,1.5vw+1rem,2rem)] font-extrabold tracking-[-0.01em]">
          {ended ? "The map, as explored" : "The map"}
        </h2>
        {live.status === "error" ? (
          <p className="text-sm text-tangerine-deep" role="status">
            {live.error} Reload the page to reconnect.
          </p>
        ) : live.status === "live" ? (
          <p className="text-sm text-ink-2">Live: tiles fill as each part finishes.</p>
        ) : null}
      </div>
      {blocks.length ? (
        <TerritoryGrid
          blocks={blocks}
          post={live.grid.post}
          place={config.geography?.places?.[0] ?? null}
          order={order}
          sourceLabel={sourceLabel}
          formatNumber={format}
          keyHref={(source) => {
            const secret = keyOf(source);
            return secret ? `/settings/keys?secret=${encodeURIComponent(secret)}` : "/settings/keys";
          }}
          activity={!ended || celebrate}
          celebrate={celebrate}
          label="This search’s map"
        />
      ) : live.status === "loading" ? (
        <div className="grid gap-2" aria-busy="true">
          <div className="h-16 rounded-lg bg-paper-2" />
          <div className="h-48 rounded-lg bg-paper-2" />
          <p className="text-ink-2">Drawing the map…</p>
        </div>
      ) : (
        <p className="text-ink-2">{status === "queued" ? "The map appears once the worker plans this search." : "This search has no parts to show."}</p>
      )}
    </section>
  );

  return (
    <Container className="grid gap-10 py-10">
      <Header run={data} ended={ended} />
      {ended ? (
        <>
          <Downloads run={data} glow={celebrate} />
          <Unfinished run={data} post={post} leadTypeTitle={leadTypeTitle} />
          <OverviewMirror run={data} format={format} />
          {map}
        </>
      ) : (
        <>
          <RunNumbers run={data} progress={live.progress} activity={live.activity} format={format} />
          <QueueLane runId={data.id} />
          {status === "paused" ? <Downloads run={data} glow={false} /> : null}
          {map}
        </>
      )}
      <section aria-label="Details" className="grid gap-4">
        <RunTabs
          run={data}
          tab={tab}
          onTabChange={onTabChange}
          liveFailures={live.failures}
          unitsVersion={ended ? -1 : Math.floor(live.grid.seq / 25)}
          ended={ended}
          leadTypeTitle={leadTypeTitle}
        />
      </section>
    </Container>
  );
}
