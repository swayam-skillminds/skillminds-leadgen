import { Link, useNavigate } from "@tanstack/react-router";
import { useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { burst } from "../motion/burst";
import { typing } from "../motion/tokens";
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

export function useTypedPlaceholder(active: boolean) {
  const reduce = useReducedMotion();
  const [text, setText] = useState(EXAMPLES[0]);
  useEffect(() => {
    if (!active || reduce) return;
    // Hold the example, erase it character by character, type the next one, and so on
    // (the typing tokens: erasing is quicker than typing).
    let example = 0;
    let length = EXAMPLES[0].length;
    let timer = 0;
    const step = (phase: "hold" | "erase" | "type") => {
      if (phase === "hold") {
        timer = window.setTimeout(() => step("erase"), typing.hold * 1000);
        return;
      }
      if (phase === "erase") {
        length = Math.max(0, length - 1);
        setText(EXAMPLES[example].slice(0, length));
        if (length === 0) example = (example + 1) % EXAMPLES.length;
        timer = window.setTimeout(() => step(length === 0 ? "type" : "erase"), typing.erase * 1000);
        return;
      }
      length += 1;
      setText(EXAMPLES[example].slice(0, length));
      timer = window.setTimeout(() => step(length >= EXAMPLES[example].length ? "hold" : "type"), typing.char * 1000);
    };
    step("hold");
    return () => {
      window.clearTimeout(timer);
      setText(EXAMPLES[0]);
    };
  }, [active, reduce]);
  // A finished example ends with an ellipsis, as placeholders should.
  const shown = reduce ? EXAMPLES[0] : text;
  return EXAMPLES.includes(shown) ? `${shown}…` : shown;
}

export function BriefInput({
  defaultValue = "",
  tail = "right",
  onActivity,
  onSubmitted,
  readyMade = true,
}: {
  defaultValue?: string;
  /** Which side the bubble's tail points to (towards Pip). */
  tail?: "right" | "left" | "none";
  /** Told when the visitor starts or stops typing (Pip thinks while they type). */
  onActivity?: (typing: boolean) => void;
  onSubmitted?: () => void;
  /** Offer the ready-made searches inside the bubble (the welcome page). */
  readyMade?: boolean;
}) {
  const id = useId();
  const navigate = useNavigate();
  const [value, setValue] = useState(defaultValue);
  const [focused, setFocused] = useState(false);
  const [empty, setEmpty] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const hintId = `${id}-hint`;
  const placeholder = useTypedPlaceholder(!focused && value === "");

  return (
    <form
      role="search"
      aria-label="Start a search"
      className="relative"
      onSubmit={(event) => {
        event.preventDefault();
        if (!value.trim()) {
          // An empty brief says so where the visitor is looking, and keeps them in the field.
          setEmpty(true);
          input.current?.focus();
          return;
        }
        // A small burst from the button as Pip sets off (it outlives the page change).
        burst(event.currentTarget.querySelector("button[type=submit]"));
        onSubmitted?.();
        void navigate({ to: "/new", search: { brief: value.trim() } });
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
            ref={input}
            id={id}
            name="brief"
            value={value}
            autoComplete="off"
            maxLength={500}
            aria-invalid={empty || undefined}
            aria-describedby={hintId}
            onChange={(event) => {
              setValue(event.target.value);
              setEmpty(false);
              onActivity?.(event.target.value.length > 0);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              onActivity?.(false);
            }}
            placeholder={placeholder}
            className="shake-invalid min-h-14 min-w-0 flex-1 rounded-md border-2 border-rule-strong bg-paper px-4 text-lg placeholder:text-ink-2 focus-visible:border-navy"
          />
          <button type="submit" className={buttonClass("primary", "lg")}>
            Start exploring
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <p id={hintId} aria-live="polite" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1 pt-3 text-[0.875rem] text-ink-2">
          <span className={empty ? "font-semibold text-tangerine-deep" : ""}>
            {empty ? "Type a few words first, like “Wedding caterers in Pune”." : "A sentence is enough: who, and where."}
          </span>
          {readyMade ? (
            <Link to="/new" hash="ready-made" onClick={onSubmitted} className={buttonClass("secondary", "md", "min-h-10 px-4 text-sm")}>
              Try a ready-made search
            </Link>
          ) : null}
        </p>
      </div>
    </form>
  );
}
