// The run page's server state. Every number on the page comes from one of these.
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "../api/client";
import { ENDED_STATUSES } from "../lib/format";

export const runQuery = (runId: number) =>
  queryOptions({
    queryKey: ["runs", runId],
    queryFn: () => unwrap(api.GET("/api/v1/runs/{run_id}", { params: { path: { run_id: runId } } })),
    // Live runs: often (control states, per-source counts). Ended runs don't change.
    refetchInterval: (query) => (query.state.data && ENDED_STATUSES.has(query.state.data.status) ? false : 2000),
  });

export const queueQuery = queryOptions({
  queryKey: ["queue"],
  queryFn: () => unwrap(api.GET("/api/v1/queue")),
  refetchInterval: 3000,
});

export const overviewQuery = (runId: number) =>
  queryOptions({
    queryKey: ["runs", runId, "overview"],
    queryFn: () => unwrap(api.GET("/api/v1/runs/{run_id}/overview", { params: { path: { run_id: runId } } })),
    staleTime: 60_000,
  });

export const failuresQuery = (runId: number, query: { source?: string; reason?: string; offset: number; limit: number }, live: number) =>
  queryOptions({
    queryKey: ["runs", runId, "failures", query, live],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/runs/{run_id}/failures", {
          params: { path: { run_id: runId }, query: { ...query, sort: "-id" } },
        }),
      ),
    placeholderData: keepPreviousData,
  });

export const unitsQuery = (runId: number, query: { status?: string; source?: string; offset: number; limit: number }, version: number) =>
  queryOptions({
    queryKey: ["runs", runId, "units", query, version],
    queryFn: () => unwrap(api.GET("/api/v1/runs/{run_id}/units", { params: { path: { run_id: runId }, query } })),
    placeholderData: keepPreviousData,
  });
