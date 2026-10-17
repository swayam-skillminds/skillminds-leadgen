import { motion, useInView, useReducedMotion, type Transition } from "motion/react";
import { memo, useRef, useState } from "react";
import { duration, ease, springs } from "../motion/tokens";

// Pip, the expedition guide (docs/ui-design-direction.md §7): a round plover in a bucket hat
// with binoculars, drawn in the illustration style (ink outline, flat fills). Five states.
// Pip is decoration: aria-hidden unless a label is given (when its pose is the only thing
// on screen). Loops (thinking, exploring) run only while Pip is in view, and never under
// reduced motion; one-off moves (celebrating, oops) play once per state change.
export type PipState = "idle" | "thinking" | "exploring" | "celebrating" | "oops";

const OUTLINE = "var(--fb-outline)";
const STROKE = 3;

const origin = { transformBox: "fill-box", transformOrigin: "center" } as const;

function Eyes({ state, blink }: { state: PipState; blink: boolean }) {
  if (state === "exploring") return null;
  if (state === "celebrating") {
    // Happy eyes: two little arcs.
    return (
      <g fill="none" stroke={OUTLINE} strokeWidth={STROKE} strokeLinecap="round">
        <path d="M55 49 q3.5 -5 7 0" />
        <path d="M68 49 q3.5 -5 7 0" />
      </g>
    );
  }
  const look = state === "thinking" ? { x: 1.5, y: -2.5 } : { x: 0, y: 0 };
  return (
    <motion.g
      style={origin}
      animate={blink ? { scaleY: [1, 0.12, 1] } : { scaleY: 1 }}
      transition={{ duration: duration.normal, ease: ease.move }}
    >
      <circle cx={58.5 + look.x} cy={48 + look.y} r={3.6} fill={OUTLINE} />
      <circle cx={71.5 + look.x} cy={48 + look.y} r={3.6} fill={OUTLINE} />
      <circle cx={59.6 + look.x} cy={46.8 + look.y} r={1.2} fill="var(--fb-cream)" />
      <circle cx={72.6 + look.x} cy={46.8 + look.y} r={1.2} fill="var(--fb-cream)" />
    </motion.g>
  );
}

function Binoculars({ raised }: { raised: boolean }) {
  return raised ? (
    // Held up to its eyes.
    <g>
      <rect x="49" y="40" width="13" height="13" rx="4.5" fill={OUTLINE} />
      <rect x="64" y="40" width="13" height="13" rx="4.5" fill={OUTLINE} />
      <rect x="60" y="43.5" width="6" height="5" fill={OUTLINE} />
      <circle cx="55.5" cy="46.5" r="4" fill="var(--fb-sky)" />
      <circle cx="70.5" cy="46.5" r="4" fill="var(--fb-sky)" />
      <circle cx="54" cy="45" r="1.3" fill="var(--fb-cream)" />
      <circle cx="69" cy="45" r="1.3" fill="var(--fb-cream)" />
    </g>
  ) : (
    // Hanging on its strap.
    <g>
      <path d="M50 64 Q61 75 74 64" fill="none" stroke={OUTLINE} strokeWidth="2" strokeLinecap="round" />
      <rect x="53" y="68" width="8" height="12" rx="3" fill={OUTLINE} />
      <rect x="63" y="68" width="8" height="12" rx="3" fill={OUTLINE} />
      <rect x="60" y="71" width="4" height="4" fill={OUTLINE} />
      <circle cx="57" cy="78" r="2.3" fill="var(--fb-sky)" />
      <circle cx="67" cy="78" r="2.3" fill="var(--fb-sky)" />
    </g>
  );
}

function Sparkle({ x, y, fill, delay, play }: { x: number; y: number; fill: string; delay: number; play: boolean }) {
  return (
    <motion.path
      d={`M${x} ${y - 7} L${x + 2} ${y - 2} L${x + 7} ${y} L${x + 2} ${y + 2} L${x} ${y + 7} L${x - 2} ${y + 2} L${x - 7} ${y} L${x - 2} ${y - 2} Z`}
      fill={fill}
      stroke={OUTLINE}
      strokeWidth="1.6"
      strokeLinejoin="round"
      style={origin}
      initial={play ? { scale: 0, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ ...springs.bouncy, delay }}
    />
  );
}

