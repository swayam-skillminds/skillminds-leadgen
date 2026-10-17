// Pip's face at icon size, for the system status (its mood mirrors health). The moods
// differ by shape (eyes, brows, a sweat drop, a dotted ring), never by colour alone.
export type Mood = "ok" | "attention" | "down" | "checking";

export function PipFace({ mood, size = 22 }: { mood: Mood; size?: number }) {
  const outline = "var(--fb-outline)";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="shrink-0" data-mood={mood}>
      <circle
        cx="12"
        cy="13"
        r="9"
        fill={mood === "checking" ? "var(--fb-surface)" : "var(--fb-sunflower)"}
        stroke={outline}
        strokeWidth="1.8"
        strokeDasharray={mood === "checking" ? "2.4 2" : undefined}
      />
      {/* hat brim */}
      <path d="M3.5 7.5 Q12 3.5 20.5 7.5" fill="none" stroke={outline} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M7 6.2 Q8 1.8 12 1.8 Q16 1.8 17 6.2" fill="var(--fb-mint)" stroke={outline} strokeWidth="1.6" strokeLinejoin="round" />
      {mood === "ok" ? (
        <g fill="none" stroke={outline} strokeWidth="1.7" strokeLinecap="round">
          <path d="M8 12.5 q1.3 -1.8 2.6 0" />
          <path d="M13.4 12.5 q1.3 -1.8 2.6 0" />
          <path d="M9.5 16 q2.5 2 5 0" />
        </g>
      ) : null}
      {mood === "attention" ? (
        <g fill={outline}>
          <circle cx="9.3" cy="11.8" r="1.4" />
          <circle cx="14.7" cy="11.8" r="1.4" />
          <path d="M9.5 16.6 h5" stroke={outline} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M18.5 3 v3.4 M18.5 8.2 v0.4" stroke="var(--fb-tangerine-deep)" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      ) : null}
      {mood === "down" ? (
        <g fill="none" stroke={outline} strokeWidth="1.7" strokeLinecap="round">
          <path d="M7.8 10.6 l2.6 2.6 M10.4 10.6 l-2.6 2.6" />
          <path d="M13.6 10.6 l2.6 2.6 M16.2 10.6 l-2.6 2.6" />
          <path d="M9.5 17.4 q2.5 -2 5 0" />
        </g>
      ) : null}
      {mood === "checking" ? (
        <g fill={outline}>
          <circle cx="8.5" cy="13" r="1.1" />
          <circle cx="12" cy="13" r="1.1" />
          <circle cx="15.5" cy="13" r="1.1" />
        </g>
      ) : null}
    </svg>
  );
}
