import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "react-aria-components";
import { api, unwrap } from "../api/client";
import { leadTypesQuery, presetsQuery } from "../api/queries";
import { Mark, MARK_FILLS, Wordmark, type MarkVariant } from "../brand/Mark";
import { PRODUCT_NAME } from "../brand/name";
import { GridBlock } from "../grid/GridBlock";
import { Legend } from "../grid/Legend";
import { applyEvents, fromEstimateUnit, liveGrid, type LiveGrid } from "../grid/model";
import { TerritoryGrid } from "../grid/TerritoryGrid";
import type { GridBlockData, GridSelection, PostProgress } from "../grid/types";
import type { RunEvent } from "../api/events";
import { contrast } from "../lib/contrast";
import { sourceLabel } from "../lib/format";
import { everyStateUnits, simulatedEvents, unitsFor } from "./samples";

// /specimen (UI-1): the visual system on one page for the user's sign-off, built from
// the real tokens and the real grid component. Not a screen mockup.

const LB_DESCRIPTOR = {
  axes: 2 as const,
  rows: { label: "Areas", fields: ["area" as const], margin: "Whole {place}", option: "areas" as const },
  columns: { label: "Categories", fields: ["category" as const], margin: "All categories", option: "categories" as const },
  switcher: "source" as const,
  post_band: "Enrichment",
  post_only: false,
};

const TYPE_CANDIDATES = [
  {
    id: "next",
    name: "A. Atkinson Hyperlegible Next + Atkinson Hyperlegible Mono",
    note: "The 2024 family: variable weight, wider language cover, the planned pick.",
    sans: '"Atkinson Hyperlegible Next Variable", "Noto Sans Devanagari", "Noto Sans Arabic", system-ui, sans-serif',
    mono: '"Atkinson Hyperlegible Mono Variable", ui-monospace, monospace',
  },
  {
    id: "classic",
    name: "B. Atkinson Hyperlegible (2020) + Atkinson Hyperlegible Mono",
    note: "The original release: regular and bold only, slightly rounder.",
    sans: '"Atkinson Hyperlegible", "Noto Sans Devanagari", "Noto Sans Arabic", system-ui, sans-serif',
    mono: '"Atkinson Hyperlegible Mono Variable", ui-monospace, monospace',
  },
];

const TOKENS = [
  ["ink", "text"],
  ["ink-2", "secondary text"],
  ["paper", "background"],
  ["paper-2", "header and band fill"],
  ["rule", "lines"],
  ["rule-strong", "control borders"],
  ["navy", "the one accent: action, focus, selection"],
  ["on-navy", "text on navy"],
  ["score-low", "score fill"],
  ["score-mid", "score fill"],
  ["score-high", "score fill"],
] as const;

function Section({ id, title, children, intro }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-rule-strong pt-6">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {intro ? <div className="mt-1 mb-4 max-w-prose text-ink-2">{intro}</div> : <div className="mb-4" />}
      {children}
    </section>
  );
}

function ThemePanel({ theme, scores, children, label }: { theme: "light" | "dark"; scores?: "deep"; label: string; children: ReactNode }) {
  return (
    <div data-theme={theme} data-scores={scores} className="min-w-0 rounded-fb border border-rule bg-paper p-4 text-ink">
      <p className="mb-3 text-[0.8125rem] font-semibold text-ink-2">{label}</p>
      {children}
    </div>
  );
}

// What each token's contrast is measured against (WCAG 1.4.3 text, 1.4.11 controls).
const PAIRS: Record<string, { against: string; label: string } | null> = {
  ink: { against: "paper", label: "on paper" },
  "ink-2": { against: "paper", label: "on paper" },
  paper: null,
  "paper-2": { against: "ink-2", label: "under ink-2" },
  rule: { against: "paper", label: "on paper, decorative" },
  "rule-strong": { against: "paper", label: "on paper" },
  navy: { against: "paper", label: "on paper" },
  "on-navy": { against: "navy", label: "on navy" },
  "score-low": { against: "on-score", label: "under score text" },
  "score-mid": { against: "on-score", label: "under score text" },
  "score-high": { against: "on-score", label: "under score text" },
};

