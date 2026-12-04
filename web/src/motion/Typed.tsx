import { useReducedMotion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { Pip, type PipState } from "../brand/Pip";
import { typing } from "./tokens";

// Typing (docs/ui-design-direction.md §6): a headline, or Pip's line, types itself in once.
// The whole text is in the DOM from the first paint: the untyped rest keeps its place in
// transparent ink (no layout shift), screen readers and searches read the whole line at
// once, and a caret blinks only while it waits and disappears when the typing is done.
// Reduced motion shows the final text; so do unit tests unless they ask (typingForTests).

const SEEN_KEY = "fieldbook.typed";
let enabled = import.meta.env.MODE !== "test";

/** Unit tests switch typing on to test it (it is off by default under Vitest). */
export function typingForTests(on: boolean) {
  enabled = on;
}

function seenBefore(id: string): boolean {
  try {
    return (sessionStorage.getItem(SEEN_KEY) ?? "").split("|").includes(id);
  } catch {
    return false;
  }
}

function markSeen(id: string) {
  try {
    const seen = (sessionStorage.getItem(SEEN_KEY) ?? "").split("|").filter(Boolean);
    if (!seen.includes(id)) sessionStorage.setItem(SEEN_KEY, [...seen, id].join("|"));
  } catch {
    // a private window: it types again next time, which is harmless
  }
}

/** How many characters of `text` are typed so far. `once`: an id that types only once per
 * browser session (later mounts show the text at once). */
export function useTyping(text: string, { once, delay = 0.15 }: { once?: string; delay?: number } = {}) {
  const reduce = useReducedMotion();
  const [skip] = useState(() => !enabled || Boolean(once && seenBefore(once)));
  const [count, setCount] = useState(() => (skip ? text.length : 0));
  useEffect(() => {
    if (skip || reduce) {
      setCount(text.length);
      return;
    }
    if (once) markSeen(once);
    setCount(0);
    let typed = 0;
    let timer = window.setTimeout(function next() {
      typed += 1;
      setCount(typed);
      if (typed < text.length) timer = window.setTimeout(next, typing.char * 1000);
    }, delay * 1000);
    return () => window.clearTimeout(timer);
  }, [text, skip, reduce, once, delay]);
  return reduce ? text.length : count;
}

/** Text that types itself in once, with a caret. Plain text once typed. */
export function TypedText({ text, once, delay }: { text: string; once?: string; delay?: number }) {
  const count = useTyping(text, { once, delay });
  if (count >= text.length) return <>{text}</>;
  return (
    <>
      {text.slice(0, count)}
      <span aria-hidden="true" className="fb-caret" data-waiting={count === 0 || undefined} data-testid="caret" />
      <span className="fb-untyped">{text.slice(count)}</span>
    </>
  );
}

/** Pip "speaks": a speech bubble beside Pip whose line types itself in once. The line is the
 * view's heading when `heading` is set (so it is read as one). */
export function PipSays({
  text,
  once,
  pose = "idle",
  size = 88,
  heading,
  children,
}: {
  text: string;
  once?: string;
  pose?: PipState;
  size?: number;
  heading?: "h2" | "h3";
  children?: ReactNode;
}) {
  const Line = heading ?? "p";
  return (
    <div className="flex items-end gap-3">
      <Pip state={pose} size={size} className="shrink-0" />
      <div className="relative mb-[0.6rem] min-w-0 rounded-xl border-2 border-ink bg-surface px-4 py-2.5 shadow-sm">
        {/* The tail, pointing down-left at Pip. */}
        <svg aria-hidden="true" viewBox="0 0 24 20" className="absolute -bottom-[14px] left-3 h-4 w-5" focusable="false">
          <path d="M3 1 L5 18 L18 1" fill="var(--fb-surface)" stroke="var(--fb-ink)" strokeWidth="2" strokeLinejoin="round" />
          <path d="M2 0.5 H19" stroke="var(--fb-surface)" strokeWidth="3" />
        </svg>
        <Line className="font-display text-xl leading-snug font-bold">
          <TypedText text={text} once={once} />
        </Line>
        {children}
      </div>
    </div>
  );
}
