// A finished run becomes its report (UI-3 §5): downloads on top (the workbook first), what
// didn't finish named, then the Overview mirror: totals, new / updated, the top 10,
// breakdowns, coverage, or why the search came back empty. Every figure is the workbook's
// own (GET /runs/{id}/overview runs the same summary over the same table).
import { useMutation, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { Button } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { Pip } from "../brand/Pip";
import type { PostProgress } from "../grid/types";
import { MIDPOINT, percent, sourceLabel } from "../lib/format";
import { springs, stagger } from "../motion/tokens";
import { buttonClass } from "../ui/buttons";
import { ScoreChip } from "../ui/ScoreChip";
import { overviewQuery } from "./queries";
import { SKIP_CLASS_WORDS } from "./words";

type Run = Schemas["Run"];
type Overview = Schemas["Overview"];

export function Downloads({ run, glow }: { run: Run; glow: boolean }) {
  const sheets = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/runs/{run_id}/export/google-sheets", { params: { path: { run_id: run.id }, query: {} } })),
  });
  const base = `/api/v1/runs/${run.id}/export`;
  const link = "inline-flex min-h-11 items-center rounded-pill px-3 font-semibold underline decoration-rule-strong decoration-2 underline-offset-4 hover:decoration-ink";
  return (
    <section aria-labelledby="downloads-title" className="flex flex-col gap-5 rounded-xl border-2 border-ink bg-surface p-5 shadow-md sm:flex-row sm:items-center sm:p-6" data-testid="downloads">
      <Pip state={run.status === "completed" ? "celebrating" : "idle"} size={96} className="hidden shrink-0 sm:block" />
      <div className="grid min-w-0 flex-1 gap-3">
        <h2 id="downloads-title" className="font-display text-2xl font-extrabold">
          Take your finds with you
        </h2>
        <p className="text-ink-2">The workbook is the full result: an Overview tab and every record, scored. Each download is rebuilt from the project database, so it’s always current.</p>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`${base}.xlsx`} download className={`${buttonClass("primary", "lg")} ${glow ? "fb-glow" : ""}`} data-testid="run-workbook">
            Download the workbook
          </a>
          <a href={`${base}.csv`} download className={link}>
            CSV
          </a>
          <a href={`${base}.json`} download className={link}>
            JSON
          </a>
          <Button className={buttonClass("quiet")} isDisabled={sheets.isPending} onPress={() => sheets.mutate()}>
            {sheets.isPending ? "Sending to Google Sheets…" : "Send to Google Sheets"}
          </Button>
        </div>
        <p>
          <Link to="/runs/$runId/records" params={{ runId: String(run.id) }} search={{}} className={buttonClass("secondary")} data-testid="run-records">
            See every find, and what changed
          </Link>
        </p>
        <div aria-live="polite">
          {sheets.isSuccess ? (
            <p className="text-sm">
              Sent {sheets.data.rows} rows to the sheet.{" "}
              {sheets.data.url ? (
                <a href={sheets.data.url} target="_blank" rel="noreferrer noopener" className="font-semibold underline decoration-2 underline-offset-4">
                  Open the sheet
                </a>
              ) : null}
            </p>
          ) : null}
          {sheets.isError ? <p className="text-sm font-semibold text-tangerine-deep">Couldn’t send it to Google Sheets: {sheets.error.message}</p> : null}
        </div>
      </div>
    </section>
  );
}

/** Partial parts, skipped parts and skipped follow-up work, each named (UI-3 §5). */
export function Unfinished({ run, post, leadTypeTitle }: { run: Run; post: PostProgress[]; leadTypeTitle: (key: string) => string }) {
  const partialCount = run.units.partial ?? 0;
  const skippedCount = run.units.skipped ?? 0;
  const partial = useQuery({
    queryKey: ["runs", run.id, "units", "partial"],
    queryFn: () => unwrap(api.GET("/api/v1/runs/{run_id}/units", { params: { path: { run_id: run.id }, query: { status: "partial", limit: 8 } } })),
    enabled: partialCount > 0,
  });
  const skipped = useQuery({
    queryKey: ["runs", run.id, "units", "skipped"],
    queryFn: () => unwrap(api.GET("/api/v1/runs/{run_id}/units", { params: { path: { run_id: run.id }, query: { status: "skipped", limit: 8 } } })),
    enabled: skippedCount > 0,
  });
  const stopped = post.filter((band) => band.status === "skipped" || band.status === "failed");
  if (!partialCount && !skippedCount && !stopped.length) return null;

  const where = (unit: Schemas["WorkUnit"]) => [unit.area, unit.category].filter(Boolean).join(MIDPOINT) || "everywhere";
  return (
    <section aria-labelledby="unfinished-title" className="grid gap-3 rounded-lg border-2 border-ink bg-sunflower-soft p-5" data-testid="unfinished">
      <div className="flex items-center gap-3">
        <Pip state="thinking" size={48} />
        <h2 id="unfinished-title" className="font-display text-xl font-extrabold">
          What didn’t finish
        </h2>
      </div>
      <ul className="grid gap-2">
        {partialCount ? (
          <li>
            <strong>
              {partialCount} {partialCount === 1 ? "part was" : "parts were"} cut short
            </strong>{" "}
            and pick up again if you resume: {partial.data ? partial.data.items.map((u) => `${sourceLabel(u.source)} in ${where(u)}`).join("; ") : "loading…"}
            {partial.data && partial.data.total > partial.data.items.length ? `, and ${partial.data.total - partial.data.items.length} more` : ""}.
          </li>
        ) : null}
        {skippedCount ? (
          <li>
            <strong>
              {skippedCount} {skippedCount === 1 ? "part was" : "parts were"} skipped:
            </strong>{" "}
            {skipped.data
              ? skipped.data.items.map((u) => `${sourceLabel(u.source)} in ${where(u)} (${SKIP_CLASS_WORDS[u.skip_class ?? ""] ?? u.skip_reason})`).join("; ")
              : "loading…"}
            {skipped.data && skipped.data.total > skipped.data.items.length ? `, and ${skipped.data.total - skipped.data.items.length} more` : ""}.
          </li>
        ) : null}
        {stopped.map((band) => (
          <li key={band.lead_type}>
            <strong>
              {leadTypeTitle(band.lead_type)}: the follow-up work {band.status === "failed" ? "failed" : "was skipped"}
            </strong>
            {band.step ? ` (${band.step})` : ""}
            {band.total ? `, after ${band.done} of ${band.total}` : ""}.
          </li>
        ))}
      </ul>
      <p className="text-sm">The Parts tab below lists every one with its reason.</p>
    </section>
  );
}

