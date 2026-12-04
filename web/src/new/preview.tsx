// A preview run, shared by the New search rail (UI-2) and the first-run setup (UI-6): queue it
// (POST /preview), follow the run until its sample is stored, then show what turned up and the
// corrected estimate. Every number is the API's.
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, unwrap, type Schemas } from "../api/client";
import { Pip } from "../brand/Pip";
import { formatDuration, MIDPOINT } from "../lib/format";

type Run = Schemas["Run"];

export interface SampleRow {
  id: number;
  name: string;
  area?: string | null;
  place?: string | null;
  category?: string | null;
  phone?: string | null;
  website?: string | null;
}

export interface PreviewData {
  sample?: SampleRow[];
  estimate?: { p50_seconds?: number; p90_seconds?: number; calibrated?: { p50_seconds: number; p90_seconds: number } | null };
}

const FINISHED = new Set(["completed", "failed", "cancelled"]);

/** The sample's length: the API's own default (about two minutes). */
export const PREVIEW_SECONDS = 120;

/** A preview is over once it ended and, if it completed, its sample is on the run: the worker
 * stores the sample just after the run reaches "completed" (given up after 30 s). */
export function settled(run: Run) {
  if (!FINISHED.has(run.status)) return false;
  if (run.status !== "completed" || run.preview) return true;
  return Boolean(run.finished_at) && Date.now() - Date.parse(run.finished_at!) > 30_000;
}

/** Start a preview of a run-config document and follow it to its sample. */
export function usePreviewRun() {
  const [runId, setRunId] = useState<number | null>(null);
  const start = useMutation({
    mutationFn: (document: unknown) => unwrap(api.POST("/api/v1/preview", { body: { config: document as never, seconds: PREVIEW_SECONDS } })),
    onSuccess: (run) => setRunId(run.id),
  });
  const run = useQuery({
    queryKey: ["runs", runId, "preview"],
    queryFn: () => unwrap(api.GET("/api/v1/runs/{run_id}", { params: { path: { run_id: runId! } } })),
    enabled: runId !== null,
    refetchInterval: (query) => (query.state.data && settled(query.state.data as Run) ? false : 1500),
  });
  const data = run.data as Run | undefined;
  const finished = data ? settled(data) : false;
  return { start, run, runId, data, finished, canStart: !runId || finished };
}

/** While the preview is queued or running: Pip and what is happening, in words. */
export function PreviewProgress({ data }: { data: Run | undefined }) {
  return (
    <div role="status" className="flex items-center gap-3">
      <Pip state={data?.status === "running" ? "exploring" : "thinking"} size={56} />
      <p>
        {data?.status === "running" ? "Pip is out sampling…" : data?.status === "queued" ? "Waiting for the worker to pick it up…" : "Starting the preview…"}
        {data?.units_total ? ` ${data.units_done} of ${data.units_total} parts done.` : ""}
      </p>
    </div>
  );
}

function sampleLine(row: SampleRow) {
  return [row.category, row.area ?? row.place].filter(Boolean).join(MIDPOINT);
}

/** The finished preview: why it stopped (if it did), the corrected time and the sample. */
export function PreviewOutcome({ data, firstGuess, stale = false }: { data: Run; firstGuess?: number | null; stale?: boolean }) {
  const preview = (data.preview ?? null) as PreviewData | null;
  const est = preview?.estimate;
  const corrected = est?.calibrated ?? (est?.p50_seconds != null ? { p50_seconds: est.p50_seconds, p90_seconds: est.p90_seconds ?? est.p50_seconds } : null);
  return (
    <div className="grid gap-3" data-testid="preview-result">
      {stale ? <p className="text-sm font-semibold">You changed the search since this preview.</p> : null}
      {data.status !== "completed" ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          The preview {data.status === "failed" ? `failed: ${data.error ?? "no reason given"}` : "was cancelled"}.
        </p>
      ) : null}
      {corrected ? (
        <p>
          After the preview, the whole search takes about <span className="font-display text-xl font-extrabold">{formatDuration(corrected.p50_seconds)}</span>
          {corrected.p90_seconds > corrected.p50_seconds ? <span className="text-ink-2"> (up to {formatDuration(corrected.p90_seconds)})</span> : null}
          {firstGuess != null ? <span className="text-ink-2">; the first guess was {formatDuration(firstGuess)}.</span> : "."}
        </p>
      ) : null}
      {preview?.sample?.length ? (
        <>
          <p className="font-semibold">{preview.sample.length === 1 ? "1 find in the sample:" : `${preview.sample.length} finds in the sample, the best first:`}</p>
          <ol className="grid gap-1.5 text-sm" data-testid="preview-sample">
            {preview.sample.slice(0, 8).map((row) => (
              <li key={row.id} className="rounded-md border border-rule bg-paper px-3 py-2">
                <span className="font-semibold">{row.name}</span>
                {sampleLine(row) ? <span className="text-ink-2">{`${MIDPOINT}${sampleLine(row)}`}</span> : null}
                {row.phone || row.website ? <span className="block text-ink-2 [overflow-wrap:anywhere]">{[row.phone, row.website].filter(Boolean).join(MIDPOINT)}</span> : null}
              </li>
            ))}
          </ol>
        </>
      ) : data.status === "completed" ? (
        <p>The sample found nothing. That happens on a small slice; the full search covers far more.</p>
      ) : null}
    </div>
  );
}
