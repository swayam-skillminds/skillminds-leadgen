// A score as the workbook paints it (lib/score.ts): the API's number on its colour-scale fill.
// `part` is the Fit / Intent / Reach scale (0, 50, 100); the overall score uses 10, 40, 75.
// Its meaning comes from the column header or the label beside it; colour only adds.
import { scoreStyle } from "../lib/score";

export function ScoreChip({ score, scale = "score" }: { score: number | null | undefined; scale?: "score" | "part" }) {
  if (score == null) {
    return (
      <span className="text-ink-2">
        <span aria-hidden="true">{"–"}</span>
        <span className="sr-only">none</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex justify-center rounded-pill py-0.5 font-semibold tabular ${scale === "part" ? "min-w-9 px-1.5 text-[0.875rem]" : "min-w-12 px-2.5"}`}
      style={scoreStyle(score, scale)}
    >
      {score.toFixed(scale === "part" ? 0 : 1)}
    </span>
  );
}
