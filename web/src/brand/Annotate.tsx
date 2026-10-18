import { motion, useInView, useReducedMotion } from "motion/react";
import { useId, useRef, type ReactNode } from "react";
import { duration, ease } from "../motion/tokens";

// Hand-drawn annotations (Ellipsus; docs/ui-design-direction.md §8): one per view, drawn in
// once when they enter the viewport. Reduced motion shows them already drawn (MotionConfig
// only drops transforms, and pathLength isn't one, so we skip the draw ourselves).
const PATHS = {
  // A loose loop that overshoots where it closes, like a pen circling a word.
  circle: { viewBox: "0 0 200 100", d: "M24 40 C 40 12, 120 4, 170 18 C 200 28, 198 66, 160 82 C 116 98, 40 94, 16 70 C 2 54, 18 26, 64 16" },
  underline: { viewBox: "0 0 200 24", d: "M4 16 C 48 6, 96 20, 140 10 S 186 8, 196 14" },
} as const;

function useDraw() {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  return { ref, inView };
}

/** Circles or underlines a word. The word stays plain text; the mark is decoration. */
export function Annotate({
  children,
  kind = "circle",
  delay = 0.35,
}: {
  children: ReactNode;
  kind?: keyof typeof PATHS;
  delay?: number;
}) {
  const { ref, inView } = useDraw();
  const reduce = useReducedMotion();
  const path = PATHS[kind];
  return (
    <span ref={ref} className="relative inline-block whitespace-nowrap">
      <span className="relative z-[1]">{children}</span>
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox={path.viewBox}
        preserveAspectRatio="none"
        className={
          kind === "circle"
            ? "pointer-events-none absolute -inset-x-[9%] -inset-y-[18%] h-[136%] w-[118%] overflow-visible"
            : "pointer-events-none absolute -bottom-[0.18em] left-0 h-[0.32em] w-full overflow-visible"
        }
      >
        <motion.path
          d={path.d}
          fill="none"
          stroke="var(--fb-tangerine)"
          strokeWidth={kind === "circle" ? 5 : 6}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="fb-draw"
          initial={reduce ? false : { pathLength: 0, opacity: 0 }}
          animate={inView || reduce ? { pathLength: 1, opacity: 1 } : undefined}
          transition={{ pathLength: { duration: duration.story, ease: ease.enter, delay }, opacity: { duration: duration.instant, delay } }}
        />
      </svg>
    </span>
  );
}

/** A hand-drawn dotted route that draws itself toward what matters (the expedition's
 * trail). A solid copy in a mask is what draws in, so the dots keep their rhythm. */
export function ScribbleArrow({ className, flip = false }: { className?: string; flip?: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduce = useReducedMotion();
  const mask = useId().replace(/:/g, "");
  const route = "M112 8 C 90 10, 60 18, 48 40 C 40 54, 30 62, 12 66";
  const head = "M26 56 L10 67 L27 74";
  const draw = (delay: number) => ({
    initial: reduce ? false : ({ pathLength: 0 } as const),
    animate: inView || reduce ? { pathLength: 1 } : undefined,
    transition: { pathLength: { duration: duration.slow * 2, ease: ease.enter, delay } },
  });
  return (
    <svg
      ref={ref}
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 120 80"
      className={`overflow-visible ${className ?? ""}`}
      style={flip ? { transform: "scaleX(-1)" } : undefined}
    >
      <defs>
        <mask id={mask} maskUnits="userSpaceOnUse" x="-10" y="-10" width="140" height="100">
          <motion.path className="fb-draw" d={route} fill="none" stroke="white" strokeWidth="9" strokeLinecap="round" {...draw(0.6)} />
          <motion.path className="fb-draw" d={head} fill="none" stroke="white" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" {...draw(1.3)} />
        </mask>
      </defs>
      <g mask={`url(#${mask})`} fill="none" stroke="var(--fb-tangerine-deep)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        <path d={route} strokeDasharray="0.5 8" />
        <path d={head} />
      </g>
    </svg>
  );
}
