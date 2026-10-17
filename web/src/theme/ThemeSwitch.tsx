import { motion } from "motion/react";
import { useId } from "react";
import { ToggleButton, ToggleButtonGroup, type Key } from "react-aria-components";
import { springs } from "../motion/tokens";
import { useTheme, type ThemeChoice } from "./theme";

// The day/night switch (a "night expedition"): Auto follows the system. The knob springs to
// the chosen option; each option keeps its own icon and name, so the choice never rests on
// colour alone.
function Icon({ choice }: { choice: ThemeChoice }) {
  const common = { width: 18, height: 18, viewBox: "0 0 20 20", "aria-hidden": true, focusable: false } as const;
  if (choice === "light")
    return (
      <svg {...common}>
        <circle cx="10" cy="10" r="4" fill="var(--fb-sunflower)" stroke="currentColor" strokeWidth="1.8" />
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M10 1.8v2M10 16.2v2M1.8 10h2M16.2 10h2M4.2 4.2l1.4 1.4M14.4 14.4l1.4 1.4M4.2 15.8l1.4-1.4M14.4 5.6l1.4-1.4" />
        </g>
      </svg>
    );
  if (choice === "dark")
    return (
      <svg {...common}>
        <path d="M15.5 12.6A6.5 6.5 0 0 1 7.4 4.5a6.5 6.5 0 1 0 8.1 8.1Z" fill="var(--fb-sky)" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M14.5 3.5l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z" fill="currentColor" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 3a7 7 0 0 1 0 14Z" fill="currentColor" />
    </svg>
  );
}

const CHOICES: { id: ThemeChoice; label: string; hint: string }[] = [
  { id: "system", label: "Auto", hint: "Follows your system" },
  { id: "light", label: "Day", hint: "Day theme" },
  { id: "dark", label: "Night", hint: "Night theme" },
];

export function ThemeSwitch({ showLabels = false }: { showLabels?: boolean }) {
  const { choice, setChoice } = useTheme();
  // One knob per switch: a shared layoutId would let two switches steal each other's knob.
  const knob = useId();
  return (
    <ToggleButtonGroup
      aria-label="Theme"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[choice]}
      onSelectionChange={(keys: Set<Key>) => {
        const [key] = [...keys];
        if (key) setChoice(key as ThemeChoice);
      }}
      className="relative flex rounded-pill border-2 border-ink bg-surface p-0.5"
    >
      {CHOICES.map(({ id, label, hint }) => (
        <ToggleButton
          key={id}
          id={id}
          aria-label={label}
          className="press relative flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-pill px-2 text-[0.8125rem] font-semibold text-ink-2 data-[hovered]:text-ink data-[selected]:text-on-navy"
        >
          {({ isSelected }) => (
            <>
              {isSelected ? (
                <motion.span
                  layoutId={knob}
                  className="absolute inset-0 rounded-pill bg-navy"
                  transition={springs.snappy}
                  aria-hidden="true"
                />
              ) : null}
              <span className="relative flex items-center gap-1.5" title={hint}>
                <Icon choice={id} />
                <span className={showLabels ? "" : "sr-only"}>{label}</span>
              </span>
            </>
          )}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
