import { motion } from "motion/react";
import { springs } from "../motion/tokens";

// The active tab's indicator, one per tab list, that slides between tabs (a shared layout id;
// pass a useId() per list so two lists never trade indicators). `line` underlines the tab,
// `pill` fills behind its label (the label must sit in a `relative` span above it); `block`
// does the same with the md radius (a side nav's items).
const SHAPE = {
  line: "absolute inset-x-2 -bottom-0.5 h-1 rounded-pill bg-navy",
  pill: "absolute inset-0 rounded-pill bg-navy",
  block: "absolute inset-0 rounded-md bg-navy",
};

export function TabMark({ group, kind = "line" }: { group: string; kind?: keyof typeof SHAPE }) {
  return (
    <motion.span
      layoutId={group}
      aria-hidden="true"
      transition={springs.snappy}
      className={SHAPE[kind]}
    />
  );
}