function Card({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`grid content-start gap-3 rounded-lg border-2 border-rule bg-surface p-5 shadow-sm ${className}`}>
      <h3 className="font-display text-lg font-extrabold">{title}</h3>
      {children}
    </section>
  );
}

function ShareBar({ share, label }: { share: number | null; label: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-pill bg-paper-2" role="img" aria-label={label}>
      <div className="fb-bar h-full rounded-pill bg-accent" style={{ transform: `scaleX(${Math.max(0, Math.min(1, share ?? 0))})` }} />
    </div>
  );
}

function Totals({ overview, format }: { overview: Overview; format: (n: number) => string }) {
  const t = overview.totals;
  const pill = "inline-flex items-center gap-1.5 rounded-pill border-2 border-rule bg-surface px-3 py-1 font-semibold";
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between" data-testid="overview-totals">
      <p>
        <span className="font-display text-[clamp(3rem,5vw+1rem,5rem)] leading-none font-extrabold tracking-[-0.015em] tabular">{format(t.records)}</span>
        <span className="ml-3 font-display text-2xl font-bold">{t.records === 1 ? "business in your workbook" : "businesses in your workbook"}</span>
      </p>
      <ul className="flex flex-wrap gap-2 text-sm" aria-label="What changed">
        {/* New / updated describe one search; a whole project's overview has neither. */}
        {overview.scope !== "project" ? (
          <>
            <li className={pill}>
              <span className="size-2.5 rounded-pill bg-mint" aria-hidden="true" />
              {format(t.new)} new
            </li>
            <li className={pill}>
              <span className="size-2.5 rounded-pill bg-sky" aria-hidden="true" />
              {format(t.updated)} updated
            </li>
            {t.unchanged ? <li className={pill}>{format(t.unchanged)} found again, nothing new</li> : null}
          </>
        ) : null}
        {t.avg_score != null ? (
          <li className={pill}>
            Average score <ScoreChip score={t.avg_score} />
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function Top({ overview }: { overview: Overview }) {
  const reduce = useReducedMotion();
  return (
    <Card title="The ten best">
      <ol className="grid gap-2" data-testid="overview-top">
        {overview.top.map((row, index) => (
          <motion.li
            key={row.id}
            className="grid grid-cols-[2rem_1fr_auto] items-start gap-3 rounded-md border border-rule p-3"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...springs.gentle, delay: index * stagger(overview.top.length) }}
          >
            <span className="font-display text-xl font-extrabold text-ink-2 tabular">{row.rank}</span>
            <div className="min-w-0">
              <p className="font-semibold leading-snug [overflow-wrap:anywhere]">{row.name}</p>
              <p className="text-sm text-ink-2 [overflow-wrap:anywhere]">{[row.what ? String(row.what) : null, row.where].filter(Boolean).join(MIDPOINT)}</p>
              <p className="flex flex-wrap gap-x-3 text-sm">
                {row.phone ? <span className="tabular">{row.phone}</span> : null}
                {row.website && /^https?:/i.test(row.website) ? (
                  <a href={row.website} target="_blank" rel="noreferrer noopener" className="inline-block min-h-6 py-0.5 font-semibold underline decoration-2 underline-offset-4 [overflow-wrap:anywhere]">
                    {row.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}
                  </a>
                ) : null}
              </p>
              {row.signal ? <p className="mt-1 text-sm font-semibold">{row.signal}</p> : null}
            </div>
            <ScoreChip score={row.score} />
          </motion.li>
        ))}
      </ol>
      <p className="text-sm text-ink-2">Scored like the workbook: fit, intent and reach, with your search’s weights.</p>
    </Card>
  );
}

function Breakdowns({ overview, format }: { overview: Overview; format: (n: number) => string }) {
  return (
    <>
      {overview.breakdowns.map((breakdown) => (
        <Card key={breakdown.title} title={breakdown.title}>
          <ul className="grid gap-2.5">
            {breakdown.rows.map((row) => (
              <li key={row.label} className="grid gap-1">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{row.label}</span>
                  <span className="shrink-0 text-ink-2 tabular">
                    {format(row.records)}
                    {MIDPOINT}
                    {percent(row.share)}
                  </span>
                </div>
                <ShareBar share={row.share} label={`${row.label}: ${row.records} records, ${percent(row.share)}`} />
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </>
  );
}

function Coverage({ overview, format }: { overview: Overview; format: (n: number) => string }) {
  return (
    <Card title="What you can reach them by">
      <ul className="grid gap-2.5" data-testid="overview-coverage">
        {overview.coverage.map((row) => (
          <li key={row.field} className="grid gap-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold" title={row.note || undefined}>
                {row.field}
              </span>
              <span className="text-ink-2 tabular">
                {format(row.filled)}
                {MIDPOINT}
                {percent(row.coverage)}
              </span>
            </div>
            <ShareBar share={row.coverage} label={`${row.field}: ${percent(row.coverage)}`} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Empty({ overview, run }: { overview: Overview; run: Run }) {
  const failures = (run.failures as { total?: number }).total ?? 0;
  return (
    <div className="flex flex-col gap-5 rounded-xl border-2 border-ink bg-surface p-6 sm:flex-row sm:items-start" data-testid="overview-empty">
      <Pip state="oops" size={120} />
      <div className="grid gap-3">
        <h3 className="font-display text-2xl font-extrabold">This search came back empty</h3>
        <ul className="grid list-disc gap-1.5 pl-5">
          {overview.empty_reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <Link to="/new" className={buttonClass("primary")}>
            Try a different search
          </Link>
          {failures ? (
            <Link to="/runs/$runId" params={{ runId: String(run.id) }} search={{ tab: "failures" }} className={buttonClass("secondary")}>
              See what failed
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function OverviewMirror({ run, format }: { run: Run; format: (n: number) => string }) {
  const overview = useQuery(overviewQuery(run.id));
  return (
    <section aria-labelledby="overview-title" className="grid gap-5">
      <h2 id="overview-title" className="font-display text-[clamp(1.75rem,2vw+1rem,2.5rem)] font-extrabold tracking-[-0.01em]">
        What you found
      </h2>
      <OverviewBody overview={overview} format={format} empty={(data) => <Empty overview={data} run={run} />} />
    </section>
  );
}

/** The Overview mirror's body for any overview query (a run's, or a whole project's). */
export function OverviewBody({
  overview,
  format,
  empty,
  summaryLabel = "About this search, as the workbook’s Overview tab puts it",
}: {
  overview: UseQueryResult<Overview, Error>;
  format: (n: number) => string;
  empty: (overview: Overview) => ReactNode;
  summaryLabel?: string;
}) {
  if (overview.isPending) {
    return (
      <div role="status" className="grid gap-3" aria-busy="true" aria-label="Loading the overview">
        <div className="h-20 rounded-lg bg-paper-2" />
        <div className="grid gap-3 lg:grid-cols-3">
          <div className="h-72 rounded-lg bg-paper-2" />
          <div className="h-72 rounded-lg bg-paper-2" />
          <div className="h-72 rounded-lg bg-paper-2" />
        </div>
      </div>
    );
  }
  if (overview.isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-4 rounded-lg border-2 border-ink bg-tangerine-soft p-4">
        <Pip state="oops" size={48} />
        <p className="min-w-0 flex-1">Couldn’t build the overview: {overview.error.message}. The workbook download still works.</p>
        <Button className={buttonClass("secondary")} onPress={() => void overview.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (overview.data.totals.records === 0) return <>{empty(overview.data)}</>;
  return (
    <>
      <Totals overview={overview.data} format={format} />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Top overview={overview.data} />
        {/* Coverage and the breakdowns flow as columns beside the ten best: no row gaps. */}
        <div className="gap-4 sm:columns-2 lg:col-span-2 [&>*]:mb-4 [&>*]:break-inside-avoid">
          <Coverage overview={overview.data} format={format} />
          <Breakdowns overview={overview.data} format={format} />
        </div>
      </div>
      <details className="rounded-lg border-2 border-rule bg-surface p-4">
        <summary className="min-h-6 cursor-pointer font-semibold">{summaryLabel}</summary>
        <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[12rem_1fr]">
          {overview.data.run_summary.map((row) => (
            <div key={row.label} className="contents">
              <dt className="font-semibold text-ink-2">{row.label}</dt>
              <dd className="[overflow-wrap:anywhere]">{row.value}</dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}
