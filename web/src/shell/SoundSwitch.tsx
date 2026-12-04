import { ToggleButton } from "react-aria-components";
import { setSoundEnabled, useSoundEnabled } from "../lib/sound";

/** Tiny sounds for a finished search and an error: off until switched on here. */
export function SoundSwitch({ showLabel = false }: { showLabel?: boolean }) {
  const on = useSoundEnabled();
  return (
    <ToggleButton
      isSelected={on}
      onChange={setSoundEnabled}
      className="press flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-pill border-2 border-ink bg-surface px-2 text-[0.8125rem] font-semibold not-data-[selected]:data-[hovered]:bg-paper-2 data-[selected]:bg-navy data-[selected]:text-on-navy"
    >
      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path d="M3 8h3l4-3.5v11L6 12H3z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        {on ? (
          <path d="M13 7.2a4 4 0 0 1 0 5.6M15.3 5a7 7 0 0 1 0 10" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        ) : (
          <path d="M13.2 7.6l4.6 4.8M17.8 7.6l-4.6 4.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        )}
      </svg>
      {/* The name stays "Sounds"; on or off is the button's pressed state. */}
      <span className={showLabel ? "" : "sr-only"}>Sounds</span>
    </ToggleButton>
  );
}
