// Below the map (UI-3 §1): Failures / Units / Estimate vs actual, as tabs whose choice lives
// in the URL (?tab=). Every list pages from the server; every number is the API's.
import { useQuery } from "@tanstack/react-query";
import { useId, useState, type ReactNode } from "react";
import { Button, Tab, TabList, TabPanel, Tabs } from "react-aria-components";
import type { Schemas } from "../api/client";
import { Pip } from "../brand/Pip";
import { fromRunUnit } from "../grid/model";
import { STATE_META } from "../grid/states";
import { StateGlyph } from "../grid/StateGlyph";
import { formatDateTime, formatDuration, MIDPOINT, sourceLabel } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { TabMark } from "../ui/TabMark";
import { failuresQuery, unitsQuery } from "./queries";
import { reasonWords, SKIP_CLASS_WORDS } from "./words";

type Run = Schemas["Run"];

export type RunTab = "failures" | "units" | "estimate";
export const RUN_TABS: RunTab[] = ["failures", "units", "estimate"];

const PAGE = 25;

function Pager({ offset, total, onChange, label }: { offset: number; total: number; onChange: (offset: number) => void; label: string }) {
  if (total <= PAGE) return null;
  return (
    <nav aria-label={`${label} pages`} className="flex flex-wrap items-center gap-3">
      <Button className={buttonClass("secondary")} isDisabled={offset === 0} onPress={() => onChange(Math.max(0, offset - PAGE))}>
        Previous
      </Button>
      <p className="text-sm text-ink-2 tabular">
        {offset + 1} to {Math.min(total, offset + PAGE)} of {total}
      </p>
      <Button className={buttonClass("secondary")} isDisabled={offset + PAGE >= total} onPress={() => onChange(offset + PAGE)}>
        Next
      </Button>
    </nav>
  );
}

/** Filter chips: one value at a time (or all), each with the API's count. */
function Chips({ label, options, value, onChange, render = (v) => v }: { label: string; options: [string, number][]; value: string | undefined; onChange: (value: string | undefined) => void; render?: (value: string) => string }) {
  if (options.length < 2) return null;
  const chip = (active: boolean) =>
    `press inline-flex min-h-9 items-center gap-1.5 rounded-pill border-2 px-3 text-sm font-semibold ${active ? "border-navy bg-navy text-on-navy" : "border-rule bg-surface hover:border-ink"}`;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      <button type="button" className={chip(value === undefined)} aria-pressed={value === undefined} onClick={() => onChange(undefined)}>
        All
      </button>
      {options.map(([option, count]) => (
        <button key={option} type="button" className={chip(value === option)} aria-pressed={value === option} onClick={() => onChange(value === option ? undefined : option)}>
          {render(option)} <span className="tabular font-normal">{count}</span>
        </button>
      ))}
    </div>
  );
}

function Problem({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-4 rounded-lg border-2 border-ink bg-tangerine-soft p-4">
      <Pip state="oops" size={48} />
      <p className="min-w-0 flex-1">Couldn’t load this list: {error.message}</p>
      <Button className={buttonClass("secondary")} onPress={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function Calm({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-4 rounded-lg border-2 border-dashed border-rule p-5 text-ink-2">
      <Pip state="idle" size={56} />
      <p>{children}</p>
    </div>
  );
}

function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" className="grid gap-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-11 rounded-md bg-paper-2" />
      ))}
    </div>
  );
}

const th = "border-b-2 border-rule px-3 py-2 text-left text-[0.8125rem] font-semibold text-ink-2";
const td = "border-b border-rule px-3 py-2.5 align-top";

