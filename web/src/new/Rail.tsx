// The live rail beside the stepper (UI-2): the map forming from POST /estimate `units[]`, how
// long (p50 to p90), what fits the time limit and what's left out and why, the parts that
// can't run (a missing key, linked to it), and the in-page preview, whose sample and corrected
// estimate replace the estimate when it's done. Every number is the API's.
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { api, unwrap, type Schemas } from "../api/client";
import { Pip } from "../brand/Pip";
import { fromEstimateUnit } from "../grid/model";
import { TerritoryGrid } from "../grid/TerritoryGrid";
import type { GridBlockData, GridSelection } from "../grid/types";
import { formatDuration, MIDPOINT, sourceLabel } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { useDraft } from "./DraftContext";
import { canonical, errorText, getPath, type ConfigError, type Step } from "./draft";
import type { Hints } from "./fields";
import { activeRunsQuery, leadTypesForCountryQuery, sourcesQuery, type Live } from "./live";

type Run = Schemas["Run"];
type EstimateUnit = Schemas["EstimateUnit"];

interface Budget {
  budget_seconds: number;
  units_fit: number;
  units_skipped: number;
  skipped_by_source?: Record<string, number>;
}

interface SampleRow {
  id: number;
  name: string;
  area?: string | null;
  place?: string | null;
  category?: string | null;
  phone?: string | null;
  website?: string | null;
}

interface PreviewData {
  sample?: SampleRow[];
  estimate?: { p50_seconds?: number; p90_seconds?: number; calibrated?: { p50_seconds: number; p90_seconds: number } | null };
}

const FINISHED = new Set(["completed", "failed", "cancelled"]);

function stepOf(error: ConfigError, hints: Hints): Step {
  const step = hints[String(error.loc[0] ?? "")]?.step;
  return (step === "advanced" || !step ? "basics" : step) as Step;
}

function Problems({ errors, hints }: { errors: ConfigError[]; hints: Hints }) {
  const navigate = useNavigate();
  return (
    <div className="grid gap-3 rounded-lg border-2 border-ink bg-sunflower-soft p-4" data-testid="rail-problems">
      <div className="flex items-center gap-3">
        <Pip state="oops" size={48} />
        <p className="font-semibold">{errors.length === 1 ? "One thing to fix before Pip can plan this:" : `${errors.length} things to fix before Pip can plan this:`}</p>
      </div>
      <ul className="grid gap-1.5 text-sm">
        {errors.slice(0, 6).map((error, i) => (
          <li key={i}>
            <button
              type="button"
              className="min-h-6 text-left underline decoration-2 underline-offset-4 [overflow-wrap:anywhere]"
              onClick={() => void navigate({ to: "/new/build", search: { step: stepOf(error, hints), mode: "form" } })}
            >
              {errorText(error)}
            </button>
          </li>
        ))}
      </ul>
      {errors.length > 6 ? <p className="text-sm">and {errors.length - 6} more.</p> : null}
    </div>
  );
}

function sampleLine(row: SampleRow) {
  return [row.category, row.area ?? row.place].filter(Boolean).join(MIDPOINT);
}

/** A preview is over once it ended and, if it completed, its sample is on the run: the worker
 * stores the sample just after the run reaches "completed" (given up after 30 s). */
function settled(run: Run) {
  if (!FINISHED.has(run.status)) return false;
  if (run.status !== "completed" || run.preview) return true;
  return Boolean(run.finished_at) && Date.now() - Date.parse(run.finished_at!) > 30_000;
}

/** The sample's length: the API's own default (about two minutes). */
const PREVIEW_SECONDS = 120;

