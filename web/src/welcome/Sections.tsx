import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { leadTypesQuery } from "../api/queries";
import { LeadTypeIcon, WorkbookArt } from "../brand/Illustrations";
import { Pip } from "../brand/Pip";
import { accentOf, accentStyle } from "../grid/accents";
import { GridBlock } from "../grid/GridBlock";
import type { CellState } from "../grid/states";
import { DrawnTick } from "../motion/Tick";
import { duration, ease } from "../motion/tokens";
import { buttonClass } from "../ui/buttons";
import { Container } from "../ui/Page";
import { DEMO_DESCRIPTOR, demoSteps, demoUnits } from "./demo";
import { FRIENDLY } from "./friendly";

// The welcome page below its first viewport (the story, what Pip finds, the promises, the
// close): its own chunk, loaded after the first paint, so the hero shows sooner.
/** One stop on the expedition's route: a tile on the dotted line, then the words and the art
 * side by side. The three stops share one layout down a single route (no zig-zag). */
function Beat({ step, title, children, art }: { step: number; title: string; children: ReactNode; art: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <li className="relative grid gap-8 pl-14 sm:pl-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-14">
      {/* The stop's tile on the route, numbered (the order matters). */}
      <span
        aria-hidden="true"
        className="sticker absolute top-1 left-0 flex size-11 items-center justify-center rounded-tile bg-tangerine font-display text-xl font-bold text-on-accent sm:left-3"
        style={{ rotate: `${[-4, 3, -2][step - 1]}deg` }}
      >
        {step}
      </span>
      <div className="min-w-0">
        <h3 className="font-display text-[clamp(1.75rem,2vw+1rem,2.5rem)] leading-tight font-bold tracking-[-0.015em]">
          <span className="sr-only">Step {step}: </span>
          {title}
        </h3>
        <p className="mt-3 max-w-[44ch] text-lg text-ink-2">{children}</p>
      </div>
      {/* The art is the one thing that moves in: a short rise as it scrolls into view, once. */}
      <motion.div
        className="min-w-0"
        initial={reduce ? false : { opacity: 0, y: 32 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-10% 0px" }}
        transition={{ duration: duration.story, ease: ease.enter }}
      >
        {art}
      </motion.div>
    </li>
  );
}

/** Beat 1's art: Pip thinking while an example sentence types itself into a bubble. */
function TellArt() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-20% 0px" });
  const reduce = useReducedMotion();
  const sentence = "Wedding caterers in Pune";
  const [length, setLength] = useState(reduce ? sentence.length : 0);
  useEffect(() => {
    if (!inView || reduce) return;
    const id = setInterval(() => setLength((n) => (n >= sentence.length ? n : n + 1)), 70);
    return () => clearInterval(id);
  }, [inView, reduce]);
  return (
    <div ref={ref} aria-hidden="true" className="flex items-end justify-center gap-4">
      <Pip state={length >= sentence.length ? "idle" : "thinking"} size={130} />
      <div className="relative mb-16 rounded-xl border-[3px] border-ink bg-surface px-5 py-4 shadow-lift">
        <span className="font-display text-2xl font-bold">
          {sentence.slice(0, length)}
          <span className="ml-0.5 inline-block h-[1em] w-[3px] translate-y-1 bg-tangerine-deep" />
        </span>
        <span className="absolute -top-3 -right-2 rotate-6 rounded-sm bg-sunflower px-2 py-0.5 text-xs font-bold text-on-accent sticker">Example</span>
      </div>
    </div>
  );
}

/** Beat 2's art: the real grid component exploring an example map, once. */
function ExploreArt() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-20% 0px" });
  const reduce = useReducedMotion();
  const steps = useMemo(() => demoSteps(), []);
  const [played, setPlayed] = useState(reduce ? steps.length : 0);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!inView || reduce) return;
    const id = setInterval(() => setPlayed((n) => (n >= steps.length ? n : n + 1)), 170);
    return () => clearInterval(id);
  }, [inView, reduce, steps.length, round]);

  const units = useMemo(() => {
    const states = new Map<string, CellState>();
    for (const step of steps.slice(0, played)) states.set(step.key, step.state);
    return demoUnits().map((unit) => ({ ...unit, state: states.get(unit.key) ?? unit.state }));
  }, [steps, played]);
  const finished = played >= steps.length;

  return (
    <div ref={ref} className="relative">
      {/* Illustration: inert, so its tiles never take focus or reach screen readers. */}
      <div inert aria-hidden="true">
        <GridBlock block={{ leadType: "local_business", title: "Local businesses", descriptor: DEMO_DESCRIPTOR, units }} counts={false} />
      </div>
      <span aria-hidden="true" className="absolute -top-3 -right-2 rotate-6 rounded-sm bg-sunflower px-2 py-0.5 text-xs font-bold text-on-accent sticker">
        Example
      </span>
      <div className="mt-3 flex items-center gap-3">
        <Pip state={finished ? "celebrating" : played > 0 ? "exploring" : "idle"} size={64} />
        <p className="text-ink-2" aria-live="polite">
          {finished ? "Explored. Every tile is a place and a kind of business." : "Pip is exploring the example map"}
        </p>
        {finished && !reduce ? (
          <button
            type="button"
            className={buttonClass("quiet", "md", "ml-auto")}
            onClick={() => {
              setPlayed(0);
              setRound((n) => n + 1);
            }}
          >
            Watch again
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function Story() {
  return (
    <section aria-labelledby="story-title" className="border-b-2 border-rule py-20 lg:py-28">
      <Container>
        <h2 id="story-title" className="max-w-3xl font-display text-[clamp(2.25rem,3vw+1.25rem,3.75rem)] leading-[1.04] font-bold tracking-[-0.02em]">
          How an expedition works
        </h2>
        {/* One dotted route runs down the page through the three stops. */}
        <ol className="relative mt-14 flex flex-col gap-20 lg:gap-24">
          <span aria-hidden="true" className="fb-route absolute top-6 bottom-6 left-[1.3rem] w-1 sm:left-[2.05rem]" />
          <Beat step={1} title="Tell us who" art={<TellArt />}>
            Describe the businesses you want in a sentence, or start from a ready-made search. Pick the places to explore and how
            long to spend.
          </Beat>
          <Beat step={2} title="We explore the map" art={<ExploreArt />}>
            Pip checks each place for each kind of business on maps, local directories and public registers, slowly and politely.
            You watch the map fill in, tile by tile.
          </Beat>
          <Beat step={3} title="Get your workbook" art={<WorkbookArt />}>
            Every find becomes one tidy record per business, scored and sorted. Download a spreadsheet, CSV or JSON, or send it
            straight to Google Sheets.
          </Beat>
        </ol>
      </Container>
    </section>
  );
}

/** One entry in the map's legend: the lead type's tile (its colour on the map, with its
 * icon) and what it finds, in plain words. */
function LegendEntry({ kind, title, line }: { kind: string; title: string; line: string }) {
  return (
    <li className="group flex items-start gap-4 py-4" style={accentStyle(accentOf(kind))}>
      <span className="sticker flex size-14 shrink-0 items-center justify-center rounded-tile bg-accent-soft transition-transform duration-(--fb-dur-normal) ease-(--fb-ease-spring) group-hover:-rotate-3">
        <LeadTypeIcon kind={kind} size={40} />
      </span>
      <span className="min-w-0">
        <span className="block font-display text-lg leading-snug font-bold">{title}</span>
        <span className="mt-0.5 block text-ink-2">{line}</span>
      </span>
    </li>
  );
}

export function Finds() {
  const leadTypes = useQuery(leadTypesQuery);
  // The catalog's own list when it answers; the known lead types while it loads or fails.
  const kinds = leadTypes.data
    ? leadTypes.data.map((lt) => ({ kind: lt.key, ...(FRIENDLY[lt.key] ?? { title: lt.title, line: lt.description }) }))
    : Object.entries(FRIENDLY).map(([kind, copy]) => ({ kind, ...copy }));
  return (
    <section aria-labelledby="finds-title" className="border-b-2 border-rule py-20 lg:py-28">
      <Container className="grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-28">
            <h2 id="finds-title" className="font-display text-[clamp(2.25rem,3vw+1.25rem,3.75rem)] leading-[1.04] font-bold tracking-[-0.02em]">
              What Pip can find
            </h2>
            <p className="mt-4 max-w-[36ch] text-lg text-ink-2">Mix and match in one search. Each kind of find gets its own colour on the map, and this is its legend.</p>
            <Pip state="exploring" size={120} className="mt-8 max-lg:hidden" />
          </div>
        </div>
        {/* The map's legend on a ruled page: two columns, a hairline between entries. */}
        <ul className="grid rounded-lg border-2 border-rule bg-surface px-5 sm:grid-cols-2 sm:gap-x-10 sm:px-8 lg:col-span-8 [&>li]:border-b [&>li]:border-rule">
          {kinds.map((item) => (
            <LegendEntry key={item.kind} {...item} />
          ))}
        </ul>
      </Container>
    </section>
  );
}

/** A tick that draws itself when it scrolls into view (once). */
function TickInView() {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-15% 0px" });
  const reduce = useReducedMotion();
  return (
    <span ref={ref} className="mt-1 inline-flex size-7 shrink-0 text-mint-deep">
      {inView || reduce ? <DrawnTick size={28} /> : null}
    </span>
  );
}

export function Trust() {
  const notes = [
    { title: "Free public sources only", line: "Maps, directories, registers and job boards anyone can open. No paid data, no scraped logins." },
    { title: "Polite by design", line: "Slow, spaced-out requests that respect each site’s rules, so nobody gets hammered." },
    { title: "Your keys stay with you", line: "API keys live in your own keychain. They never leave your machine and never show on screen." },
  ];
  return (
    <section aria-labelledby="trust-title" className="border-b-2 border-rule bg-paper-2 py-20">
      <Container className="grid gap-10 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5">
          <div className="flex items-end gap-4">
            <Pip state="idle" size={104} className="shrink-0 max-sm:hidden" />
            <div className="relative mb-6 rounded-xl border-[3px] border-ink bg-surface px-5 py-3 shadow-md">
              <h2 id="trust-title" className="font-display text-[clamp(1.75rem,2vw+1rem,2.75rem)] leading-tight font-bold tracking-[-0.015em]">
                Honest by default
              </h2>
            </div>
          </div>
          <p className="mt-4">
            <Link to="/sources" className={buttonClass("quiet")}>
              See every source we use
            </Link>
          </p>
        </div>
        {/* The promises, stacked like lines in the notebook, each ticked off as it scrolls in. */}
        <ul className="grid divide-y-2 divide-rule border-y-2 border-rule lg:col-span-7">
          {notes.map((note) => (
            <li key={note.title} className="flex gap-4 py-5">
              <TickInView />
              <div>
                <h3 className="font-display text-xl font-bold">{note.title}</h3>
                <p className="mt-1 max-w-[52ch] text-ink-2">{note.line}</p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

export function Close({ onLeave }: { onLeave: () => void }) {
  return (
    <section aria-labelledby="close-title" className="py-20 lg:py-28">
      <Container className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <h2 id="close-title" className="max-w-[16ch] font-display text-[clamp(2.25rem,3vw+1.25rem,3.75rem)] leading-[1.04] font-bold tracking-[-0.02em]">
            Where should Pip look first?
          </h2>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link to="/new" onClick={onLeave} className={buttonClass("primary", "lg")}>
              Start a search
            </Link>
            <Link to="/new" hash="ready-made" onClick={onLeave} className={buttonClass("secondary", "lg")}>
              Try a ready-made search
            </Link>
          </div>
        </div>
        <Pip state="exploring" size={160} className="justify-self-center max-md:hidden" />
      </Container>
    </section>
  );
}
