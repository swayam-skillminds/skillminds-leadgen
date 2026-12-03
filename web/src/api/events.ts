// Run events as the SSE stream sends them (GET /api/v1/runs/{id}/events). The shapes
// mirror leadscraper/engine/events.py, which the OpenAPI document doesn’t cover (it’s
// a stream); /schema/run-config's `events` has the same schema.
export interface EventBase {
  run_id: number | null;
  seq: number;
  at: string;
}

export type SkipClass = "budget" | "key" | "stop";

export interface RunStateEvent extends EventBase {
  type: "run_state";
  status: string;
  reason: string;
}
export interface UnitStartedEvent extends EventBase {
  type: "unit_started";
  unit: string;
  lead_type: string;
  source: string;
  area: string | null;
  category: string | null;
  expected_seconds: number | null;
}
export interface UnitFinishedEvent extends EventBase {
  type: "unit_finished";
  unit: string;
  lead_type: string;
  source: string;
  status: string;
  found: number;
  new: number;
  merged: number;
  seconds: number;
  error: string;
}
export interface UnitSkippedEvent extends EventBase {
  type: "unit_skipped";
  unit: string;
  lead_type: string;
  source: string;
  reason: string;
  skip_class: SkipClass | null;
}
export interface PostProgressEvent extends EventBase {
  type: "post_progress";
  lead_type: string;
  done: number;
  total: number | null;
  status: "running" | "done" | "skipped" | "failed";
  step: string;
}
/** The runner's numbers after each unit: what's done, what's new, and the time left
 * (`eta_*`: remaining seconds, p50 / p90; `budget_remaining_seconds` with a time limit). */
export interface ProgressEvent extends EventBase {
  type: "progress";
  units_done: number;
  units_total: number;
  units_skipped: number;
  new: number;
  merged: number;
  elapsed_seconds: number;
  eta_p50_seconds: number | null;
  eta_p90_seconds: number | null;
  budget_remaining_seconds: number | null;
}
/** What the run is doing now, in the runner's words ("website enrichment: 40/310"). */
export interface ActivityEvent extends EventBase {
  type: "activity";
  phase: string;
  text: string;
  lead_type: string | null;
}
export interface FailureEvent extends EventBase {
  type: "failure";
  source: string;
  reason: string;
  detail: string;
  url: string | null;
}
export interface OtherEvent extends EventBase {
  type:
    | "plan"
    | "ai_spend"
    | "sleep_detected"
    | "run_finished";
  [field: string]: unknown;
}

export type RunEvent =
  | RunStateEvent
  | UnitStartedEvent
  | UnitFinishedEvent
  | UnitSkippedEvent
  | PostProgressEvent
  | ProgressEvent
  | ActivityEvent
  | FailureEvent
  | OtherEvent;

export const EVENT_TYPES: RunEvent["type"][] = [
  "run_state",
  "plan",
  "unit_started",
  "unit_finished",
  "unit_skipped",
  "progress",
  "activity",
  "post_progress",
  "failure",
  "ai_spend",
  "sleep_detected",
  "run_finished",
];

/** Statuses after which the client stops following. The server also ends the stream
 * when a run goes back to `queued` (a preview cut in); EventSource then reconnects
 * with Last-Event-ID and picks the run up again when it resumes. */
export const FINAL_RUN_STATES = new Set(["completed", "failed", "cancelled", "paused"]);
