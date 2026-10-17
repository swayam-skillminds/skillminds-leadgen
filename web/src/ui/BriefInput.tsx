import { useNavigate } from "@tanstack/react-router";
import { useReducedMotion } from "motion/react";
import { useEffect, useId, useState } from "react";
import { buttonClass } from "./buttons";

// "Describe who you're looking for": the primary call to action, set in Pip's speech bubble.
// Example prompts type themselves into the placeholder (no numbers in them) and stop the
// moment the field has focus or text; reduced motion shows one example, still.
export const EXAMPLES = [
  "Wedding caterers in Pune",
  "Dental clinics in Austin with a website",
  "Startups hiring React developers in Berlin",
  "Companies that just raised money in London",
  "Restaurants with an outdated website in Nashik",
];

function useTypedPlaceholder(active: boolean) {
  const reduce = useReducedMotion();
  const [text, setText] = useState(EXAMPLES[0]);
  useEffect(() => {
    if (!active || reduce) return;
    // Hold the example (~2.5 s), delete it, type the next one, and so on.
    let example = 0;
    let length = EXAMPLES[0].length;
    let phase: "hold" | "delete" | "type" = "hold";
    let hold = 28;
    const id = setInterval(() => {
      if (phase === "hold") {
        hold -= 1;
        if (hold <= 0) phase = "delete";
        return;
      }
      if (phase === "delete") {
        length = Math.max(0, length - 2);
        if (length === 0) {
          example = (example + 1) % EXAMPLES.length;
          phase = "type";
        }
      } else {
        length += 1;
        if (length >= EXAMPLES[example].length) {
          phase = "hold";
          hold = 28;
        }
      }
      setText(EXAMPLES[example].slice(0, length));
    }, 90);
    return () => {
      clearInterval(id);
      setText(EXAMPLES[0]);
    };
  }, [active, reduce]);
  return reduce ? EXAMPLES[0] : text;
}

export function BriefInput({
  defaultValue = "",
  tail = "right",
  onActivity,
  onSubmitted,
}: {
  defaultValue?: string;
  /** Which side the bubble's tail points to (towards Pip). */
  tail?: "right" | "left" | "none";
  /** Told when the visitor starts or stops typing (Pip thinks while they type). */
  onActivity?: (typing: boolean) => void;
  onSubmitted?: () => void;
}) {
  const id = useId();
  const navigate = useNavigate();
  const [value, setValue] = useState(defaultValue);
  const [focused, setFocused] = useState(false);
  const placeholder = useTypedPlaceholder(!focused && value === "");

  return (
    <form
      role="search"
      aria-label="Start a search"
      className="relative"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmitted?.();
        void navigate({ to: "/new", search: { brief: value.trim() || undefined } });
      }}
    >
      <div className="relative rounded-xl border-[3px] border-ink bg-surface p-3 shadow-lift sm:p-4">
        {tail !== "none" ? (
          // The bubble's tail, pointing at Pip.
          <svg
            aria-hidden="true"
            viewBox="0 0 40 32"
            className={["absolute -top-[26px] h-8 w-10 max-lg:hidden", tail === "right" ? "right-16" : "left-16 -scale-x-100"].join(" ")}
          >
            <path d="M4 31 L28 3 L26 31" fill="var(--fb-surface)" stroke="var(--fb-ink)" strokeWidth="3" strokeLinejoin="round" />
            <path d="M5 31.5 H25" stroke="var(--fb-surface)" strokeWidth="4" />
          </svg>
        ) : null}
        <label htmlFor={id} className="block px-1 pb-2 font-display text-lg font-bold">
          Describe who you’re looking for
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id={id}
            name="brief"
            value={value}
            autoComplete="off"
            maxLength={500}
            onChange={(event) => {
              setValue(event.target.value);
              onActivity?.(event.target.value.length > 0);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              onActivity?.(false);
            }}
            placeholder={placeholder}
            className="min-h-14 min-w-0 flex-1 rounded-md border-2 border-rule-strong bg-paper px-4 text-lg placeholder:text-ink-2 focus-visible:border-navy"
          />
          <button type="submit" className={buttonClass("primary", "lg")}>
            Start exploring
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>
    </form>
  );
}
