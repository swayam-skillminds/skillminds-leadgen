import { PRODUCT_NAME } from "./name";

// The mark (A.3): a 3x3 survey grid with some cells filled. Three fill patterns are on
// the specimen for the user's choice; "transect" is the default until then.
export type MarkVariant = "transect" | "progress" | "corner";

export const MARK_FILLS: Record<MarkVariant, [number, number][]> = {
  // A diagonal line of sight across the grid, plus the cell it started from.
  transect: [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 2],
  ],
  // The grid filling in plan order: five of nine units done.
  progress: [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 0],
    [1, 1],
  ],
  // A surveyor's corner: two sides of the plot taken.
  corner: [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
    [2, 2],
  ],
};

export function Mark({
  variant = "transect",
  size = 20,
  title,
}: {
  variant?: MarkVariant;
  size?: number;
  title?: string;
}) {
  // Nine separate plots with a gap between them, so filled and empty cells never merge.
  const cell = 5.4;
  const step = 7;
  const filled = new Set(MARK_FILLS[variant].map(([r, c]) => `${r}-${c}`));
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      className="shrink-0"
    >
      {[0, 1, 2].flatMap((r) =>
        [0, 1, 2].map((c) =>
          filled.has(`${r}-${c}`) ? (
            <rect key={`${r}-${c}`} x={0.3 + c * step} y={0.3 + r * step} width={cell} height={cell} fill="currentColor" />
          ) : (
            <rect
              key={`${r}-${c}`}
              x={0.3 + c * step + 0.5}
              y={0.3 + r * step + 0.5}
              width={cell - 1}
              height={cell - 1}
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
            />
          ),
        ),
      )}
    </svg>
  );
}

/** The lockup: the mark beside the wordmark, in the UI typeface. */
export function Wordmark({ variant, size = 20 }: { variant?: MarkVariant; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2" style={{ fontSize: size * 0.9 }}>
      <Mark variant={variant} size={size} />
      <span className="font-semibold tracking-[0.01em]">{PRODUCT_NAME}</span>
    </span>
  );
}
