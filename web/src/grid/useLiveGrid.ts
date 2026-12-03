import { useEffect, useReducer, useRef, useState } from "react";
import { api, unwrap } from "../api/client";
import { EVENT_TYPES, FINAL_RUN_STATES, type ActivityEvent, type ProgressEvent, type RunEvent } from "../api/events";
import { applyEvents, fromRunUnit, liveGrid, type LiveGrid } from "./model";
import type { GridUnit, PostProgress } from "./types";

/** A run as the page follows it: the grid, plus the runner's latest numbers and words. */
export interface RunLive {
  grid: LiveGrid;
  /** The newest `progress` event: units done, new, time so far, time left (p50 / p90). */
  progress: ProgressEvent | null;
  /** The newest `activity` event: what the run is doing now, in the runner's words. */
  activity: ActivityEvent | null;
  /** `failure` events seen (history and live): a cue to refresh the failures list. */
  failures: number;
}

export function runLive(grid: LiveGrid = liveGrid()): RunLive {
  return { grid, progress: null, activity: null, failures: 0 };
}

/** Applies a batch of events: the grid's part (model.applyEvents) and the run's numbers. */
export function applyRunEvents(state: RunLive, events: RunEvent[]): RunLive {
  const grid = applyEvents(state.grid, events);
  let { progress, activity, failures } = state;
  for (const event of events) {
    if (event.seq && event.seq <= state.grid.seq) continue;
    if (event.type === "progress") progress = event;
    else if (event.type === "activity") activity = event;
    else if (event.type === "failure") failures += 1;
  }
  if (grid === state.grid && progress === state.progress && activity === state.activity && failures === state.failures) {
    return state;
  }
  return { grid, progress, activity, failures };
}

/**
 * A reopened run: its checkpoint (the units' states as stored, which is authoritative) plus
 * what its event history says that the checkpoint doesn't: the latest numbers, activity,
 * post-discovery bands and run state. Unit events in the history are not replayed onto the
 * checkpoint: it already holds their outcome, and a resumed run's earlier attempt would
 * otherwise mark units it is about to redo.
 */
export function foldHistory(history: RunEvent[], checkpoint: LiveGrid): RunLive {
  const state = applyRunEvents(runLive(checkpoint), history.filter((event) => !event.type.startsWith("unit_")));
  const last = history.reduce((max, event) => Math.max(max, event.seq || 0), 0);
  return { ...state, grid: { ...state.grid, seq: Math.max(state.grid.seq, last) } };
}

type Action = { type: "reset"; state: RunLive } | { type: "events"; events: RunEvent[] };

function reducer(state: RunLive, action: Action): RunLive {
  return action.type === "reset" ? action.state : applyRunEvents(state, action.events);
}

/**
 * Buffers events and hands them over once per animation frame, so a burst (a replay,
 * or 648 units finishing) costs one render, not one per event.
 */
export function frameBatcher(flush: (events: RunEvent[]) => void) {
  let buffer: RunEvent[] = [];
  let scheduled: number | null = null;
  const schedule =
    typeof requestAnimationFrame === "function"
      ? (fn: () => void) => requestAnimationFrame(fn)
      : (fn: () => void) => setTimeout(fn, 16) as unknown as number;
  const cancel =
    typeof cancelAnimationFrame === "function" ? cancelAnimationFrame : (id: number) => clearTimeout(id);
  return {
    push(event: RunEvent) {
      buffer.push(event);
      if (scheduled === null) {
        scheduled = schedule(() => {
          scheduled = null;
          const events = buffer;
          buffer = [];
          flush(events);
        });
      }
    },
    dispose() {
      if (scheduled !== null) cancel(scheduled);
      scheduled = null;
      buffer = [];
    },
  };
}

async function allUnits(runId: number): Promise<GridUnit[]> {
  const units: GridUnit[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await unwrap(
      api.GET("/api/v1/runs/{run_id}/units", { params: { path: { run_id: runId }, query: { limit: 500, offset } } }),
    );
    units.push(...page.items.map(fromRunUnit));
    if (offset + page.items.length >= page.total || page.items.length === 0) return units;
  }
}

const HISTORY_PAGE = 5000;

