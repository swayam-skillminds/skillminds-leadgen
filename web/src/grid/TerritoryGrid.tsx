import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pip, type PipState } from "../brand/Pip";
import { Celebration } from "../motion/Celebration";
import { duration, ease } from "../motion/tokens";
import { accentOf } from "./accents";
import { GridBlock, type GridBlockProps } from "./GridBlock";
import { Legend } from "./Legend";
import type { GridBlockData, GridUnit, PostProgress } from "./types";

export interface TerritoryGridProps extends Omit<GridBlockProps, "block" | "post" | "source" | "onSourceChange"> {
  /** One block per enabled lead type, in the order to stack them. */
  blocks: GridBlockData[];
  post?: Map<string, PostProgress> | Record<string, PostProgress>;
  label?: string;
  /** Show the live activity bar: Pip and a ticker of what is being searched now. */
  activity?: boolean;
  /** The search finished while this page watched it: the stamp, confetti and Pip celebrate.
   * The caller makes it once per run, never on reload (see shouldCelebrate). */
  celebrate?: boolean;
}

function tickerLine(unit: GridUnit, sourceLabel: (source: string) => string, place?: string | null) {
  const source = sourceLabel(unit.source);
  if (unit.area && unit.category) return `Checking ${source} for ${unit.category} in ${unit.area}`;
  if (unit.area) return `Checking ${source} across ${unit.area}`;
  if (unit.category) return `Checking ${source} for ${unit.category}${place ? ` in ${place}` : ""}`;
  return `Checking ${source}${place ? ` across ${place}` : ""}`;
}

/** What is happening now (Metadrop's live activity): Pip's pose and one line that cycles
 * through the parts being searched. The line is real: it names running units only. */
function ActivityBar({ units, celebrate, sourceLabel, place }: { units: GridUnit[]; celebrate: boolean; sourceLabel: (s: string) => string; place?: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const reduce = useReducedMotion();
  const running = useMemo(() => units.filter((unit) => unit.state === "running"), [units]);
  const waiting = units.some((unit) => unit.state === "queued");
  const done = units.some((unit) => unit.state === "done" || unit.state === "partial");
  const failed = units.some((unit) => unit.state === "failed");

  // The ticker keeps its own clock: it names one running part and moves on every 2.4 s, so a
  // burst of events (a replay, a reconnect) doesn't swap the line on every frame.
  const latest = useRef(running);
  useEffect(() => {
    latest.current = running;
  }, [running]);
  const [shown, setShown] = useState<{ unit: GridUnit; count: number } | null>(null);
  const live = running.length > 0;
  useEffect(() => {
    if (!live) return;
    let index = 0;
    const pick = () => {
      const list = latest.current;
      if (list.length) setShown({ unit: list[index++ % list.length], count: list.length });
    };
    const first = setTimeout(pick, 0);
    const id = inView && !reduce ? setInterval(pick, 2400) : undefined;
    return () => {
      clearTimeout(first);
      if (id) clearInterval(id);
    };
  }, [live, inView, reduce]);

  let pose: PipState = "idle";
  let line: string;
  if (running.length) {
    pose = "exploring";
    line = tickerLine(shown?.unit ?? running[0], sourceLabel, place);
  } else if (celebrate) {
    pose = "celebrating";
    line = "All done. The map is explored and your finds are ready.";
  } else if (waiting) {
    pose = "thinking";
    line = "Getting ready to set out…";
  } else if (failed && !done) {
    pose = "oops";
    line = "Nothing could be explored this time. The failed tiles say why.";
  } else {
    line = units.length ? "This map is explored." : "Nothing to explore yet.";
  }

  return (
    <div ref={ref} className="flex items-center gap-3 rounded-lg border-2 border-rule bg-paper-2 py-2 pr-4 pl-2" data-testid="activity">
      <Pip state={pose} size={56} />
      <div className="min-w-0 flex-1 overflow-hidden" aria-hidden="true">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={line}
            className="truncate font-display text-lg font-bold"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: duration.fast, ease: ease.enter }}
          >
            {line}
          </motion.p>
        </AnimatePresence>
        {running.length && shown && shown.count > 1 ? (
          <p className="text-[0.8125rem] text-ink-2">{shown.count} parts being searched at once</p>
        ) : null}
      </div>
      <Celebration play={celebrate && !running.length} />
    </div>
  );
}

/**
 * The signature element (UI-BUILD-PROMPT A.5), re-skinned as the map being explored
 * (UI-REDESIGN-PROMPT A.3): one block per lead type, laid out by the catalog's grid
 * descriptor. Used for the plan forming, the estimate, the live run and the run as a record.
 */
export function TerritoryGrid({ blocks, post, label = "Territory", activity = false, celebrate = false, ...rest }: TerritoryGridProps) {
  const postOf = (leadType: string) => (post instanceof Map ? post.get(leadType) : post ? post[leadType] : undefined);
  const allUnits = useMemo(() => blocks.flatMap((block) => block.units), [blocks]);
  if (blocks.length === 0) {
    return <p className="text-ink-2">Nothing is switched on to search, so there is no map to draw yet.</p>;
  }
  return (
    <div className="relative flex min-w-0 flex-col gap-5" role="region" aria-label={label}>
      {activity ? <ActivityBar units={allUnits} celebrate={celebrate} sourceLabel={rest.sourceLabel ?? ((s) => s)} place={rest.place} /> : null}
      {blocks.map((block) => (
        <GridBlock key={block.leadType} block={block} post={postOf(block.leadType)} {...rest} />
      ))}
      <Legend accent={accentOf(blocks[0].leadType)} />
    </div>
  );
}
