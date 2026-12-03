// A score's fill, as the workbook paints its Score column (export/excel.py: a three-colour
// scale, red at 10, amber at 40, green at 75, blended between). Display only: the score
// itself always comes from the API. Fit / intent / reach columns use 0, 50, 100.
import type { CSSProperties } from "react";

const SCALES = { score: [10, 40, 75], part: [0, 50, 100] } as const;

export function scoreStyle(score: number | null | undefined, scale: keyof typeof SCALES = "score"): CSSProperties {
  if (score == null || !Number.isFinite(score)) return {};
  const [low, mid, high] = SCALES[scale];
  let background: string;
  if (score <= low) background = "var(--fb-score-low)";
  else if (score >= high) background = "var(--fb-score-high)";
  else if (score <= mid) {
    const share = Math.round(((score - low) / (mid - low)) * 100);
    background = `color-mix(in oklab, var(--fb-score-mid) ${share}%, var(--fb-score-low))`;
  } else {
    const share = Math.round(((score - mid) / (high - mid)) * 100);
    background = `color-mix(in oklab, var(--fb-score-high) ${share}%, var(--fb-score-mid))`;
  }
  return { background, color: "var(--fb-on-score)" };
}
