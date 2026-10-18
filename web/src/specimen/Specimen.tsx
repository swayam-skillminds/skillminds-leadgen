import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { Button, ToggleButton } from "react-aria-components";
import { api, unwrap } from "../api/client";
import type { RunEvent } from "../api/events";
import { leadTypesQuery, presetsQuery } from "../api/queries";
import { Annotate, ScribbleArrow } from "../brand/Annotate";
import { LeadTypeIcon } from "../brand/Illustrations";
import { Mark, Wordmark } from "../brand/Mark";
import { PRODUCT_NAME } from "../brand/name";
import { Pip, type PipState } from "../brand/Pip";
import { PipFace, type Mood } from "../brand/PipFace";
import { accentStyle, LEAD_TYPE_ACCENT } from "../grid/accents";
import { GridBlock } from "../grid/GridBlock";
import { Legend } from "../grid/Legend";
import { applyEvents, fromEstimateUnit, liveGrid, type LiveGrid } from "../grid/model";
import { TerritoryGrid } from "../grid/TerritoryGrid";
import type { GridBlockData, GridSelection, PostProgress } from "../grid/types";
import { contrast } from "../lib/contrast";
import { MIDPOINT, sourceLabel } from "../lib/format";
import { Celebration } from "../motion/Celebration";
import { Odometer } from "../motion/Odometer";
import { duration, ease, springs } from "../motion/tokens";
import { SoundSwitch } from "../shell/SoundSwitch";
import { ThemeSwitch } from "../theme/ThemeSwitch";
import { buttonClass } from "../ui/buttons";
import { Container } from "../ui/Page";
import { everyStateUnits, simulatedEvents, unitsFor } from "./samples";

// /specimen: the living style guide (R-1). Built from the real tokens, the real components
// and the real grid; not a screen mockup. Invented data is labelled wherever it shows.

const LB_DESCRIPTOR = {
  axes: 2 as const,
  rows: { label: "Places", fields: ["area" as const], margin: "Whole {place}", option: "areas" as const },
  columns: { label: "Kinds of business", fields: ["category" as const], margin: "All categories", option: "categories" as const },
  switcher: "source" as const,
  post_band: "Finishing touches",
  post_only: false,
};

const SECTIONS = [
  ["palette", "Palette"],
  ["type", "Type"],
  ["shape", "Shape"],
  ["motion", "Motion"],
  ["pip", "Pip"],
  ["mark", "Mark"],
  ["controls", "Controls"],
  ["states", "Map tiles"],
  ["lead-types", "Every lead type"],
  ["mumbai", "648 tiles"],
] as const;

function Section({ id, title, children, intro }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="scroll-mt-24 border-t-2 border-rule pt-10">
      <h2 id={id} className="font-display text-3xl tracking-[-0.025em] font-extrabold">
        {title}
      </h2>
      {intro ? <div className="mt-2 mb-6 max-w-[65ch] text-ink-2">{intro}</div> : <div className="mb-6" />}
      {children}
    </section>
  );
}

/** Invented data on the style guide is labelled like the welcome page's demos. */
function ExampleData({ children, note = "Example data" }: { children: ReactNode; note?: string }) {
  // A label above the block, not over it: nothing on the map (the stamp, a tile) is covered.
  return (
    <div>
      <p className="mb-2 flex justify-end">
        <span className="sticker rotate-2 rounded-sm bg-sunflower px-2 py-0.5 text-xs font-bold text-on-accent">{note}</span>
      </p>
      {children}
    </div>
  );
}

function ThemePanel({ theme, children, label }: { theme: "light" | "dark"; label: string; children: ReactNode }) {
  return (
    <div data-theme={theme} className="min-w-0 rounded-lg border-2 border-rule bg-paper p-5 text-ink">
      <p className="mb-4 text-[0.8125rem] font-semibold text-ink-2">{label}</p>
      {children}
    </div>
  );
}

// ---- Palette -------------------------------------------------------------------------

