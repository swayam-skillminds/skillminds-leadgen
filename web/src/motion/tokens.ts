// The motion system (docs/ui-design-direction.md §6). Every duration, easing and spring a
// component uses comes from here; the CSS custom properties in styles/index.css mirror the
// same values for the per-tile animations and the CSS-only moves, and motion.test.ts keeps
// the two equal.
import type { Transition } from "motion/react";

/** Seconds, as Motion takes them. */
export const duration = {
  instant: 0.08,
  fast: 0.16,
  normal: 0.28,
  slow: 0.4,
  story: 0.7,
  /** The logo's entrance, all of it (once per session). */
  intro: 1.1,
  /** One cycle of a working indicator (running tiles, the mark while a search runs). */
  loop: 1.6,
} as const;

export const ease = {
  enter: [0.22, 1, 0.36, 1],
  move: [0.25, 1, 0.5, 1],
  exit: [0.4, 0, 1, 1],
} as const satisfies Record<string, [number, number, number, number]>;

/** The CSS spring (one 6 % overshoot, then settle) for presses, knobs and tile pops: a
 * `linear()` curve, so CSS transitions can spring without JavaScript. */
export const cssSpring = "linear(0, 0.18 7%, 0.62 18%, 0.95 30%, 1.06 42%, 1.04 52%, 1 64%, 0.995 78%, 1)";

export const springs = {
  /** Buttons and toggles: firm, no wobble. */
  press: { type: "spring", stiffness: 500, damping: 30 },
  /** Indicators that move between items (the nav pill, the day/night knob, segments). */
  snappy: { type: "spring", stiffness: 380, damping: 30 },
  /** Cards and panels landing softly; a card's hover tilt. */
  gentle: { type: "spring", stiffness: 170, damping: 22 },
  /** Playful moments only: Pip, the stamp, empty states. */
  bouncy: { type: "spring", stiffness: 420, damping: 14 },
} as const satisfies Record<string, Transition>;

/** Typing (seconds): a headline or Pip's line types once; placeholders type and erase. */
export const typing = {
  /** One character typed. */
  char: 0.045,
  /** One character erased (erasing is quicker than typing). */
  erase: 0.022,
  /** How long a finished placeholder example stays before it is erased. */
  hold: 2.4,
  /** A full blink of the caret while it waits. */
  blink: 1.06,
} as const;

/** Lists that appear as lists: 40 ms apart, never more than 300 ms in all. */
export function stagger(count: number, step = 0.04) {
  return Math.min(step, 0.3 / Math.max(count, 1));
}

/** How far a card lifts (px) and tilts (degrees) under a fine pointer. */
export const tilt = { lift: 3, degrees: 3 } as const;

export const distance = { xs: 4, sm: 8, md: 16, lg: 24 } as const;
