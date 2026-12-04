import { type CSSProperties, useEffect, useRef, useState } from "react";
import { PRODUCT_NAME } from "./name";

// The mark (docs/ui-design-direction.md §2, UI-8): a surveyor's compass on one tile of the
// map. The tile carries the 3×3 survey grid; one square (top right) is explored, in honey;
// the needle points at it. "Where to next" in one glyph, and it belongs with Pip (the
// expedition guide) and the territory grid (the map). Drawn with ink outlines and flat fills
// like Pip, in tokens only, so both themes come for free.
//
// Motion: an entrance once per session (the grid draws itself, the explored tile pops, the
// needle swings in and settles: under 1.2 s), a nudge of the needle on hover, and a
// "working" swing while a search runs (a working indicator: it may loop, and pauses
// off-screen and in hidden tabs). Reduced motion shows the settled mark.

/** entrance: once per session; intro: every mount (the style guide's replay). */
export type MarkMotion = "none" | "entrance" | "intro" | "working";

const INTRO_KEY = "fieldbook.markIntro";

/** True the first time in this browser session (then never again until the tab closes). */
function claimIntro(): boolean {
  try {
    if (sessionStorage.getItem(INTRO_KEY)) return false;
    sessionStorage.setItem(INTRO_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

/** The needle as two halves about the centre: the north half (amber, the interaction colour)
 * points into the explored tile; the tail is hollow. */
const NEEDLE_NORTH = "M23.6 8.4 L19.1 19.1 L12.9 12.9 Z";
const NEEDLE_SOUTH = "M9.2 22.8 L12.9 12.9 L19.1 19.1 Z";
const GRID = ["M12.33 4v24", "M19.67 4v24", "M4 12.33h24", "M4 19.67h24"];

export function Mark({
  size = 28,
  title,
  motion = "none",
}: {
  size?: number;
  title?: string;
  /** entrance: plays once per browser session (later mounts show the settled mark). */
  motion?: MarkMotion;
}) {
  const ref = useRef<SVGSVGElement>(null);
  // Decided once per mount: a header that remounts doesn't replay the entrance.
  const [intro] = useState(() => motion === "intro" || (motion === "entrance" && claimIntro()));
  const [offscreen, setOffscreen] = useState(false);

  useEffect(() => {
    if (motion !== "working" || !ref.current || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting));
    io.observe(ref.current);
    return () => io.disconnect();
  }, [motion]);

  const state = motion === "working" ? "working" : intro ? "intro" : "still";
  return (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      className="fb-mark shrink-0 overflow-visible"
      data-mark={state}
      data-offscreen={offscreen || undefined}
    >
      <g className="fb-mark-tile">
        <rect x="2" y="2" width="28" height="28" rx="7" fill="var(--fb-surface)" stroke="var(--fb-outline)" strokeWidth="2.5" />
        {/* The explored square, under the grid lines. */}
        <rect className="fb-mark-found" x="19.67" y="4.2" width="8.1" height="8.13" rx="2" fill="var(--fb-sunflower)" data-tile="explored" />
        {size >= 20
          ? GRID.map((d, i) => (
              <path
                key={d}
                className="fb-mark-grid"
                d={d}
                pathLength={1}
                stroke="var(--fb-rule-strong)"
                strokeWidth="1.1"
                strokeLinecap="round"
                style={{ "--i": i } as CSSProperties}
              />
            ))
          : null}
      </g>
      <g className="fb-mark-needle">
        <path d={NEEDLE_SOUTH} fill="var(--fb-surface)" stroke="var(--fb-ink)" strokeWidth="1.5" strokeLinejoin="round" />
        <path d={NEEDLE_NORTH} fill="var(--fb-navy)" stroke="var(--fb-ink)" strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx="16" cy="16" r="1.5" fill="var(--fb-ink)" />
      </g>
    </svg>
  );
}

/** The binoculars that stand in for the "oo" of the name: two lenses on a hinge (Pip's
 * binoculars, set as letters). Sized in em so they sit on the baseline at x-height. */
function Binoculars() {
  return (
    <svg
      viewBox="0 0 112 52"
      aria-hidden="true"
      focusable="false"
      className="fb-oo inline-block overflow-visible"
      style={{ width: "1.03em", height: "0.478em", verticalAlign: "-0.012em", margin: "0 0.035em" }}
    >
      <circle cx="27" cy="27" r="20.5" fill="none" stroke="currentColor" strokeWidth="9" />
      <circle cx="85" cy="27" r="20.5" fill="none" stroke="currentColor" strokeWidth="9" />
      <path d="M47 15h18" stroke="currentColor" strokeWidth="9" strokeLinecap="round" />
      {/* A glint of morning light in one lens. */}
      <circle className="fb-oo-glint" cx="91" cy="20" r="5" fill="var(--fb-navy)" />
    </svg>
  );
}

/** The name set in Josefin Sans, tracked open, with its "oo" drawn as binoculars. A name
 * without "oo" is set plainly (the name lives in one constant and may change). Screen readers
 * get the plain name (or `spoken`, which must start with it); `visualClassName` styles (or
 * hides) only the drawn letters. */
export function NameType({ visualClassName = "", spoken = PRODUCT_NAME }: { visualClassName?: string; spoken?: string }) {
  const at = PRODUCT_NAME.toLowerCase().indexOf("oo");
  return (
    <>
      <span aria-hidden="true" className={visualClassName}>
        {at < 0 ? (
          PRODUCT_NAME
        ) : (
          <>
            {PRODUCT_NAME.slice(0, at)}
            <Binoculars />
            {PRODUCT_NAME.slice(at + 2)}
          </>
        )}
      </span>
      <span className="sr-only">{spoken}</span>
    </>
  );
}

/** The lockup: the mark beside the name. */
export function Wordmark({
  size = 28,
  compact = false,
  motion = "none",
  spoken,
}: {
  size?: number;
  compact?: boolean;
  motion?: MarkMotion;
  /** What a screen reader hears for the name, e.g. the name plus " home" inside a link. */
  spoken?: string;
}) {
  return (
    <span className="inline-flex items-center gap-2.5" style={{ fontSize: size * 0.8 }}>
      <Mark size={size} motion={motion} />
      {/* compact: on the narrowest phones the header shows the mark only; the name is still read. */}
      <span translate="no" className="fb-wordmark font-display leading-none font-bold tracking-[0.015em]" style={{ paddingTop: "0.16em" }}>
        <NameType visualClassName={compact ? "max-[379px]:hidden" : ""} spoken={spoken} />
      </span>
    </span>
  );
}
