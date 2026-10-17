import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { playSound } from "../lib/sound";
import { duration, ease, springs } from "./tokens";

// The celebration when a search finishes (UI-REDESIGN-PROMPT A.3): a stamp lands and a short
// confetti burst flies out, once. The caller decides when (once per run, never on reload:
// see shouldCelebrate). Reduced motion: no confetti, the stamp simply fades in.
const COLOURS = ["var(--fb-tangerine)", "var(--fb-mint)", "var(--fb-sky)", "var(--fb-sunflower)"];
const PIECES = Array.from({ length: 28 }, (_, i) => {
  // Deterministic spread: an even fan of angles with a little variety in reach and spin.
  const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.12;
  const reach = 90 + ((i * 37) % 70);
  return {
    x: Math.cos(angle) * reach,
    y: Math.sin(angle) * reach * 0.7 - 30,
    rotate: ((i * 53) % 360) - 180,
    colour: COLOURS[i % COLOURS.length],
    shape: i % 3,
  };
});

export const CELEBRATED_KEY = "fieldbook.celebrated";

/** Once per run, never on reload: true the first time it's asked for a run id. */
export function shouldCelebrate(runId: string | number): boolean {
  try {
    const seen = new Set<string>(JSON.parse(localStorage.getItem(CELEBRATED_KEY) ?? "[]"));
    if (seen.has(String(runId))) return false;
    seen.add(String(runId));
    localStorage.setItem(CELEBRATED_KEY, JSON.stringify([...seen].slice(-200)));
    return true;
  } catch {
    return true;
  }
}

export function Celebration({ play, label = "Search complete" }: { play: boolean; label?: string }) {
  const reduce = useReducedMotion();
  // The confetti flies once per play; it's spent until play turns off and on again.
  const [spent, setSpent] = useState(false);
  if (!play && spent) setSpent(false);
  const burst = play && !spent;

  useEffect(() => {
    if (!play) return;
    playSound("done");
    const done = setTimeout(() => setSpent(true), 1400);
    return () => clearTimeout(done);
  }, [play]);

  // Inline beside what finished (the activity bar): the stamp never covers the map.
  return (
    <span aria-hidden="true" className="pointer-events-none relative inline-flex shrink-0 items-center justify-center">
      <AnimatePresence>
        {burst && !reduce
          ? PIECES.map((piece, i) => (
              <motion.span
                key={i}
                className={["absolute top-1/2 left-1/2 block", piece.shape === 0 ? "h-2.5 w-1.5 rounded-[2px]" : piece.shape === 1 ? "size-2 rounded-pill" : "h-1.5 w-3 rounded-[2px]"].join(" ")}
                style={{ background: piece.colour, boxShadow: "0 0 0 1.5px var(--fb-outline)" }}
                initial={{ x: 0, y: 0, rotate: 0, opacity: 1, scale: 0.6 }}
                animate={{ x: piece.x, y: [0, piece.y, piece.y + 70], rotate: piece.rotate, opacity: [1, 1, 0], scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.2, ease: ease.enter, times: [0, 0.55, 1] }}
              />
            ))
          : null}
      </AnimatePresence>
      <AnimatePresence>
        {play ? (
          <motion.span
            key="stamp"
            className="sticker rounded-md bg-mint px-3 py-1.5 font-display text-base font-extrabold tracking-[0.06em] whitespace-nowrap text-on-accent uppercase"
            style={{ ["--fb-accent" as string]: "var(--fb-mint)" }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.8, rotate: -14 }}
            animate={{ opacity: 1, scale: 1, rotate: -6 }}
            exit={{ opacity: 0, transition: { duration: duration.fast } }}
            transition={reduce ? { duration: duration.fast } : springs.bouncy}
          >
            {label}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}
