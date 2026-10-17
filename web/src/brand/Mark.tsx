import { PRODUCT_NAME } from "./name";

// The mark (docs/ui-design-direction.md §2): the 3×3 survey grid as a sticker, drawn like
// Pip (ink outline, flat fills). Four tiles mark the expedition's route across the map, in
// the four accents; the rest are still unexplored.
export const MARK_ROUTE: { r: number; c: number; fill: string }[] = [
  { r: 2, c: 0, fill: "var(--fb-mint)" },
  { r: 1, c: 0, fill: "var(--fb-sky)" },
  { r: 1, c: 1, fill: "var(--fb-sunflower)" },
  { r: 0, c: 2, fill: "var(--fb-tangerine)" },
];

export function Mark({ size = 28, title }: { size?: number; title?: string }) {
  const filled = new Map(MARK_ROUTE.map((tile) => [`${tile.r}-${tile.c}`, tile.fill]));
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      className="shrink-0"
    >
      <rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="var(--fb-surface)" stroke="var(--fb-outline)" strokeWidth="2.5" />
      {[0, 1, 2].flatMap((r) =>
        [0, 1, 2].map((c) => {
          const fill = filled.get(`${r}-${c}`);
          return (
            <rect
              key={`${r}-${c}`}
              x={6 + c * 7.2}
              y={6 + r * 7.2}
              width="5.6"
              height="5.6"
              rx="1.6"
              fill={fill ?? "var(--fb-rule)"}
              stroke={fill ? "var(--fb-outline)" : "none"}
              strokeWidth="1.2"
              data-tile={fill ? "route" : "unexplored"}
            />
          );
        }),
      )}
    </svg>
  );
}

/** The lockup: the mark beside the wordmark, set in the display face. */
export function Wordmark({ size = 28, compact = false }: { size?: number; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5" style={{ fontSize: size * 0.82 }}>
      <Mark size={size} />
      {/* compact: on the narrowest phones the header keeps the mark only (the link is named). */}
      <span translate="no" className={`font-display leading-none font-extrabold tracking-[-0.035em] ${compact ? "max-[379px]:hidden" : ""}`}>{PRODUCT_NAME}</span>
    </span>
  );
}