/** Every event the run has recorded so far (GET /runs/{id}/events/history), in pages. */
async function allEvents(runId: number, from = 0): Promise<RunEvent[]> {
  const events: RunEvent[] = [];
  for (let after = from; ; ) {
    const page = (await unwrap(
      api.GET("/api/v1/runs/{run_id}/events/history", { params: { path: { run_id: runId }, query: { after, limit: HISTORY_PAGE } } }),
    )) as unknown as RunEvent[];
    events.push(...page);
    if (page.length < HISTORY_PAGE) return events;
    after = page[page.length - 1].seq;
  }
}

export interface LiveGridState extends RunLive {
  status: "loading" | "live" | "ended" | "error";
  error: string | null;
}

/**
 * A run on the grid, live. Opening it replays what happened (the event history), then its
 * checkpoint (GET /runs/{id}/units, read after the history so it is at least as new), then
 * follows the event stream (SSE) from the last event already seen.
 *
 * `streamKey` says when to follow: null = don't (the run has ended or is paused); a new
 * value = connect again from where the page is (a paused run resumed). The stream closes
 * itself after a final run state; EventSource reconnects on its own after a drop (or when
 * the server ends the stream for a preview cutting in), resuming from the last event id.
 * When the caller stops following before the stream said the run ended (its status poll saw
 * the end first), the page catches up from the history, so the last units still land.
 */
export function useLiveGrid(runId: number | null, streamKey: string | null = "live"): LiveGridState {
  const [state, dispatch] = useReducer(reducer, undefined, () => runLive());
  // Set only from callbacks: a load or stream error, and the stream key whose stream ended.
  const [error, setError] = useState<{ runId: number; message: string } | null>(null);
  const [endedKey, setEndedKey] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<number | null>(null);
  const seq = useRef(0);
  const followed = useRef<string | null>(null);
  const current = useRef(runId);
  useEffect(() => {
    current.current = runId;
  }, [runId]);

  useEffect(() => {
    seq.current = state.grid.seq;
  }, [state.grid.seq]);

  useEffect(() => {
    if (runId === null) return;
    let closed = false;
    (async () => {
      try {
        const history = await allEvents(runId);
        const [units, run] = await Promise.all([
          allUnits(runId),
          unwrap(api.GET("/api/v1/runs/{run_id}", { params: { path: { run_id: runId } } })),
        ]);
        if (closed) return;
        const next = foldHistory(history, liveGrid(units, (run.post_progress ?? []) as PostProgress[]));
        seq.current = next.grid.seq;
        dispatch({ type: "reset", state: next });
        setLoaded(runId);
      } catch (caught) {
        if (!closed) setError({ runId, message: caught instanceof Error ? caught.message : String(caught) });
      }
    })();
    return () => {
      closed = true;
    };
  }, [runId]);

  useEffect(() => {
    if (runId === null || loaded !== runId || streamKey === null) return;
    const batcher = frameBatcher((events) => dispatch({ type: "events", events }));
    const source = new EventSource(`/api/v1/runs/${runId}/events?after=${seq.current}`);
    const onEvent = (message: MessageEvent<string>) => {
      let event: RunEvent;
      try {
        event = JSON.parse(message.data) as RunEvent;
      } catch {
        return;
      }
      batcher.push(event);
      if (event.type === "run_state" && FINAL_RUN_STATES.has(event.status)) {
        source.close();
        setEndedKey(streamKey);
      }
    };
    for (const type of EVENT_TYPES) source.addEventListener(type, onEvent as EventListener);
    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED) setError({ runId, message: "The live connection to this run closed." });
    };
    followed.current = streamKey;
    return () => {
      source.close();
      batcher.dispose();
    };
  }, [runId, loaded, streamKey]);

  // Stopped following a stream that hadn't ended: read what it would still have sent.
  useEffect(() => {
    const was = followed.current;
    if (runId === null || loaded !== runId || streamKey !== null || was === null || endedKey === was) return;
    followed.current = null;
    allEvents(runId, seq.current).then(
      (events) => {
        if (current.current === runId && events.length) dispatch({ type: "events", events });
      },
      () => {}, // the checkpoint on a reload is the fallback; the page stays as it was
    );
  }, [runId, loaded, streamKey, endedKey]);

  let status: LiveGridState["status"];
  if (error && error.runId === runId) status = "error";
  else if (loaded !== runId) status = "loading";
  else if (streamKey === null || endedKey === streamKey) status = "ended";
  else status = "live";
  return { ...state, status, error: status === "error" ? error!.message : null };
}