function FailuresTab({ run, live }: { run: Run; live: number }) {
  const [reason, setReason] = useState<string>();
  const [source, setSource] = useState<string>();
  const [offset, setOffset] = useState(0);
  const failures = run.failures as { total?: number; by_reason?: Record<string, number>; by_source?: Record<string, Record<string, number>> };
  const query = useQuery(failuresQuery(run.id, { reason, source, offset, limit: PAGE }, live));
  const byReason = Object.entries(failures.by_reason ?? {}).sort((a, b) => b[1] - a[1]);
  const bySource = Object.entries(failures.by_source ?? {})
    .map(([name, reasons]) => [name, Object.values(reasons).reduce((sum, n) => sum + n, 0)] as [string, number])
    .sort((a, b) => b[1] - a[1]);

  if (!failures.total && !query.data?.total) {
    return query.isPending ? <Skeleton /> : <Calm>Nothing has failed. Every source answered.</Calm>;
  }
  return (
    <div className="grid gap-4">
      <p className="text-ink-2">
        What couldn’t be fetched or read. The search carries on around each one; failed parts show on the map with a corner mark.
      </p>
      <Chips label="Filter by what went wrong" options={byReason} value={reason} render={reasonWords} onChange={(v) => (setReason(v), setOffset(0))} />
      <Chips label="Filter by source" options={bySource} value={source} render={sourceLabel} onChange={(v) => (setSource(v), setOffset(0))} />
      {query.isError ? (
        <Problem error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <Skeleton />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border-2 border-rule bg-surface" tabIndex={0} role="region" aria-label="Failures table">
            <table className="w-full min-w-[44rem] border-collapse text-sm" data-testid="failures-table">
              <caption className="sr-only">Failures, newest first</caption>
              <thead>
                <tr>
                  <th className={th} scope="col">What went wrong</th>
                  <th className={th} scope="col">Source</th>
                  <th className={th} scope="col">Where</th>
                  <th className={th} scope="col">Detail</th>
                  <th className={th} scope="col">When</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((failure) => (
                  <tr key={failure.id}>
                    <td className={td}>
                      <span className="font-semibold">{reasonWords(failure.reason)}</span>
                      <span className="block font-mono text-[0.75rem] text-ink-2">{failure.reason}</span>
                    </td>
                    <td className={td}>{sourceLabel(failure.source)}</td>
                    <td className={`${td} [overflow-wrap:anywhere]`}>{[failure.locality, failure.category, failure.business].filter(Boolean).join(MIDPOINT) || failure.query || ""}</td>
                    <td className={`${td} max-w-[24rem] [overflow-wrap:anywhere]`}>
                      {failure.detail}
                      {failure.url && /^https?:/i.test(failure.url) ? (
                        <a href={failure.url} target="_blank" rel="noreferrer noopener" className="mt-0.5 block font-semibold underline decoration-2 underline-offset-4">
                          Open the page
                        </a>
                      ) : null}
                    </td>
                    <td className={`${td} whitespace-nowrap text-ink-2`}>{formatDateTime(failure.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {query.data.total === 0 ? <Calm>No failures match these filters.</Calm> : null}
          <Pager offset={offset} total={query.data.total} onChange={setOffset} label="Failures" />
        </>
      )}
    </div>
  );
}

const UNIT_STATUS_WORDS: Record<string, string> = {
  pending: "waiting",
  running: "exploring",
  done: "done",
  partial: "partly done",
  failed: "failed",
  skipped: "skipped",
};

function UnitsTab({ run, version, leadTypeTitle }: { run: Run; version: number; leadTypeTitle: (key: string) => string }) {
  const [status, setStatus] = useState<string>();
  const [source, setSource] = useState<string>();
  const [offset, setOffset] = useState(0);
  const query = useQuery(unitsQuery(run.id, { status, source, offset, limit: PAGE }, version));
  const statuses = Object.entries(run.units).sort((a, b) => b[1] - a[1]);
  const sources = run.per_source.map((row) => [String(row.source), Number(row.units ?? 0)] as [string, number]);
  const multiple = new Set(run.per_source.map((row) => String(row.lead_type))).size > 1;

  if (!Object.keys(run.units).length && !query.data?.total) {
    return query.isPending ? <Skeleton /> : <Calm>No parts are planned yet. They appear once the search starts.</Calm>;
  }
  return (
    <div className="grid gap-4">
      <p className="text-ink-2">Every part of the search: one source in one place (and kind of business), with what it found and how long it took.</p>
      <Chips label="Filter by state" options={statuses} value={status} render={(v) => UNIT_STATUS_WORDS[v] ?? v} onChange={(v) => (setStatus(v), setOffset(0))} />
      <Chips label="Filter by source" options={sources} value={source} render={sourceLabel} onChange={(v) => (setSource(v), setOffset(0))} />
      {query.isError ? (
        <Problem error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <Skeleton />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border-2 border-rule bg-surface" tabIndex={0} role="region" aria-label="Parts table">
            <table className="w-full min-w-[44rem] border-collapse text-sm" data-testid="units-table">
              <caption className="sr-only">Parts of this search</caption>
              <thead>
                <tr>
                  <th className={th} scope="col">Part</th>
                  <th className={th} scope="col">Source</th>
                  <th className={th} scope="col">State</th>
                  <th className={`${th} text-right`} scope="col">Found</th>
                  <th className={`${th} text-right`} scope="col">New</th>
                  <th className={`${th} text-right`} scope="col">Time (expected)</th>
                  <th className={th} scope="col">Why</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((unit) => {
                  const cell = fromRunUnit(unit).state;
                  const where = [unit.area, unit.category].filter(Boolean).join(MIDPOINT) || "Everywhere";
                  const why = unit.status === "skipped" && unit.skip_class ? `${SKIP_CLASS_WORDS[unit.skip_class] ?? unit.skip_class}: ${unit.skip_reason}` : unit.error || unit.skip_reason;
                  return (
                    <tr key={unit.key}>
                      <td className={`${td} [overflow-wrap:anywhere]`}>
                        <span className="font-semibold">{where}</span>
                        {multiple ? <span className="block text-[0.8125rem] text-ink-2">{leadTypeTitle(unit.lead_type)}</span> : null}
                      </td>
                      <td className={td}>{sourceLabel(unit.source)}</td>
                      <td className={`${td} whitespace-nowrap`} title={STATE_META[cell].term}>
                        <span className="inline-flex items-center gap-1.5">
                          <StateGlyph state={cell} />
                          {STATE_META[cell].label}
                        </span>
                      </td>
                      <td className={`${td} text-right tabular`}>{unit.found}</td>
                      <td className={`${td} text-right tabular`}>{unit.new}</td>
                      <td className={`${td} text-right whitespace-nowrap tabular`}>
                        {unit.seconds != null ? formatDuration(unit.seconds) : ""}
                        {unit.expected_seconds != null ? <span className="text-ink-2"> ({formatDuration(unit.expected_seconds)})</span> : null}
                      </td>
                      <td className={`${td} max-w-[22rem] text-ink-2 [overflow-wrap:anywhere]`}>{why}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager offset={offset} total={query.data.total} onChange={setOffset} label="Parts" />
        </>
      )}
    </div>
  );
}

/** Two bars on one scale: what was expected and what it took (or has taken so far). */
function Pair({ expected, actual, max }: { expected: number; actual: number; max: number }) {
  const scale = (value: number) => `scaleX(${max > 0 ? Math.min(1, value / max) : 0})`;
  return (
    <div className="grid gap-1" aria-hidden="true">
      <div className="h-2.5 overflow-hidden rounded-pill bg-paper-2">
        <div className="fb-bar h-full rounded-pill bg-sky" style={{ transform: scale(expected) }} />
      </div>
      <div className="h-2.5 overflow-hidden rounded-pill bg-paper-2">
        <div className="fb-bar h-full rounded-pill bg-navy" style={{ transform: scale(actual) }} />
      </div>
    </div>
  );
}

function EstimateTab({ run, ended, leadTypeTitle }: { run: Run; ended: boolean; leadTypeTitle: (key: string) => string }) {
  const actual = run.actual as { elapsed_seconds?: number | null; deadline_reached?: boolean | null };
  const elapsed = Math.max(run.active_seconds, actual.elapsed_seconds ?? 0);
  const p50 = run.estimate_p50_seconds;
  const p90 = run.estimate_p90_seconds;
  const rows = run.per_source.map((row) => ({
    leadType: String(row.lead_type),
    source: String(row.source),
    units: Number(row.units ?? 0),
    done: Number(row.done ?? 0),
    failed: Number(row.failed ?? 0),
    skipped: Number(row.skipped ?? 0),
    found: Number(row.found ?? 0),
    newCount: Number(row.new ?? 0),
    seconds: Number(row.seconds ?? 0),
    expected: Number(row.expected_seconds ?? 0),
  }));
  const max = Math.max(1, ...rows.flatMap((row) => [row.seconds, row.expected]));
  const multiple = new Set(rows.map((row) => row.leadType)).size > 1;
  const ai = run.ai_usage as { cost_usd?: number; calls?: number };
  const expectedText = p50 ? (p90 && formatDuration(p90) !== formatDuration(p50) ? `${formatDuration(p50)} to ${formatDuration(p90)}` : formatDuration(p50)) : "No estimate";

  if (!p50 && !rows.length) return <Calm>There is no estimate for this search yet. It appears once the plan is made.</Calm>;
  return (
    <div className="grid gap-5">
      <dl className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border-2 border-rule bg-surface p-4">
          <dt className="text-sm font-semibold text-ink-2">Expected</dt>
          <dd className="font-display text-2xl font-extrabold">{expectedText}</dd>
        </div>
        <div className="rounded-lg border-2 border-rule bg-surface p-4">
          <dt className="text-sm font-semibold text-ink-2">{ended ? "It took" : "So far"}</dt>
          <dd className="font-display text-2xl font-extrabold">{formatDuration(elapsed) || "0 min"}</dd>
        </div>
        <div className="rounded-lg border-2 border-rule bg-surface p-4">
          <dt className="text-sm font-semibold text-ink-2">AI spend</dt>
          <dd className="font-display text-2xl font-extrabold">{ai.calls ? `$${(ai.cost_usd ?? 0).toFixed(2)}` : "None"}</dd>
          {ai.calls ? <dd className="text-sm text-ink-2">{ai.calls} calls</dd> : null}
        </div>
      </dl>
      {actual.deadline_reached ? <p className="font-semibold text-tangerine-deep">The time limit was reached: the parts that didn’t fit were skipped.</p> : null}
      {rows.length ? (
        <div className="overflow-x-auto rounded-lg border-2 border-rule bg-surface" tabIndex={0} role="region" aria-label="Estimate table">
          <table className="w-full min-w-[44rem] border-collapse text-sm" data-testid="estimate-table">
            <caption className="px-3 pt-3 text-left text-sm text-ink-2">
              Per source: the expected time <span className="inline-block size-2.5 rounded-pill bg-sky align-middle" aria-hidden="true" /> above the time taken{" "}
              <span className="inline-block size-2.5 rounded-pill bg-navy align-middle" aria-hidden="true" />.
            </caption>
            <thead>
              <tr>
                <th className={th} scope="col">Source</th>
                <th className={`${th} w-[30%]`} scope="col">Expected and taken</th>
                <th className={`${th} text-right`} scope="col">Expected</th>
                <th className={`${th} text-right`} scope="col">Taken</th>
                <th className={`${th} text-right`} scope="col">Parts</th>
                <th className={`${th} text-right`} scope="col">Found</th>
                <th className={`${th} text-right`} scope="col">New</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.leadType}:${row.source}`}>
                  <td className={td}>
                    <span className="font-semibold">{sourceLabel(row.source)}</span>
                    {multiple ? <span className="block text-[0.8125rem] text-ink-2">{leadTypeTitle(row.leadType)}</span> : null}
                  </td>
                  <td className={`${td} align-middle`}>
                    <Pair expected={row.expected} actual={row.seconds} max={max} />
                  </td>
                  <td className={`${td} text-right tabular`}>{formatDuration(row.expected)}</td>
                  <td className={`${td} text-right tabular`}>{row.seconds ? formatDuration(row.seconds) : "Not yet"}</td>
                  <td className={`${td} text-right tabular`}>
                    {row.done} of {row.units}
                    {row.failed ? <span className="block text-ink-2">{row.failed} failed</span> : null}
                    {row.skipped ? <span className="block text-ink-2">{row.skipped} skipped</span> : null}
                  </td>
                  <td className={`${td} text-right tabular`}>{row.found}</td>
                  <td className={`${td} text-right tabular`}>{row.newCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className="text-sm text-ink-2">Parts run side by side (one per site at a time), so the parts’ times add up to more than the search took.</p>
    </div>
  );
}

const TAB_LABELS: Record<RunTab, string> = { failures: "Failures", units: "Parts", estimate: "Estimate vs actual" };

export function RunTabs({
  run,
  tab,
  onTabChange,
  liveFailures,
  unitsVersion,
  ended,
  leadTypeTitle,
}: {
  run: Run;
  tab: RunTab;
  onTabChange: (tab: RunTab) => void;
  liveFailures: number;
  unitsVersion: number;
  ended: boolean;
  leadTypeTitle: (key: string) => string;
}) {
  const tabGroup = useId();
  const failureCount = (run.failures as { total?: number }).total ?? 0;
  const unitCount = run.units_total ?? Object.values(run.units).reduce((sum, n) => sum + n, 0);
  return (
    <Tabs selectedKey={tab} onSelectionChange={(key) => onTabChange(key as RunTab)} className="grid gap-4">
      <TabList aria-label="Details of this search" className="flex flex-wrap gap-2 border-b-2 border-rule pb-2">
        {RUN_TABS.map((key) => (
          <Tab
            key={key}
            id={key}
            className="press relative flex min-h-10 cursor-pointer items-center rounded-pill px-4 font-semibold text-ink-2 data-[focus-visible]:outline-3 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-navy not-data-[selected]:data-[hovered]:bg-paper-2 data-[selected]:text-on-navy"
          >
            {({ isSelected }) => (
              <>
                {/* The pill slides from tab to tab. */}
                {isSelected ? <TabMark group={tabGroup} kind="pill" /> : null}
                <span className="relative flex items-center gap-2">
                  {TAB_LABELS[key]}
                  {key === "failures" && failureCount ? <span className="rounded-pill bg-tangerine px-2 text-[0.8125rem] text-on-accent tabular">{failureCount}</span> : null}
                  {key === "units" && unitCount ? <span className="tabular font-normal">{unitCount}</span> : null}
                </span>
              </>
            )}
          </Tab>
        ))}
      </TabList>
      <TabPanel id="failures">
        <FailuresTab run={run} live={liveFailures} />
      </TabPanel>
      <TabPanel id="units">
        <UnitsTab run={run} version={unitsVersion} leadTypeTitle={leadTypeTitle} />
      </TabPanel>
      <TabPanel id="estimate">
        <EstimateTab run={run} ended={ended} leadTypeTitle={leadTypeTitle} />
      </TabPanel>
    </Tabs>
  );
}
