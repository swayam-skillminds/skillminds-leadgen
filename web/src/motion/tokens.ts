// The motion system (docs/ui-design-direction.md §6). Every duration, easing and spring a
// component uses comes from here; the CSS custom properties in styles/index.css mirror the
// same values for the per-tile animations, and motion.test.ts keeps the two equal.
import type { Transition } from "motion/react";

/** Seconds, as Motion takes them. */
export const duration = {
  instant: 0.08,
  fast: 0.16,
  normal: 0.28,
  slow: 0.4,
  story: 0.7,
} as const;

export const ease = {
  enter: [0.22, 1, 0.36, 1],
  move: [0.25, 1, 0.5, 1],
  exit: [0.4, 0, 1, 1],
} as const satisfies Record<string, [number, number, number, number]>;

export const springs = {
  /** Buttons and toggles: firm, no wobble. */
  press: { type: "spring", stiffness: 500, damping: 30 },
  /** Indicators that move between items (the nav pill, the day/night knob). */
  snappy: { type: "spring", stiffness: 380, damping: 30 },
  /** Cards and panels landing softly. */
  gentle: { type: "spring", stiffness: 170, damping: 22 },
  /** Playful moments only: Pip, the stamp, empty states. */
  bouncy: { type: "spring", stiffness: 420, damping: 14 },
} as const satisfies Record<string, Transition>;

/** Lists that appear as lists: 40 ms apart, never more than 300 ms in all. */
export function stagger(count: number, step = 0.04) {
  return Math.min(step, 0.3 / Math.max(count, 1));
}

export const distance = { xs: 4, sm: 8, md: 16, lg: 24 } as const;