/** Memoised: Pip sits beside a live map, which re-renders on every event batch. */
export const Pip = memo(function Pip({
  state = "idle",
  size = 96,
  label,
  className,
}: {
  state?: PipState;
  size?: number;
  /** Give Pip a name for screen readers only when its pose is the only content. */
  label?: string;
  className?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref);
  const reduce = useReducedMotion();
  const loop = inView && !reduce;
  const [hovered, setHovered] = useState(false);
  // Blink once on mount and whenever an idle Pip is hovered.
  const [blinks, setBlinks] = useState(1);

  const bodyMotion: { animate: Record<string, number | number[]>; transition: Transition } =
    state === "celebrating"
      ? { animate: { y: [0, -10, 0, -4, 0] }, transition: { duration: duration.story, ease: ease.enter } }
      : state === "oops"
        ? { animate: { x: [0, -3, 3, -2, 1, 0] }, transition: { duration: duration.slow, ease: ease.move } }
        : { animate: { x: 0, y: 0 }, transition: springs.gentle };

  const headTilt = state === "thinking" ? -9 : state === "idle" && hovered ? 7 : state === "oops" ? 4 : 0;

  return (
    <motion.svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 -6 124 126"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      // The exploring bob moves the whole <svg> box with a CSS loop: the compositor can move an
      // HTML-level box, but a transform on an SVG child repaints the drawing every frame, and
      // Pip sits beside a live map whose frames it must not compete with.
      // Its own compositing layer, so text changing beside Pip (a ticker, a live count)
      // never makes the browser re-record this drawing.
      className={["shrink-0 overflow-visible will-change-transform", state === "exploring" && loop ? "pip-bob" : "", className].filter(Boolean).join(" ")}
      data-pip={state}
      onPointerEnter={() => {
        setHovered(true);
        if (state === "idle") setBlinks((n) => n + 1);
      }}
      onPointerLeave={() => setHovered(false)}
    >
      {/* Ground shadow */}
      <ellipse cx="60" cy="113" rx="26" ry="4" fill="rgb(var(--fb-shadow) / 0.16)" />

      <motion.g key={state} style={origin} animate={bodyMotion.animate} transition={bodyMotion.transition}>
        {/* Legs */}
        <g fill="none" stroke="var(--fb-tangerine-deep)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M51 98 L49 110 M44 111 H54" />
          <path d="M67 98 L69 110 M64 111 H74" />
        </g>

        {/* Tail */}
        <path d="M30 76 L13 68 L22 86 Z" fill="var(--fb-tangerine)" stroke={OUTLINE} strokeWidth={STROKE} strokeLinejoin="round" />

        {/* The silhouette: outline drawn under the fills, so body and head read as one shape. */}
        <ellipse cx="58" cy="78" rx={31 + STROKE / 2} ry={25 + STROKE / 2} fill={OUTLINE} />
        <ellipse cx="58" cy="78" rx="31" ry="25" fill="var(--fb-sunflower)" />
        <ellipse cx="60" cy="85" rx="19" ry="13.5" fill="var(--fb-cream)" />

        {/* Wings: folded by default, up when celebrating, shrugged on oops. */}
        <motion.path
          d="M58 74 Q46 66 34 75 Q32 87 42 92 Q54 90 58 74 Z"
          fill="var(--fb-tangerine)"
          stroke={OUTLINE}
          strokeWidth={STROKE}
          strokeLinejoin="round"
          style={{ transformBox: "fill-box", transformOrigin: "95% 10%" }}
          animate={{ rotate: state === "celebrating" ? 110 : state === "oops" ? 22 : state === "exploring" ? 55 : 0 }}
          transition={springs.bouncy}
        />
        {state === "celebrating" ? (
          <motion.path
            d="M62 74 Q74 66 86 75 Q88 87 78 92 Q66 90 62 74 Z"
            fill="var(--fb-tangerine)"
            stroke={OUTLINE}
            strokeWidth={STROKE}
            strokeLinejoin="round"
            style={{ transformBox: "fill-box", transformOrigin: "5% 10%" }}
            initial={{ rotate: 0 }}
            animate={{ rotate: -110 }}
            transition={springs.bouncy}
          />
        ) : null}

        {state === "exploring" ? null : <Binoculars raised={false} />}

        {/* Head */}
        <motion.g
          style={{ transformBox: "fill-box", transformOrigin: "50% 80%" }}
          animate={{ rotate: headTilt }}
          transition={springs.gentle}
        >
          <circle cx="64" cy="48" r={21 + STROKE / 2} fill={OUTLINE} />
          <circle cx="64" cy="48" r="21" fill="var(--fb-sunflower)" />
          {/* Cheeks */}
          <ellipse cx="53" cy="56" rx="4" ry="2.4" fill="var(--fb-tangerine)" opacity="0.55" />
          <ellipse cx="76" cy="57" rx="3.4" ry="2.2" fill="var(--fb-tangerine)" opacity="0.55" />
          {/* Beak (opens when celebrating or worried) */}
          <path d="M82 49 L98 53 L82 57 Z" fill="var(--fb-tangerine)" stroke={OUTLINE} strokeWidth="2.4" strokeLinejoin="round" />
          {state === "celebrating" || state === "oops" ? (
            <path d="M82 58 L94 59.5 L82 63 Z" fill="var(--fb-tangerine-deep)" stroke={OUTLINE} strokeWidth="2.2" strokeLinejoin="round" />
          ) : null}
          <Eyes key={blinks} state={state} blink={state !== "celebrating"} />
          {state === "oops" ? (
            <g fill="none" stroke={OUTLINE} strokeWidth="2.4" strokeLinecap="round">
              <path d="M53 41 L61 38.5" />
              <path d="M77 41 L69 38.5" />
            </g>
          ) : null}
          {state === "exploring" ? <Binoculars raised /> : null}
          {/* Bucket hat with a feather */}
          <path d="M71 18 q5 -9 13 -8 q-5 3 -7 9" fill="var(--fb-sky)" stroke={OUTLINE} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M46 35 Q48 16 64 15 Q80 16 82 35 Z" fill="var(--fb-mint)" stroke={OUTLINE} strokeWidth={STROKE} strokeLinejoin="round" />
          <path d="M47.5 30 Q64 25.5 80.5 30 L81.2 34 Q64 29.5 46.8 34 Z" fill={OUTLINE} />
          <path d="M38 36 Q64 27 90 36 Q91 40.5 86 40.5 L42 40.5 Q37 40.5 38 36 Z" fill="var(--fb-mint)" stroke={OUTLINE} strokeWidth={STROKE} strokeLinejoin="round" />
        </motion.g>

        {/* A sweat drop when something went wrong */}
        {state === "oops" ? (
          <motion.path
            d="M92 26 Q97 34 92 38 Q87 34 92 26 Z"
            fill="var(--fb-sky)"
            stroke={OUTLINE}
            strokeWidth="2"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: duration.normal, ease: ease.enter }}
          />
        ) : null}
      </motion.g>

      {/* A thought bubble of three dots (a working indicator) */}
      {state === "thinking" ? (
        <g>
          <circle cx="92" cy="24" r="2.4" fill="var(--fb-surface)" stroke={OUTLINE} strokeWidth="1.8" />
          <circle cx="98" cy="17" r="3.4" fill="var(--fb-surface)" stroke={OUTLINE} strokeWidth="1.8" />
          <rect x="94" y="-4" width="30" height="16" rx="8" fill="var(--fb-surface)" stroke={OUTLINE} strokeWidth="2" />
          {[101, 109, 117].map((cx, i) => (
            <motion.circle
              key={cx}
              cx={cx}
              cy="4"
              r="2.2"
              fill={OUTLINE}
              animate={loop ? { opacity: [0.25, 1, 0.25] } : { opacity: 1 }}
              transition={loop ? { duration: 1.2, repeat: Infinity, delay: i * 0.2, ease: "easeInOut" } : undefined}
            />
          ))}
        </g>
      ) : null}

      {state === "celebrating" ? (
        <g>
          <Sparkle x={14} y={34} fill="var(--fb-sunflower)" delay={0.05} play={!reduce} />
          <Sparkle x={106} y={28} fill="var(--fb-mint)" delay={0.12} play={!reduce} />
          <Sparkle x={10} y={72} fill="var(--fb-sky)" delay={0.18} play={!reduce} />
          <Sparkle x={110} y={70} fill="var(--fb-tangerine)" delay={0.24} play={!reduce} />
        </g>
      ) : null}
    </motion.svg>
  );
});
