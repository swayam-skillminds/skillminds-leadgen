// The logo directions explored in UI-8 (shown on /specimen beside the shipped mark, with why
// each lost). Not used anywhere else. Tokens only, like the real mark.

/** A: Route tiles. The R-1 sticker grid, redrawn: the expedition's dotted route crosses the
 * 3×3 map and ends at a flag. Lost: at 16 px the route and the flag merge into noise, and it
 * reads as a game board rather than a map. */
export function RouteMark({ size = 32 }: { size?: number }) {
  const cells = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => ({ r, c })));
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false" className="shrink-0">
      <rect x="2" y="2" width="28" height="28" rx="7" fill="var(--fb-surface)" stroke="var(--fb-outline)" strokeWidth="2.5" />
      {cells.map(({ r, c }) => (
        <rect key={`${r}${c}`} x={6.2 + c * 7} y={6.2 + r * 7} width="5.6" height="5.6" rx="1.4" fill="var(--fb-rule)" />
      ))}
      <path d="M9 23 C 9 16, 16 16, 16 12.5 S 22 9, 23 9" fill="none" stroke="var(--fb-tangerine-deep)" strokeWidth="1.8" strokeDasharray="0.1 3" strokeLinecap="round" />
      <path d="M23 13 V5.5 l4 1.6 -4 1.6" fill="var(--fb-navy)" stroke="var(--fb-ink)" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

/** C: The field notebook. A notebook with a ribbon bookmark and a route sketched on its page.
 * Lost: the most literal of the three (it says "book", not "field"), and at 16 px it is a
 * plain rectangle; it also competes with the workbook illustration on the welcome page. */
export function NotebookMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false" className="shrink-0">
      <rect x="4" y="2.5" width="23" height="27" rx="4" fill="var(--fb-surface)" stroke="var(--fb-outline)" strokeWidth="2.5" />
      <path d="M9 2.5v27" stroke="var(--fb-outline)" strokeWidth="2" />
      <path d="M13 11h9M13 15h9M13 19h6" stroke="var(--fb-rule-strong)" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M21 2.5v9l2.5-2 2.5 2v-9" fill="var(--fb-navy)" stroke="var(--fb-ink)" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="19" cy="23.5" r="1.8" fill="var(--fb-sunflower)" stroke="var(--fb-ink)" strokeWidth="1" />
    </svg>
  );
}