function TokenTable() {
  const ref = useRef<HTMLTableElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!ref.current) return;
    const style = getComputedStyle(ref.current);
    const names = [...TOKENS.map(([name]) => name), "on-score"];
    setValues(Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--fb-${name}`).trim()])));
  }, []);
  return (
    <table ref={ref} className="w-full border-collapse text-[0.8125rem]">
      <thead>
        <tr className="border-b border-rule text-left">
          <th scope="col" className="py-1 pr-2 font-semibold">Token</th>
          <th scope="col" className="py-1 pr-2 font-semibold">Value</th>
          <th scope="col" className="py-1 font-semibold">Contrast</th>
        </tr>
      </thead>
      <tbody>
        {TOKENS.map(([name, use]) => {
          const pair = PAIRS[name];
          const other = pair ? values[pair.against] : undefined;
          return (
            <tr key={name} className="border-b border-rule">
              <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                <span className="flex items-center gap-2">
                  <span aria-hidden="true" className="inline-block size-4 shrink-0 rounded-fb border border-rule-strong" style={{ background: `var(--fb-${name})` }} />
                  <span>
                    {name}
                    <span className="block text-xs text-ink-2">{use}</span>
                  </span>
                </span>
              </th>
              <td className="py-1.5 pr-2 font-mono tabular">{values[name] ?? ""}</td>
              <td className="py-1.5">
                {pair && values[name] && other ? (
                  <>
                    <span className="font-mono tabular">{contrast(values[name], other).toFixed(2)}:1</span>
                    <span className="block text-xs text-ink-2">{pair.label}</span>
                  </>
                ) : null}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const SCORE_FILL = { low: "bg-score-low", mid: "bg-score-mid", high: "bg-score-high" } as const;

function ScoreSample() {
  return (
    <div className="mt-3 flex gap-1.5 font-mono text-sm tabular" aria-label="Score fills: low, middle, high">
      {(["low", "mid", "high"] as const).map((level, i) => (
        <span key={level} className={`rounded-fb px-2 py-1 text-on-score ${SCORE_FILL[level]}`}>
          {[23, 55, 82][i]} <span className="font-sans text-xs">{level}</span>
        </span>
      ))}
    </div>
  );
}

function TypeSample({ candidate }: { candidate: (typeof TYPE_CANDIDATES)[number] }) {
  const style = { "--fb-font-sans": candidate.sans, "--fb-font-mono": candidate.mono, fontFamily: candidate.sans } as CSSProperties;
  return (
    <div style={style} className="min-w-0 rounded-fb border border-rule p-4">
      <p className="text-[0.8125rem] font-semibold text-ink-2">{candidate.name}</p>
      <p className="mb-3 text-xs text-ink-2">{candidate.note}</p>
      <p className="text-3xl font-semibold">Pune dentists, 37 new</p>
      <p className="mt-1 text-xl">Run 42 finished in 13 h 28 min</p>
      <p className="mt-2 max-w-prose">
        Kothrud and Baner gave most of the new organisations. Google Maps blocked us twice, so two cells re-run on resume.
      </p>
      <p className="mt-3 font-mono text-sm tabular">1,00,000 · ₹4,25,000 · $100,000 · 0123456789</p>
      <p className="mt-1 font-mono text-sm break-all">Il1 O0 rn m 5S 8B · local_business|google_maps|Baner|Venues</p>
      <p className="mt-1 text-sm">
        Shree Ganesh Caterers · <span lang="hi">शर्मा कैटरर्स</span> · <span lang="ar" dir="rtl">مطعم الريان</span>
      </p>
      <p className="mt-1 text-sm">
        <span className="font-normal">Regular</span> · <span className="font-semibold">Semibold</span> · <span className="font-bold">Bold</span>
      </p>
      <div className="mt-4">
        <GridBlock block={{ leadType: "local_business", title: "Local businesses", descriptor: LB_DESCRIPTOR, units: everyStateUnits() }} place="Pune" sourceLabel={sourceLabel} />
      </div>
    </div>
  );
}

const SAMPLE_POST: PostProgress[] = [
  { lead_type: "local_business", done: 140, total: 310, status: "running", step: "website enrichment" },
  { lead_type: "hiring", done: 12, total: null, status: "running", step: "careers pages" },
  { lead_type: "tech_stack", done: 0, total: 0, status: "skipped", step: "the time budget ran out" },
  { lead_type: "digital_audit", done: 25, total: 25, status: "done", step: "site audits" },
  { lead_type: "app_store", done: 3, total: 9, status: "failed", step: "app owners' sites" },
];

interface Measure {
  events: number;
  frames: number;
  ms: number;
  longest: number;
  over: number;
}

function liveReducer(state: LiveGrid, action: { reset?: LiveGrid; events?: RunEvent[] }) {
  if (action.reset) return action.reset;
  return action.events ? applyEvents(state, action.events) : state;
}

function MumbaiPlan() {
  const presets = useQuery(presetsQuery);
  const mumbai = presets.data?.find((preset) => preset.file === "mumbai-event-vendors.yaml");
  const estimate = useQuery({
    queryKey: ["specimen", "estimate", mumbai?.file],
    enabled: Boolean(mumbai),
    queryFn: () => unwrap(api.POST("/api/v1/estimate", { body: { config: mumbai!.document } })),
    staleTime: Infinity,
  });
  const planUnits = useMemo(() => (estimate.data?.units ?? []).map(fromEstimateUnit), [estimate.data]);
  const [grid, dispatch] = useReducer(liveReducer, undefined, () => liveGrid());
  const [selection, setSelection] = useState<GridSelection>({});
  const [measure, setMeasure] = useState<Measure | null>(null);
  const [replaying, setReplaying] = useState(false);

  useEffect(() => {
    dispatch({ reset: liveGrid(planUnits) });
  }, [planUnits]);

  const doc = mumbai?.document as { geography?: { areas?: { name: string }[] }; lead_types?: { local_business?: { categories?: { name: string }[] } } } | undefined;
  const order = useMemo(
    () => ({
      area: doc?.geography?.areas?.map((a) => a.name) ?? [],
      category: doc?.lead_types?.local_business?.categories?.map((c) => c.name) ?? [],
    }),
    [doc],
  );
  const blocks: GridBlockData[] = useMemo(
    () => [{ leadType: "local_business", title: "Local businesses", descriptor: LB_DESCRIPTOR, units: [...grid.units.values()] }],
    [grid.units],
  );

  const replay = () => {
    const events = simulatedEvents(planUnits);
    dispatch({ reset: liveGrid(planUnits) });
    setReplaying(true);
    const perFrame = Math.ceil(events.length / 120);
    let index = 0;
    let last = performance.now();
    const start = last;
    let frames = 0;
    let longest = 0;
    let over = 0;
    const step = () => {
      const now = performance.now();
      const delta = now - last;
      last = now;
      if (frames > 0) {
        longest = Math.max(longest, delta);
        if (delta > 33.4) over += 1;
      }
      frames += 1;
      dispatch({ events: events.slice(index, index + perFrame) });
      index += perFrame;
      if (index < events.length) requestAnimationFrame(step);
      else
        requestAnimationFrame(() => {
          setMeasure({ events: events.length, frames, ms: performance.now() - start, longest, over });
          setReplaying(false);
        });
    };
    requestAnimationFrame(step);
  };

  if (presets.isError || estimate.isError) {
    return <p role="alert">Couldn't load the Mumbai plan: {(presets.error ?? estimate.error)?.message}</p>;
  }
  if (!estimate.data) return <p className="text-ink-2">Estimating the Mumbai preset (a dry run, no requests)</p>;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Button
          onPress={replay}
          isDisabled={replaying}
          className="min-h-9 rounded-fb bg-navy px-3 text-sm font-semibold text-on-navy outline-none data-[disabled]:opacity-60 data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-navy"
        >
          {replaying ? "Replaying" : "Replay an invented run"}
        </Button>
        <p className="text-[0.8125rem] text-ink-2" aria-live="polite" data-testid="replay-measure">
          {measure
            ? `Replayed ${measure.events} events in ${(measure.ms / 1000).toFixed(2)} s over ${measure.frames} frames. Longest frame ${measure.longest.toFixed(1)} ms; ${measure.over} frames over 33 ms. Measured in this browser.`
            : "The plan is real (POST /estimate on the preset). The replay's states and counts are invented."}
        </p>
      </div>
      <TerritoryGrid
        blocks={blocks}
        place="Mumbai"
        order={order}
        selection={selection}
        onSelectionChange={setSelection}
        sourceLabel={sourceLabel}
        label="Mumbai event vendors plan"
      />
      <p className="mt-2 font-mono text-[0.8125rem] break-words text-ink-2">
        options.areas = {JSON.stringify(selection.areas ?? null)}; options.categories = {JSON.stringify(selection.categories ?? null)}
      </p>
    </>
  );
}

function LeadTypeBlocks() {
  const leadTypes = useQuery(leadTypesQuery);
  if (leadTypes.isError) return <p role="alert">Couldn't load the lead types: {leadTypes.error.message}</p>;
  if (!leadTypes.data) return <p className="text-ink-2">Loading the lead types from the catalog</p>;
  const blocks = leadTypes.data.map((lt) => ({ leadType: lt.key, title: lt.title, descriptor: lt.grid, units: unitsFor(lt.key, lt.grid) }));
  return <TerritoryGrid blocks={blocks} place="Pune" post={Object.fromEntries(SAMPLE_POST.map((p) => [p.lead_type, p]))} label="Every lead type" />;
}

export default function Specimen() {
  return (
    <div className="flex flex-col gap-10">
      <header>
        <h1 className="text-2xl font-semibold">Specimen</h1>
        <p className="mt-1 max-w-prose text-ink-2">
          The visual system of {PRODUCT_NAME} on one page, built from the real tokens and the real grid component, for sign-off. Three
          choices are open: the typeface, the dark palette (with its score fills) and the mark.
        </p>
      </header>

      <Section id="type" title="1. Type" intro="Two candidates, side by side, each with the same text and the same grid.">
        <div className="grid gap-4 xl:grid-cols-2">
          {TYPE_CANDIDATES.map((candidate) => (
            <TypeSample key={candidate.id} candidate={candidate} />
          ))}
        </div>
      </Section>

      <Section
        id="colour"
        title="2. Colour"
        intro="Light is the agreed set. Dark is derived: the accent keeps its hue, lightened so it reads on a dark page. Contrast is computed from the live tokens."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <ThemePanel theme="light" label="Light">
            <TokenTable />
            <ScoreSample />
          </ThemePanel>
          <ThemePanel theme="dark" label="Dark">
            <TokenTable />
            <ScoreSample />
          </ThemePanel>
        </div>
        <h3 className="mt-6 mb-2 text-base font-semibold">Scores in dark mode: choose one</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <ThemePanel theme="dark" label="Option A: the workbook's own fills, dark text">
            <ScoreSample />
          </ThemePanel>
          <ThemePanel theme="dark" scores="deep" label="Option B: deep fills, light text">
            <ScoreSample />
          </ThemePanel>
        </div>
      </Section>

      <Section
        id="states"
        title="3. Cell states"
        intro="Glyph shape and label, never colour alone. Under All, a cell shows the least-finished state, the new count, and a corner mark when a source failed. Specimen data: invented."
      >
        <div className="mb-4">
          <Legend />
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <ThemePanel theme="light" label="Light">
            <GridBlock block={{ leadType: "local_business", title: "Local businesses", descriptor: LB_DESCRIPTOR, units: everyStateUnits() }} place="Pune" sourceLabel={sourceLabel} keyHref={() => "/settings/keys?secret=example"} />
          </ThemePanel>
          <ThemePanel theme="dark" label="Dark">
            <GridBlock block={{ leadType: "local_business", title: "Local businesses", descriptor: LB_DESCRIPTOR, units: everyStateUnits() }} place="Pune" sourceLabel={sourceLabel} keyHref={() => "/settings/keys?secret=example"} />
          </ThemePanel>
        </div>
      </Section>

      <Section
        id="lead-types"
        title="4. Every lead type"
        intro="Each block is laid out by its real descriptor from /catalog/lead-types. The units and progress bands are invented."
      >
        <LeadTypeBlocks />
      </Section>

      <Section
        id="mumbai"
        title="5. The Mumbai preset: 648 units"
        intro="Select whole rows and columns (they map to options.areas and options.categories). Arrow keys move between cells."
      >
        <MumbaiPlan />
      </Section>

      <Section id="mark" title="6. The mark" intro="A 3×3 survey grid with some cells filled, beside the wordmark. Choose one.">
        <div className="grid gap-4 md:grid-cols-3">
          {(Object.keys(MARK_FILLS) as MarkVariant[]).map((variant, i) => (
            <div key={variant} className="flex min-w-0 flex-col gap-2">
              <p className="text-[0.8125rem] font-semibold">
                {String.fromCharCode(65 + i)}. {variant}
              </p>
              {(["light", "dark"] as const).map((theme) => (
                <ThemePanel key={theme} theme={theme} label={theme === "light" ? "Light" : "Dark"}>
                  <div className="flex items-end gap-4">
                    <Mark variant={variant} size={16} />
                    <Mark variant={variant} size={24} />
                    <Mark variant={variant} size={48} />
                  </div>
                  <div className="mt-4">
                    <Wordmark variant={variant} size={28} />
                  </div>
                </ThemePanel>
              ))}
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