function Preview({ firstGuess, valid }: { firstGuess: number | null; valid: boolean }) {
  const { draft } = useDraft();
  const active = useQuery(activeRunsQuery);
  const [runId, setRunId] = useState<number | null>(null);
  const [previewedDoc, setPreviewedDoc] = useState<string | null>(null);
  const start = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/preview", { body: { config: draft.document, seconds: PREVIEW_SECONDS } })),
    onSuccess: (run) => {
      setRunId(run.id);
      setPreviewedDoc(canonical(draft.document));
    },
  });
  const run = useQuery({
    queryKey: ["runs", runId, "preview"],
    queryFn: () => unwrap(api.GET("/api/v1/runs/{run_id}", { params: { path: { run_id: runId! } } })),
    enabled: runId !== null,
    refetchInterval: (query) => (query.state.data && settled(query.state.data as Run) ? false : 1500),
  });
  const data = run.data as Run | undefined;
  const preview = (data?.preview ?? null) as PreviewData | null;
  const finished = data ? settled(data) : false;
  const stale = previewedDoc !== null && previewedDoc !== canonical(draft.document);
  const someoneRunning = (active.data?.items.length ?? 0) > 0;
  const est = preview?.estimate;
  const corrected = est?.calibrated ?? (est?.p50_seconds != null ? { p50_seconds: est.p50_seconds, p90_seconds: est.p90_seconds ?? est.p50_seconds } : null);
  const canStart = !runId || finished;

  return (
    <section aria-labelledby="preview-title" className="grid gap-3 rounded-lg border-2 border-ink bg-surface p-4">
      <h3 id="preview-title" className="font-display text-lg font-bold">
        Try a preview
      </h3>
      {canStart ? (
        <>
          <p className="text-sm text-ink-2">Pip searches a small slice of every kind of find for about two minutes, shows what turned up, and corrects the time estimate.</p>
          {someoneRunning ? (
            <p className="rounded-md bg-sky-soft px-3 py-2 text-sm">A search is running right now. The preview pauses it for a couple of minutes, then it carries on by itself.</p>
          ) : null}
          <div>
            <button type="button" className={buttonClass("secondary")} disabled={start.isPending || !valid} onClick={() => start.mutate()}>
              {start.isPending ? "Sending…" : runId ? "Preview again" : "Preview this search"}
            </button>
            {!valid ? <p className="mt-1 text-sm text-ink-2">Fix the search first: the list above says what.</p> : null}
          </div>
          {start.isError ? (
            <p role="alert" className="text-sm font-semibold text-tangerine-deep">
              Couldn’t start the preview: {start.error.message}
            </p>
          ) : null}
        </>
      ) : null}
      {runId && !finished ? (
        <div role="status" className="flex items-center gap-3">
          <Pip state={data?.status === "running" ? "exploring" : "thinking"} size={56} />
          <p>
            {data?.status === "running" ? "Pip is out sampling…" : data?.status === "queued" ? "Waiting for the worker to pick it up…" : "Starting the preview…"}
            {data?.units_total ? ` ${data.units_done} of ${data.units_total} parts done.` : ""}
          </p>
        </div>
      ) : null}
      {run.isError ? (
        <p role="alert" className="text-sm font-semibold text-tangerine-deep">
          Lost track of the preview: {run.error.message}
        </p>
      ) : null}
      {finished && data ? (
        <div className="grid gap-3" data-testid="preview-result">
          {stale ? <p className="text-sm font-semibold">You changed the search since this preview.</p> : null}
          {data.status !== "completed" ? (
            <p role="alert" className="font-semibold text-tangerine-deep">
              The preview {data.status === "failed" ? `failed: ${data.error ?? "no reason given"}` : "was cancelled"}.
            </p>
          ) : null}
          {corrected ? (
            <p>
              After the preview, the whole search takes about <span className="font-display text-xl font-extrabold">{formatDuration(corrected.p50_seconds)}</span>
              {corrected.p90_seconds > corrected.p50_seconds ? <span className="text-ink-2"> (up to {formatDuration(corrected.p90_seconds)})</span> : null}
              {firstGuess != null ? <span className="text-ink-2">; the first guess was {formatDuration(firstGuess)}.</span> : "."}
            </p>
          ) : null}
          {preview?.sample?.length ? (
            <>
              <p className="font-semibold">{preview.sample.length === 1 ? "1 find in the sample:" : `${preview.sample.length} finds in the sample, the best first:`}</p>
              <ol className="grid gap-1.5 text-sm" data-testid="preview-sample">
                {preview.sample.slice(0, 8).map((row) => (
                  <li key={row.id} className="rounded-md border border-rule bg-paper px-3 py-2">
                    <span className="font-semibold">{row.name}</span>
                    {sampleLine(row) ? <span className="text-ink-2">{`${MIDPOINT}${sampleLine(row)}`}</span> : null}
                    {row.phone || row.website ? <span className="block text-ink-2 [overflow-wrap:anywhere]">{[row.phone, row.website].filter(Boolean).join(MIDPOINT)}</span> : null}
                  </li>
                ))}
              </ol>
            </>
          ) : data.status === "completed" ? (
            <p>The sample found nothing. That happens on a small slice; the full search covers far more.</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function Rail({ live, hints }: { live: Live; hints: Hints }) {
  const { draft, setOptions } = useDraft();
  const doc = draft.document;
  const country = getPath(doc, "geography.country") as string | undefined;
  const verticals = (getPath(doc, "lead_types.local_business.verticals") as string[] | undefined) ?? [];
  const leadTypes = useQuery(leadTypesForCountryQuery(country));
  const sources = useQuery(sourcesQuery(country, verticals));
  const estimate = live.estimate;
  const extra = (estimate ?? {}) as Record<string, unknown>;
  const units = useMemo(() => (estimate?.units ?? []) as EstimateUnit[], [estimate]);

  const blocks: GridBlockData[] = useMemo(() => {
    if (!leadTypes.data) return [];
    const gridUnits = units.map(fromEstimateUnit);
    return leadTypes.data
      .filter((lt) => gridUnits.some((u) => u.lead_type === lt.key))
      .map((lt) => ({ leadType: lt.key, title: lt.title, descriptor: lt.grid, units: gridUnits.filter((u) => u.lead_type === lt.key) }));
  }, [units, leadTypes.data]);

  const order = {
    area: ((getPath(doc, "geography.areas") as { name: string }[] | undefined) ?? []).map((a) => a.name),
    category: ((getPath(doc, "lead_types.local_business.categories") as { name: string }[] | undefined) ?? []).map((c) => c.name),
  };
  const selection: GridSelection = { areas: draft.options.areas ?? null, categories: draft.options.categories ?? null };
  const keyOf = (source: string) => (sources.data?.find((s) => s.name === source)?.key as { secret_name?: string } | null | undefined)?.secret_name;
  const budget = extra.budget as Budget | null | undefined;
  const unavailable = (extra.unavailable ?? []) as { unit: string; lead_type: string; source: string; reason: string }[];
  const unavailableBySource = [...new Map(unavailable.map((u) => [u.source, u])).values()];
  const p50 = estimate?.p50_seconds ?? null;
  const p90 = estimate?.p90_seconds ?? null;
  const valid = live.validation?.valid === true;

  return (
    <aside aria-labelledby="rail-title" className="grid content-start gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="rail-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
          The plan
        </h2>
        <span className="text-sm text-ink-2" data-testid="rail-state">
          {live.settling ? "Updating…" : estimate && valid ? "Up to date" : ""}
        </span>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {!live.settling && estimate && valid ? `Plan: ${units.length} parts, about ${formatDuration(p50)}.` : ""}
      </p>

      {live.validationError ? (
        <div role="alert" className="rounded-lg border-2 border-ink bg-sunflower-soft p-4">
          <p className="font-semibold">Couldn’t check the search: {live.validationError.message}</p>
          <button type="button" className="mt-1 min-h-6 font-semibold underline" onClick={live.retry}>
            Try again
          </button>
        </div>
      ) : null}
      {live.errors.length ? <Problems errors={live.errors} hints={hints} /> : null}
      {live.estimateError ? (
        <div role="alert" className="rounded-lg border-2 border-ink bg-sunflower-soft p-4">
          <p className="font-semibold">Couldn’t plan the search: {live.estimateError.message}</p>
          <button type="button" className="mt-1 min-h-6 font-semibold underline" onClick={live.retry}>
            Try again
          </button>
        </div>
      ) : null}

      {!estimate && !live.errors.length && !live.estimateError && !live.validationError ? (
        <div className="flex items-center gap-3 rounded-lg border-2 border-dashed border-rule-strong p-4 text-ink-2" aria-busy="true">
          <Pip state="thinking" size={56} />
          <p>Pip is planning the route… This is a dry run: nothing is fetched from the web.</p>
        </div>
      ) : null}

      {estimate ? (
        <div className={["grid gap-4 transition-opacity", live.errors.length ? "opacity-55" : ""].join(" ")} data-testid="rail-estimate">
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border-2 border-ink bg-surface p-3 shadow-sm">
              <dt className="text-sm text-ink-2">Parts of the map</dt>
              <dd className="font-display text-3xl font-extrabold" data-testid="rail-parts">
                {units.length}
              </dd>
            </div>
            <div className="rounded-lg border-2 border-ink bg-surface p-3 shadow-sm">
              <dt className="text-sm text-ink-2">How long</dt>
              <dd>
                <span className="font-display text-3xl font-extrabold" data-testid="rail-p50">
                  {p50 != null ? formatDuration(p50) : "?"}
                </span>
                {p90 != null && p50 != null && p90 > p50 ? <span className="block text-sm text-ink-2">up to {formatDuration(p90)}</span> : null}
              </dd>
            </div>
          </dl>
          {budget ? (
            <div className="rounded-lg border-2 border-rule bg-paper-2 p-3 text-sm" data-testid="rail-budget">
              <p className="font-semibold">
                Within your {formatDuration(budget.budget_seconds)} limit: {budget.units_fit} of {budget.units_fit + budget.units_skipped} parts fit.
              </p>
              {budget.units_skipped ? (
                <>
                  <p className="mt-1 text-ink-2">The rest are left out (hatched on the map): there isn’t time for them. The most promising parts go first.</p>
                  <ul className="mt-1 text-ink-2">
                    {Object.entries(budget.skipped_by_source ?? {}).map(([key, count]) => (
                      <li key={key}>
                        {sourceLabel(key.split(":").pop() ?? key)}: {count} left out
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="mt-1 text-ink-2">Everything fits.</p>
              )}
            </div>
          ) : null}
          {unavailableBySource.length ? (
            <div className="rounded-lg border-2 border-dashed border-ink bg-sunflower-soft p-3 text-sm" data-testid="rail-not-run">
              <p className="font-semibold">Not run: a key is missing</p>
              <ul className="mt-1 grid gap-1">
                {unavailableBySource.map((u) => {
                  const count = unavailable.filter((x) => x.source === u.source).length;
                  return (
                    <li key={u.source}>
                      {sourceLabel(u.source)} ({count === 1 ? "1 part" : `${count} parts`}).{" "}
                      <Link to="/settings/keys" search={{ secret: keyOf(u.source) }} className="font-semibold underline decoration-2 underline-offset-4">
                        Add the key
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          {blocks.length ? (
            <TerritoryGrid
              blocks={blocks}
              place={((getPath(doc, "geography.places") as string[] | undefined) ?? [])[0] ?? null}
              order={order}
              sourceLabel={sourceLabel}
              selection={selection}
              onSelectionChange={(next) => setOptions({ areas: next.areas ?? null, categories: next.categories ?? null })}
              keyHref={(source) => {
                const secret = keyOf(source);
                return secret ? `/settings/keys?secret=${encodeURIComponent(secret)}` : "/settings/keys";
              }}
              label="The search plan"
            />
          ) : units.length === 0 ? (
            <p className="text-ink-2">Nothing to search yet. Pick a place and what to look for.</p>
          ) : null}
          {draft.options.areas || draft.options.categories ? (
            <p className="text-sm text-ink-2">
              Only the selected rows and columns run.{" "}
              <button type="button" className="min-h-6 font-semibold underline decoration-2 underline-offset-4" onClick={() => setOptions({})}>
                Select everything again
              </button>
            </p>
          ) : null}
        </div>
      ) : null}
      <Preview firstGuess={p50} valid={valid} />
    </aside>
  );
}
