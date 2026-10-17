import { useEffect, useReducer, useState } from "react";
import { api, unwrap } from "../api/client";
import { EVENT_TYPES, FINAL_RUN_STATES, type RunEvent } from "../api/events";
import { applyEvents, fromRunUnit, liveGrid, type LiveGrid } from "./model";
import type { GridUnit, PostProgress } from "./types";

type Action = { type: "reset"; grid: LiveGrid } | { type: "events"; events: RunEvent[] };

function reducer(state: LiveGrid, action: Action): LiveGrid {
  return action.type === "reset" ? action.grid : applyEvents(state, action.events);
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

export interface LiveGridState {
  grid: LiveGrid;
  status: "loading" | "live" | "ended" | "error";
  error: string | null;
}

/**
 * A run on the grid, live: its checkpoint (GET /runs/{id}/units, /runs/{id}), then its
 * event stream (SSE, replayed from the start and followed). The stream closes after the
 * run's final state; EventSource reconnects on its own after a drop, resuming from the
 * last event id.
 */
export function useLiveGrid(runId: number | null): LiveGridState {
  const [grid, dispatch] = useReducer(reducer, undefined, () => liveGrid());
  const [connection, setConnection] = useState<Omit<LiveGridState, "grid">>({ status: "loading", error: null });

  useEffect(() => {
    if (runId === null) return;
    let closed = false;
    let source: EventSource | null = null;
    const batcher = frameBatcher((events) => dispatch({ type: "events", events }));
    const setStatus = (status: LiveGridState["status"], error: string | null = null) =>
      setConnection({ status, error });

    (async () => {
      try {
        const [units, run] = await Promise.all([
          allUnits(runId),
          unwrap(api.GET("/api/v1/runs/{run_id}", { params: { path: { run_id: runId } } })),
        ]);
        if (closed) return;
        dispatch({ type: "reset", grid: liveGrid(units, (run.post_progress ?? []) as PostProgress[]) });
        source = new EventSource(`/api/v1/runs/${runId}/events`);
        setStatus("live");
        const onEvent = (message: MessageEvent<string>) => {
          let event: RunEvent;
          try {
            event = JSON.parse(message.data) as RunEvent;
          } catch {
            return;
          }
          batcher.push(event);
          if (event.type === "run_state" && FINAL_RUN_STATES.has(event.status)) {
            source?.close();
            setStatus("ended");
          }
        };
        for (const type of EVENT_TYPES) source.addEventListener(type, onEvent as EventListener);
        source.onerror = () => {
          if (source?.readyState === EventSource.CLOSED) setStatus("error", "The live connection to this run closed.");
        };
      } catch (caught) {
        if (!closed) setStatus("error", caught instanceof Error ? caught.message : String(caught));
      }
    })();

    return () => {
      closed = true;
      source?.close();
      batcher.dispose();
    };
  }, [runId]);

  return { grid, ...connection };
}