const TOKENS: [string, string, string | null][] = [
  ["ink", "text, outlines", "paper"],
  ["ink-2", "secondary text", "paper"],
  ["paper", "page", null],
  ["paper-2", "sunken bands", "ink-2"],
  ["surface", "cards, popovers", "ink-2"],
  ["rule", "hairlines, graph paper", null],
  ["rule-strong", "control borders", "paper"],
  ["navy", "the interaction colour", "paper"],
  ["on-navy", "text on navy", "navy"],
  ["score-low", "score fill", "on-score"],
  ["score-mid", "score fill", "on-score"],
  ["score-high", "score fill", "on-score"],
];
const ACCENT_NAMES = ["tangerine", "mint", "sky", "sunflower"] as const;

function useTokenValues(names: string[]) {
  const ref = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!ref.current) return;
    const style = getComputedStyle(ref.current);
    setValues(Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--fb-${name}`).trim()])));
    // The names are a constant list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { ref, values };
}

function TokenTable() {
  const names = [...TOKENS.map(([n]) => n), "on-score", "on-accent", ...ACCENT_NAMES.flatMap((a) => [a, `${a}-soft`, `${a}-deep`])];
  const { ref, values } = useTokenValues(names);
  return (
    <div ref={ref}>
      <ul className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ACCENT_NAMES.map((accent) => (
          <li key={accent} className="flex flex-col gap-1.5">
            <span className="sticker flex h-16 items-end rounded-md p-2 text-xs font-bold text-on-accent" style={{ background: `var(--fb-${accent})` }}>
              {accent}
            </span>
            <span className="flex gap-1">
              <span className="h-5 flex-1 rounded-sm border border-rule" style={{ background: `var(--fb-${accent}-soft)` }} title={`${accent}-soft`} />
              <span className="h-5 flex-1 rounded-sm" style={{ background: `var(--fb-${accent}-deep)` }} title={`${accent}-deep`} />
            </span>
            <span className="font-mono text-[0.75rem] text-ink-2 tabular">
              {values[accent] ? `ink ${contrast(values["on-accent"], values[accent]).toFixed(1)}:1\u2009·\u2009deep ${contrast(values[`${accent}-deep`], values.paper).toFixed(1)}:1` : ""}
            </span>
          </li>
        ))}
      </ul>
      <table className="w-full border-collapse text-[0.8125rem]">
        <thead>
          <tr className="border-b-2 border-rule text-left">
            <th scope="col" className="py-1.5 pr-2 font-semibold">Token</th>
            <th scope="col" className="py-1.5 pr-2 font-semibold">Value</th>
            <th scope="col" className="py-1.5 font-semibold">Contrast</th>
          </tr>
        </thead>
        <tbody>
          {TOKENS.map(([name, use, against]) => (
            <tr key={name} className="border-b border-rule">
              <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                <span className="flex items-center gap-2">
                  <span aria-hidden="true" className="inline-block size-5 shrink-0 rounded-sm border border-rule-strong" style={{ background: `var(--fb-${name})` }} />
                  <span>
                    {name}
                    <span className="block text-xs text-ink-2">{use}</span>
                  </span>
                </span>
              </th>
              <td className="py-1.5 pr-2 font-mono tabular">{values[name] ?? ""}</td>
              <td className="py-1.5 font-mono tabular">
                {against && values[name] && values[against] ? `${contrast(values[name], values[against]).toFixed(2)}:1 vs ${against}` : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---- Motion --------------------------------------------------------------------------

function MotionRow({ name, detail, transition }: { name: string; detail: string; transition: object }) {
  const [round, setRound] = useState(0);
  return (
    <li className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 border-b border-rule py-2.5 sm:grid-cols-[9rem_1fr_auto] sm:gap-4">
      <span>
        <span className="font-semibold">{name}</span>
        <span className="block font-mono text-xs text-ink-2">{detail}</span>
      </span>
      <span className="relative h-9 overflow-hidden rounded-pill bg-paper-2">
        {/* A carrier as wide as the track, minus the ball, moved by percent: the ball ends at the far end at any width. */}
        <span className="absolute inset-y-0 left-1 w-[calc(100%-2.5rem)]">
          <motion.span
            key={round}
            className="absolute inset-0"
            initial={{ x: "0%" }}
            animate={{ x: round ? "100%" : "0%" }}
            transition={transition}
          >
            <span className="sticker absolute top-1 left-0 block size-7 rounded-pill bg-tangerine" style={accentStyle("tangerine")} />
          </motion.span>
        </span>
      </span>
      <Button onPress={() => setRound((n) => n + 1)} className={buttonClass("secondary", "md", "min-h-9 px-4 text-sm")} aria-label={`Replay ${name}`}>
        Replay
      </Button>
    </li>
  );
}

// ---- The 648-tile replay -------------------------------------------------------------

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
  const [finished, setFinished] = useState(false);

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
    setFinished(false);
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
          setFinished(true);
        });
    };
    requestAnimationFrame(step);
  };

  if (presets.isError || estimate.isError) {
    return <p role="alert">Couldn’t load the Mumbai plan: {(presets.error ?? estimate.error)?.message}</p>;
  }
  if (!estimate.data) {
    return (
      <div className="flex items-center gap-3 text-ink-2">
        <Pip state="thinking" size={56} />
        <p>Estimating the Mumbai preset (a dry run, no requests)…</p>
      </div>
    );
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button onPress={replay} isDisabled={replaying} className={buttonClass("primary")}>
          {replaying ? "Replaying…" : "Replay an invented run"}
        </Button>
        <span className={["rounded-pill", finished ? "fb-glow" : ""].join(" ")}>
          <Button isDisabled={!finished} className={buttonClass("secondary")}>
            Download workbook (example)
          </Button>
        </span>
        <p className="text-[0.8125rem] text-ink-2" aria-live="polite" data-testid="replay-measure">
          {measure
            ? `Replayed ${measure.events} events in ${(measure.ms / 1000).toFixed(2)} s over ${measure.frames} frames. Longest frame ${measure.longest.toFixed(1)} ms; ${measure.over} frames over 33 ms. Measured in this browser.`
            : "The plan is real (POST /estimate on the preset). The replay’s states and counts are invented."}
        </p>
      </div>
      <ExampleData note="Real plan, invented run">
      <TerritoryGrid
        blocks={blocks}
        place="Mumbai"
        order={order}
        selection={selection}
        onSelectionChange={setSelection}
        sourceLabel={sourceLabel}
        label="Mumbai event vendors plan"
        activity
        celebrate={finished}
      />
      </ExampleData>
      <p className="mt-3 font-mono text-[0.8125rem] break-words text-ink-2">
        options.areas = {JSON.stringify(selection.areas ?? null)}; options.categories = {JSON.stringify(selection.categories ?? null)}
      </p>
    </>
  );
}

const SAMPLE_POST: PostProgress[] = [
  { lead_type: "local_business", done: 140, total: 310, status: "running", step: "website enrichment" },
  { lead_type: "hiring", done: 12, total: null, status: "running", step: "careers pages" },
  { lead_type: "tech_stack", done: 0, total: 0, status: "skipped", step: "the time budget ran out" },
  { lead_type: "digital_audit", done: 25, total: 25, status: "done", step: "site audits" },
  { lead_type: "app_store", done: 3, total: 9, status: "failed", step: "app owners’ sites" },
];

function LeadTypeBlocks() {
  const leadTypes = useQuery(leadTypesQuery);
  if (leadTypes.isError) return <p role="alert">Couldn’t load the lead types: {leadTypes.error.message}</p>;
  if (!leadTypes.data) return <p className="text-ink-2">Loading the lead types from the catalog…</p>;
  const blocks = leadTypes.data.map((lt) => ({ leadType: lt.key, title: lt.title, descriptor: lt.grid, units: unitsFor(lt.key, lt.grid) }));
  return (
    <ExampleData>
      <TerritoryGrid blocks={blocks} place="Pune" post={Object.fromEntries(SAMPLE_POST.map((p) => [p.lead_type, p]))} label="Every lead type" />
    </ExampleData>
  );
}

const RADII = { tile: "rounded-tile", sm: "rounded-sm", md: "rounded-md", lg: "rounded-lg", xl: "rounded-xl", pill: "rounded-pill" };
const SHADOWS = { sm: "shadow-sm", md: "shadow-md", lift: "shadow-lift" };

const PIP_STATES: { state: PipState; where: string }[] = [
  { state: "idle", where: "welcome, empty Home, placeholders" },
  { state: "thinking", where: "estimates, loading, while you type" },
  { state: "exploring", where: "a search in progress" },
  { state: "celebrating", where: "a finished search" },
  { state: "oops", where: "errors, blocked sources, 404" },
];

const MOODS: { mood: Mood; label: string }[] = [
  { mood: "ok", label: "all ok" },
  { mood: "attention", label: "problems" },
  { mood: "down", label: "down" },
  { mood: "checking", label: "checking" },
];

function Controls() {
  const states = [
    ["default", {}],
    ["hover", { "data-hovered": "" }],
    ["pressed", { "data-pressed": "" }],
    ["focus", { "data-focus-visible": "" }],
    ["disabled", { "data-disabled": "", "aria-disabled": true }],
  ] as const;
  return (
    <div className="flex flex-col gap-6">
      {(["primary", "secondary", "quiet"] as const).map((variant) => (
        <div key={variant}>
          <p className="mb-2 text-[0.8125rem] font-semibold text-ink-2">{variant}</p>
          <div className="flex flex-wrap items-center gap-3">
            {states.map(([label, attrs]) => (
              <span key={label} className={buttonClass(variant)} {...attrs}>
                {label}
              </span>
            ))}
            <span className={buttonClass(variant, "lg")}>large</span>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <ThemeSwitch showLabels />
        <SoundSwitch showLabel />
        <ToggleButton defaultSelected className="press min-h-8 rounded-pill border-2 border-rule-strong bg-surface px-3 text-[0.8125rem] font-semibold data-[selected]:border-navy data-[selected]:bg-navy data-[selected]:text-on-navy">
          Chip (selected)
        </ToggleButton>
        <ToggleButton className="press min-h-8 rounded-pill border-2 border-rule-strong bg-surface px-3 text-[0.8125rem] font-semibold data-[selected]:border-navy data-[selected]:bg-navy data-[selected]:text-on-navy">
          Chip
        </ToggleButton>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        <div className="rounded-lg border-2 border-rule bg-surface p-5 shadow-sm">
          <p className="font-display text-lg font-bold">Card</p>
          <p className="text-ink-2">Surface, a hairline, a soft shadow. Data cards.</p>
        </div>
        <div className="sticker rounded-lg bg-surface p-5" style={{ ...accentStyle("mint"), rotate: "-1.5deg" }}>
          <p className="font-display text-lg font-bold">Sticker</p>
          <p className="text-ink-2">Ink outline, a little rotation. Illustrated cards only.</p>
        </div>
        <div className="relative rounded-xl border-[3px] border-ink bg-surface p-5 shadow-lift">
          <p className="font-display text-lg font-bold">Speech bubble</p>
          <p className="text-ink-2">Pip’s lines and the brief input.</p>
        </div>
      </div>
    </div>
  );
}

export default function Specimen() {
  const [pipRound, setPipRound] = useState(0);
  const [annotRound, setAnnotRound] = useState(0);
  const [stamp, setStamp] = useState(0);
  const [count, setCount] = useState(37);
  return (
    <Container className="flex flex-col gap-12 py-12">
      <header>
        <h1 className="font-display text-display font-extrabold tracking-[-0.035em]">
          Style <Annotate kind="underline">guide</Annotate>
        </h1>
        <p className="mt-4 max-w-[60ch] text-lg text-ink-2">
          {PRODUCT_NAME}’s visual system on one page, built from the real tokens, components and map. The direction is written up in
          docs/ui-design-direction.md.
        </p>
        <nav aria-label="Style guide sections" className="mt-6 flex flex-wrap gap-2">
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="press rounded-pill border-2 border-rule-strong bg-surface px-3 py-1.5 text-sm font-semibold hover:border-ink">
              {label}
            </a>
          ))}
        </nav>
      </header>

      <Section id="palette" title="Palette" intro="Navy is the only interaction colour. The four accents are fills with ink on them; text in an accent hue uses its deep shade. Contrast is computed from the live tokens.">
        <div className="grid gap-5 lg:grid-cols-2">
          <ThemePanel theme="light" label="Day">
            <TokenTable />
          </ThemePanel>
          <ThemePanel theme="dark" label="Night">
            <TokenTable />
          </ThemePanel>
        </div>
      </Section>

      <Section id="type" title="Type" intro="Bricolage Grotesque for headlines and big numbers; Atkinson Hyperlegible Next for reading; Atkinson Hyperlegible Mono for figures.">
        <div className="flex flex-col gap-4">
          <p className="font-display text-display font-extrabold tracking-[-0.035em]">Display, 800</p>
          <p className="font-display text-[clamp(2.25rem,3vw+1.25rem,3.75rem)] tracking-[-0.03em] leading-[1.02] font-extrabold">Section heading</p>
          <p className="font-display text-3xl tracking-[-0.025em] font-extrabold">Block heading</p>
          <p className="font-display text-xl font-bold">Card heading</p>
          <p className="max-w-[65ch] text-xl text-ink-2">Lead: Kothrud and Baner gave most of the new finds. Google Maps blocked us twice, so two tiles pick up again on resume.</p>
          <p className="max-w-[65ch]">Body: plain English, short sentences, second person. Every number on screen comes from the API.</p>
          <p className="text-[0.8125rem] text-ink-2">Small: secondary detail and labels.</p>
          <p className="font-mono text-sm tabular">{["1,00,000", "₹4,25,000", "$100,000", "0123456789", "Il1 O0 rn m"].join(MIDPOINT)}</p>
          <p>
            Shree Ganesh Caterers{MIDPOINT}<span lang="hi">शर्मा कैटरर्स</span>{MIDPOINT}<span lang="ar" dir="rtl">مطعم الريان</span>
          </p>
          <p className="flex items-baseline gap-3">
            <Odometer value={count} className="font-display text-5xl tracking-[-0.025em] leading-none font-extrabold" />
            <span className="text-ink-2">an odometer (example number)</span>
            <Button onPress={() => setCount((n) => n + 7)} className={buttonClass("secondary", "md", "min-h-9 px-4 text-sm")}>
              Add 7
            </Button>
          </p>
        </div>
      </Section>

      <Section id="shape" title="Shape and depth" intro="Soft radii, offset shadows tinted from ink, stickers with an ink outline.">
        <div className="flex flex-wrap items-end gap-5">
          {Object.entries(RADII).map(([r, cls]) => (
            <div key={r} className="flex flex-col items-center gap-2">
              <span className={`block size-20 border-2 border-ink bg-sky-soft ${cls}`} />
              <span className="font-mono text-xs">{r}</span>
            </div>
          ))}
          {Object.entries(SHADOWS).map(([s, cls]) => (
            <div key={s} className="flex flex-col items-center gap-2">
              <span className={`block size-20 rounded-lg bg-surface ${cls}`} />
              <span className="font-mono text-xs">shadow-{s}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section id="motion" title="Motion" intro="One system: durations and easings (CSS and Motion share them), springs for Motion components. Reduced motion turns travel into fades.">
        <ul>
          {Object.entries(duration).map(([name, seconds]) => (
            <MotionRow key={name} name={name} detail={`${Math.round(seconds * 1000)} ms, enter`} transition={{ duration: seconds, ease: ease.enter }} />
          ))}
          {Object.entries(springs).map(([name, spring]) => (
            <MotionRow key={name} name={`spring ${name}`} detail={`${spring.stiffness} / ${spring.damping}`} transition={spring} />
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-6">
          <div className="relative flex h-24 w-56 items-center justify-center rounded-lg border-2 border-rule bg-surface">
            {stamp > 0 ? <Celebration key={stamp} play /> : <span className="text-sm text-ink-2">The stamp lands here</span>}
          </div>
          <Button onPress={() => setStamp((n) => n + 1)} className={buttonClass("secondary")}>
            Play the celebration
          </Button>
          <span className="rounded-pill fb-glow" key={`glow-${stamp}`}>
            <span className={buttonClass("primary")}>Workbook glow</span>
          </span>
        </div>
      </Section>

      <Section id="pip" title="Pip, the expedition guide" intro="Five states. Pip never sits on top of data and never speaks for a number.">
        <div className="mb-4">
          <Button onPress={() => setPipRound((n) => n + 1)} className={buttonClass("secondary")}>
            Replay Pip
          </Button>
        </div>
        <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
          {PIP_STATES.map(({ state, where }) => (
            <li key={`${state}-${pipRound}`} className="flex flex-col items-center gap-2 rounded-lg border-2 border-rule bg-surface p-4 text-center">
              <Pip state={state} size={120} />
              <span className="font-display text-lg font-bold">{state}</span>
              <span className="text-[0.8125rem] text-ink-2">{where}</span>
            </li>
          ))}
        </ul>
        <ul className="mt-6 flex flex-wrap gap-5">
          {MOODS.map(({ mood, label }) => (
            <li key={mood} className="flex items-center gap-2 text-sm">
              <PipFace mood={mood} size={32} /> system {label}
            </li>
          ))}
        </ul>
      </Section>

      <Section id="mark" title="Mark and annotations" intro="The 3×3 survey grid as a sticker: the expedition’s route in the four accents. One hand-drawn annotation per view.">
        <div className="grid gap-5 md:grid-cols-2">
          {(["light", "dark"] as const).map((theme) => (
            <ThemePanel key={theme} theme={theme} label={theme === "light" ? "Day" : "Night"}>
              <div className="flex flex-wrap items-end gap-5">
                <Mark size={16} />
                <Mark size={24} />
                <Mark size={48} />
                <Wordmark size={36} />
              </div>
            </ThemePanel>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-8" key={annotRound}>
          <p className="font-display text-4xl tracking-[-0.025em] font-extrabold">
            Find your next <Annotate delay={0.1}>customers</Annotate>
          </p>
          <p className="font-display text-4xl tracking-[-0.025em] font-extrabold">
            the <Annotate kind="underline" delay={0.1}>one thing</Annotate>
          </p>
          <ScribbleArrow className="h-20 w-28" />
          <Button onPress={() => setAnnotRound((n) => n + 1)} className={buttonClass("secondary")}>
            Replay annotations
          </Button>
        </div>
        <ul className="mt-8 flex flex-wrap gap-4">
          {Object.keys(LEAD_TYPE_ACCENT).map((kind) => (
            <li key={kind} className="flex flex-col items-center gap-1 text-xs">
              <span className="flex size-16 items-center justify-center rounded-md bg-paper-2">
                <LeadTypeIcon kind={kind} size={44} />
              </span>
              {kind}
            </li>
          ))}
        </ul>
      </Section>

      <Section id="controls" title="Controls and cards" intro="Every button in every state (forced here for review), the switches, chips and the three container shapes.">
        <Controls />
      </Section>

      <Section id="states" title="Map tiles" intro="Glyph shape and label, never colour alone; the fill only adds. Under All, a tile shows the least-finished state, the new count, and a corner mark when a source failed. Invented data.">
        <div className="mb-5">
          <Legend />
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          {(["light", "dark"] as const).map((theme) => (
            <ThemePanel key={theme} theme={theme} label={theme === "light" ? "Day, example data" : "Night, example data"}>
              <GridBlock block={{ leadType: "local_business", title: "Local businesses", descriptor: LB_DESCRIPTOR, units: everyStateUnits() }} place="Pune" sourceLabel={sourceLabel} keyHref={() => "/settings/keys?secret=example"} />
            </ThemePanel>
          ))}
        </div>
      </Section>

      <Section id="lead-types" title="Every lead type" intro="Each block is laid out by its real descriptor from /catalog/lead-types, in its lead type’s accent. The units and progress bands are invented.">
        <LeadTypeBlocks />
      </Section>

      <Section id="mumbai" title="The Mumbai preset: 648 tiles" intro="The real plan. Select whole rows and columns (they map to options.areas and options.categories); arrow keys move between tiles. The replay measures its own frames and ends with the celebration.">
        <MumbaiPlan />
      </Section>
    </Container>
  );
}
