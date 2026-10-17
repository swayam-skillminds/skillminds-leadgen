import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { motion, useInView, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { leadTypesQuery } from "../api/queries";
import { Annotate, ScribbleArrow } from "../brand/Annotate";
import { LeadTypeIcon, WorkbookArt } from "../brand/Illustrations";
import { PRODUCT_NAME } from "../brand/name";
import { Pip, type PipState } from "../brand/Pip";
import { accentOf, accentStyle } from "../grid/accents";
import { GridBlock } from "../grid/GridBlock";
import type { CellState } from "../grid/states";
import { duration, ease, springs } from "../motion/tokens";
import { BriefInput } from "../ui/BriefInput";
import { buttonClass } from "../ui/buttons";
import { Container } from "../ui/Page";
import { DEMO_DESCRIPTOR, demoSteps, demoUnits } from "./demo";

// The welcome page (UI-REDESIGN-PROMPT A.7): the front door for a first-time visitor and
// always at /welcome. Persuade mode: the notebook world carries the page. Every number on
// it is real or absent; the example map and workbook carry none and say "Example".
export const WELCOMED_KEY = "fieldbook.welcomed";

export function hasBeenWelcomed(): boolean {
  try {
    return localStorage.getItem(WELCOMED_KEY) === "yes";
  } catch {
    return false;
  }
}

export function markWelcomed() {
  try {
    localStorage.setItem(WELCOMED_KEY, "yes");
  } catch {
    // a private window: the tour shows again next time, which is harmless
  }
}

// What each lead type finds, in plain English (copy, not data: the list itself comes from
// the catalog when it answers).
const FRIENDLY: Record<string, { title: string; line: string }> = {
  local_business: { title: "Local businesses", line: "Shops, clinics, caterers and venues in the places you choose." },
  hiring: { title: "Businesses hiring developers", line: "Companies with open tech jobs on their careers pages and job boards." },
  funding_news: { title: "Companies in the news", line: "Fresh funding, launches, expansions and new leaders." },
  decision_makers: { title: "The people in charge", line: "Founders and directors from team pages and public registers." },
  digital_audit: { title: "Websites that need help", line: "Slow, insecure or outdated sites, with what is wrong on each." },
  tenders: { title: "Public tenders", line: "Government buyers asking for IT work, with their deadlines." },
  registrations: { title: "Brand-new companies", line: "Businesses that just registered, straight from public registers." },
  tech_stack: { title: "Sites on old technology", line: "Businesses whose websites run outdated or specific software." },
  app_store: { title: "Apps that need love", line: "Apps with low ratings or no recent updates, and who makes them." },
};

function Hero({ onLeave }: { onLeave: () => void }) {
  const [pose, setPose] = useState<PipState>("idle");
  return (
    <section aria-labelledby="hero-title" className="graph-paper relative overflow-hidden border-b-2 border-rule">
      <Container className="grid items-center gap-x-6 gap-y-8 pt-12 pb-16 lg:grid-cols-12 lg:pt-20 lg:pb-24">
        <div className="relative lg:col-span-7">
          <Pip state={pose} size={92} className="absolute -top-6 right-0 lg:hidden" />
          <h1 id="hero-title" className="font-display text-display font-extrabold tracking-[-0.035em] max-lg:pr-24">
            Find your next <Annotate>customers</Annotate>
          </h1>
          <p className="mt-6 max-w-[46ch] text-xl text-ink-2">
            Tell {PRODUCT_NAME} who you’re looking for. It explores free public maps, directories and registers, then hands you
            a workbook full of businesses to contact.
          </p>
          <div className="mt-8 max-w-2xl">
            <BriefInput
              onActivity={(typing) => setPose(typing ? "thinking" : "idle")}
              onSubmitted={() => {
                setPose("exploring");
                onLeave();
              }}
            />
          </div>
        </div>
        <div className="relative hidden lg:col-span-5 lg:block" aria-hidden="true">
          <div className="relative mx-auto flex w-fit flex-col items-center">
            <span className="absolute top-40 -left-28 rotate-[-8deg] font-display text-2xl font-bold text-tangerine-deep">start here</span>
            <ScribbleArrow className="absolute top-52 -left-36 h-24 w-36" />
            <Pip state={pose} size={270} />
            <div className="-mt-6 flex gap-2">
              {(["tangerine", "mint", "sky"] as const).map((accent, i) => (
                <span
                  key={accent}
                  className="sticker block size-16 rounded-md"
                  style={{ ...accentStyle(accent), background: `var(--fb-${accent})`, transform: `rotate(${[-6, 3, -2][i]}deg) translateY(${[4, 0, 6][i]}px)` }}
                />
              ))}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

function Beat({ step, title, children, art, flip = false }: { step: number; title: string; children: ReactNode; art: ReactNode; flip?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
      <div className={`min-w-0 ${flip ? "lg:order-2" : ""}`}>
        <p className="mb-3 inline-flex items-center gap-2 font-display text-lg font-bold text-tangerine-deep">
          <span className="sticker flex size-9 items-center justify-center rounded-pill bg-tangerine text-on-accent" aria-hidden="true">
            {step}
          </span>
          <span className="sr-only">Step {step}</span>
        </p>
        <h3 className="font-display text-[clamp(1.75rem,2vw+1rem,2.5rem)] tracking-[-0.03em] leading-tight font-extrabold">{title}</h3>
        <p className="mt-3 max-w-[48ch] text-lg text-ink-2">{children}</p>
      </div>
      {/* The art is the one thing that moves in: a short rise as it scrolls into view, once. */}
      <motion.div
        className={`min-w-0 ${flip ? "lg:order-1" : ""}`}
        initial={reduce ? false : { opacity: 0, y: 32, rotate: flip ? -1.5 : 1.5 }}
        whileInView={{ opacity: 1, y: 0, rotate: 0 }}
        viewport={{ once: true, margin: "-10% 0px" }}
        transition={{ duration: duration.story, ease: ease.enter }}
      >
        {art}
      </motion.div>
    </div>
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

function Story() {
  return (
    <section aria-labelledby="story-title" className="border-b-2 border-rule bg-paper py-20 lg:py-28">
      <Container>
        <h2 id="story-title" className="max-w-3xl font-display text-[clamp(2.25rem,3vw+1.25rem,3.75rem)] tracking-[-0.03em] leading-[1.02] font-extrabold">
          How an expedition works
        </h2>
        <div className="mt-14 flex flex-col gap-20 lg:gap-28">
          <Beat step={1} title="Tell us who" art={<TellArt />}>
            Describe the businesses you want in a sentence, or start from a ready-made search. Pick the places to explore and how
            long to spend.
          </Beat>
          <Beat step={2} title="We explore the map" art={<ExploreArt />} flip>
            Pip checks each place for each kind of business on maps, local directories and public registers, slowly and politely.
            You watch the map fill in, tile by tile.
          </Beat>
          <Beat step={3} title="Get your workbook" art={<WorkbookArt />}>
            Every find becomes one tidy record per business, scored and sorted. Download a spreadsheet, CSV or JSON, or send it
            straight to Google Sheets.
          </Beat>
        </div>
      </Container>
    </section>
  );
}

/** A sticker that tilts towards the pointer (The Web Can Do What!?). Decorative motion:
 * pointer only, never on keyboard focus, and none under reduced motion. */
function TiltSticker({ kind, title, line, index }: { kind: string; title: string; line: string; index: number }) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const rotateY = useSpring(useTransform(x, [0, 1], [-9, 9]), springs.gentle);
  const rotateX = useSpring(useTransform(y, [0, 1], [8, -8]), springs.gentle);
  const accent = accentOf(kind);
  const rest = [-2.5, 1.5, -1, 2, -1.5, 1, -2, 2.5, -1][index % 9];
  return (
    <motion.li
      className="sticker rounded-lg bg-surface p-5 [transform-style:preserve-3d] hover:z-10"
      style={{ ...accentStyle(accent), rotate: rest, rotateX: reduce ? 0 : rotateX, rotateY: reduce ? 0 : rotateY, transformPerspective: 800 }}
      onPointerMove={(event) => {
        if (reduce || event.pointerType !== "mouse") return;
        const box = event.currentTarget.getBoundingClientRect();
        x.set((event.clientX - box.left) / box.width);
        y.set((event.clientY - box.top) / box.height);
      }}
      onPointerLeave={() => {
        x.set(0.5);
        y.set(0.5);
      }}
      whileHover={reduce ? undefined : { scale: 1.03, rotate: 0 }}
      transition={springs.gentle}
    >
      <span className="mb-4 flex size-16 items-center justify-center rounded-md bg-accent-soft">
        <LeadTypeIcon kind={kind} size={44} />
      </span>
      <h3 className="font-display text-xl font-bold">{title}</h3>
      <p className="mt-1.5 text-ink-2">{line}</p>
    </motion.li>
  );
}

function Finds() {
  const leadTypes = useQuery(leadTypesQuery);
  // The catalog's own list when it answers; the known lead types while it loads or fails.
  const kinds = leadTypes.data
    ? leadTypes.data.map((lt) => ({ kind: lt.key, ...(FRIENDLY[lt.key] ?? { title: lt.title, line: lt.description }) }))
    : Object.entries(FRIENDLY).map(([kind, copy]) => ({ kind, ...copy }));
  return (
    <section aria-labelledby="finds-title" className="graph-paper border-b-2 border-rule py-20 lg:py-28">
      <Container>
        <h2 id="finds-title" className="max-w-3xl font-display text-[clamp(2.25rem,3vw+1.25rem,3.75rem)] tracking-[-0.03em] leading-[1.02] font-extrabold">
          What Pip can find
        </h2>
        <p className="mt-4 max-w-[52ch] text-lg text-ink-2">Mix and match in one search. Each kind of find gets its own colour on the map.</p>
        <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:[&>li:nth-child(3n+2)]:translate-y-10">
          {kinds.map((item, i) => (
            <TiltSticker key={item.kind} index={i} {...item} />
          ))}
        </ul>
      </Container>
    </section>
  );
}

function Trust() {
  const notes = [
    { title: "Free public sources only", line: "Maps, directories, registers and job boards anyone can open. No paid data, no scraped logins." },
    { title: "Polite by design", line: "Slow, spaced-out requests that respect each site’s rules, so nobody gets hammered." },
    { title: "Your keys stay with you", line: "API keys live in your own keychain. They never leave your machine and never show on screen." },
  ];
  return (
    <section aria-labelledby="trust-title" className="bg-paper-2 py-20">
      <Container>
        <div className="flex items-end gap-5">
          <Pip state="idle" size={110} className="shrink-0 max-sm:hidden" />
          <div className="relative mb-6 rounded-xl border-[3px] border-ink bg-surface px-5 py-3 shadow-md">
            <h2 id="trust-title" className="font-display text-[clamp(1.75rem,2vw+1rem,2.75rem)] tracking-[-0.03em] leading-tight font-extrabold">
              Honest by default
            </h2>
          </div>
        </div>
        <ul className="mt-8 grid gap-8 md:grid-cols-3">
          {notes.map((note) => (
            <li key={note.title} className="flex gap-4">
              <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true" focusable="false" className="shrink-0">
                <circle cx="18" cy="18" r="15" fill="var(--fb-mint)" stroke="var(--fb-outline)" strokeWidth="2.5" />
                <path d="M11 18.5l5 5 9-11" fill="none" stroke="var(--fb-outline)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <div>
                <h3 className="font-display text-xl font-bold">{note.title}</h3>
                <p className="mt-1 text-ink-2">{note.line}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-8">
          <Link to="/sources" className={buttonClass("quiet")}>
            See every source we use
          </Link>
        </p>
      </Container>
    </section>
  );
}

function Close({ onLeave }: { onLeave: () => void }) {
  return (
    <section aria-labelledby="close-title" className="graph-paper py-20 lg:py-28">
      <Container className="flex flex-col items-center text-center">
        <Pip state="idle" size={140} />
        <h2 id="close-title" className="mt-4 max-w-3xl font-display text-[clamp(2.25rem,3vw+1.25rem,3.75rem)] tracking-[-0.03em] leading-[1.02] font-extrabold">
          Where should Pip look first?
        </h2>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Link to="/new" onClick={onLeave} className={buttonClass("primary", "lg")}>
            Start a search
          </Link>
          <Link to="/new" hash="ready-made" onClick={onLeave} className={buttonClass("secondary", "lg")}>
            Try a ready-made search
          </Link>
        </div>
      </Container>
    </section>
  );
}

export function Welcome({ firstVisit = false, onDone }: { firstVisit?: boolean; onDone?: () => void }) {
  // The tour counts as seen once the visitor moves on from it.
  const leave = () => markWelcomed();
  useEffect(() => (firstVisit ? () => markWelcomed() : undefined), [firstVisit]);
  return (
    <div className="flex flex-col">
      {firstVisit ? (
        <div className="border-b-2 border-rule bg-sunflower-soft">
          <Container className="flex items-center justify-between gap-3 py-1.5 text-sm">
            <p className="min-w-0">New here? A short tour of {PRODUCT_NAME}.</p>
            <button
              type="button"
              className={buttonClass("quiet", "md", "min-h-10 shrink-0 text-sm")}
              onClick={() => {
                markWelcomed();
                onDone?.();
              }}
            >
              Skip to Home
            </button>
          </Container>
        </div>
      ) : null}
      <Hero onLeave={leave} />
      <Story />
      <Finds />
      <Trust />
      <Close onLeave={leave} />
    </div>
  );
}
