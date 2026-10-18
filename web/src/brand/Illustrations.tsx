import { motion, useInView, useReducedMotion } from "motion/react";
import { useRef } from "react";
import { springs, stagger } from "../motion/tokens";

// Sticker illustrations in Pip's hand (docs/ui-design-direction.md §8): ink outline, flat
// fills, round joins. Decorative: always aria-hidden; the text beside them says it all.
const O = "var(--fb-outline)";
const line = { fill: "none", stroke: O, strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const shape = { stroke: O, strokeWidth: 2.5, strokeLinejoin: "round" } as const;

const ICONS: Record<string, React.ReactNode> = {
  local_business: (
    <>
      <path d="M8 18h32v20H8z" fill="var(--fb-surface)" {...shape} />
      <path d="M6 10h36l-2 8H8z" fill="var(--fb-tangerine)" {...shape} />
      <path d="M15 10l-1.5 8M24 10v8M33 10l1.5 8" {...line} />
      <path d="M20 38V27h8v11" fill="var(--fb-sky)" {...shape} />
    </>
  ),
  hiring: (
    <>
      <rect x="7" y="15" width="34" height="23" rx="4" fill="var(--fb-mint)" {...shape} />
      <path d="M18 15v-4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4" {...line} />
      <path d="M7 24h34" {...line} />
      <rect x="21" y="21" width="6" height="6" rx="1.5" fill="var(--fb-sunflower)" {...shape} />
    </>
  ),
  funding_news: (
    <>
      <path d="M9 20v8l6 1 18 8V11l-18 8z" fill="var(--fb-sky)" {...shape} />
      <path d="M15 29l3 9h5l-2-8" fill="var(--fb-surface)" {...shape} />
      <path d="M38 16l4-3M39 24h4M38 32l4 3" {...line} />
    </>
  ),
  decision_makers: (
    <>
      <rect x="9" y="8" width="30" height="32" rx="5" fill="var(--fb-sunflower)" {...shape} />
      <circle cx="24" cy="20" r="5.5" fill="var(--fb-surface)" {...shape} />
      <path d="M14 34c1.5-5 5.5-7.5 10-7.5s8.5 2.5 10 7.5" fill="var(--fb-surface)" {...shape} />
    </>
  ),
  digital_audit: (
    <>
      <rect x="6" y="9" width="30" height="24" rx="4" fill="var(--fb-surface)" {...shape} />
      <path d="M6 15h30" {...line} />
      <circle cx="31" cy="30" r="7" fill="var(--fb-sky)" {...shape} />
      <path d="M36 35l6 6" {...line} />
      <path d="M11 21h12M11 26h8" {...line} />
    </>
  ),
  tenders: (
    <>
      <path d="M11 6h18l8 8v28H11z" fill="var(--fb-surface)" {...shape} />
      <path d="M29 6v8h8" {...line} />
      <path d="M16 20h14M16 25h10" {...line} />
      <circle cx="30" cy="34" r="5" fill="var(--fb-mint)" {...shape} />
    </>
  ),
  registrations: (
    <>
      <path d="M10 40V16l12-7v31M22 40V20l14 5v15" fill="var(--fb-tangerine)" {...shape} />
      <path d="M6 40h36" {...line} />
      <path d="M38 6l1.5 3.5L43 11l-3.5 1.5L38 16l-1.5-3.5L33 11l3.5-1.5z" fill="var(--fb-sunflower)" {...shape} />
    </>
  ),
  tech_stack: (
    <>
      <path d="M24 8l16 8-16 8-16-8z" fill="var(--fb-sunflower)" {...shape} />
      <path d="M8 24l16 8 16-8" {...line} />
      <path d="M8 32l16 8 16-8" {...line} />
    </>
  ),
  app_store: (
    <>
      <rect x="13" y="5" width="22" height="38" rx="5" fill="var(--fb-surface)" {...shape} />
      <path d="M24 15l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="var(--fb-mint)" {...shape} />
      <path d="M21 38h6" {...line} />
    </>
  ),
};

export function LeadTypeIcon({ kind, size = 48 }: { kind: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" className="shrink-0 overflow-visible">
      {ICONS[kind] ?? ICONS.local_business}
    </svg>
  );
}

/** A workbook that unfolds: the Records tab's real columns, with fictional rows and their
 * score fills. Example art: no numbers, and it says so. */
const EXAMPLE_ROWS = [
  { name: "Lotus Leaf Caterers", place: "Kothrud", fit: "high", intent: "mid", reach: "high" },
  { name: "Banyan Tree Florists", place: "Baner", fit: "high", intent: "high", reach: "mid" },
  { name: "Saffron Hall Events", place: "Aundh", fit: "mid", intent: "mid", reach: "high" },
  { name: "Monsoon Decor Studio", place: "Viman Nagar", fit: "mid", intent: "low", reach: "mid" },
  { name: "Peacock Photo House", place: "Kothrud", fit: "low", intent: "mid", reach: "low" },
] as const;
const FILL = { low: "var(--fb-score-low)", mid: "var(--fb-score-mid)", high: "var(--fb-score-high)" } as const;

export function WorkbookArt() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-15% 0px" });
  const reduce = useReducedMotion();
  const step = stagger(EXAMPLE_ROWS.length, 0.06);
  return (
    <div ref={ref} className="relative mx-auto w-full max-w-md [perspective:900px]">
      <motion.div
        aria-hidden="true"
        className="sticker origin-top overflow-hidden rounded-lg bg-surface"
        initial={reduce ? false : { rotateX: -70, opacity: 0 }}
        animate={inView ? { rotateX: 0, opacity: 1 } : undefined}
        transition={springs.gentle}
      >
        <div className="flex gap-1 border-b-2 border-outline bg-paper-2 px-3 pt-2">
          <span className="rounded-t-md border-2 border-b-0 border-outline bg-surface px-3 py-1 text-xs font-bold">Overview</span>
          <span className="rounded-t-md bg-navy px-3 py-1 text-xs font-bold text-on-navy">Records</span>
        </div>
        <table className="w-full border-collapse text-left text-[0.75rem]">
          <thead>
            <tr className="border-b-2 border-rule bg-paper-2">
              {["Name", "Place", "Fit", "Intent", "Reach"].map((col) => (
                <th key={col} scope="col" className="px-2 py-1.5 font-bold">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {EXAMPLE_ROWS.map((row, i) => (
              <motion.tr
                key={row.name}
                className="border-b border-rule last:border-b-0"
                initial={reduce ? false : { opacity: 0, x: -12 }}
                animate={inView ? { opacity: 1, x: 0 } : undefined}
                transition={{ ...springs.gentle, delay: 0.25 + i * step }}
              >
                <td className="truncate px-2 py-1.5 font-semibold">{row.name}</td>
                <td className="px-2 py-1.5 text-ink-2">{row.place}</td>
                {(["fit", "intent", "reach"] as const).map((score) => (
                  <td key={score} className="px-2 py-1.5">
                    <span className="block h-4 w-8 rounded-sm border border-outline" style={{ background: FILL[row[score]] }} />
                  </td>
                ))}
              </motion.tr>
            ))}
          </tbody>
        </table>
      </motion.div>
      <span aria-hidden="true" className="absolute -top-3 -right-2 rotate-6 rounded-sm bg-sunflower px-2 py-0.5 text-xs font-bold text-on-accent sticker">Example</span>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-ink-2">
        <dt className="font-semibold text-ink">Overview</dt>
        <dd>the summary: how many finds, what’s new, where they came from.</dd>
        <dt className="font-semibold text-ink">Records</dt>
        <dd>one row per business, best match first, coloured by score.</dd>
      </dl>
    </div>
  );
}
