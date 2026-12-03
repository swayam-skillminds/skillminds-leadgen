// Server state (TanStack Query). Every query reads the API; nothing is computed here.
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "./client";

export const healthQuery = queryOptions({
  queryKey: ["health"],
  // /health answers 503 when the database is down, with the same body.
  queryFn: async () => {
    const { data, error, response } = await api.GET("/api/v1/health").catch(() => {
      throw new Error("Can’t reach the API. Is `python -m leadscraper api` running?");
    });
    if (data) return data;
    if (response.status === 503 && error) return error as unknown as NonNullable<typeof data>;
    throw new Error(`Health check failed: ${response.status} ${response.statusText}`);
  },
  refetchInterval: 30_000,
});

export const inboxQuery = queryOptions({
  queryKey: ["inbox", { limit: 20 }],
  queryFn: () => unwrap(api.GET("/api/v1/inbox", { params: { query: { limit: 20 } } })),
  refetchInterval: 30_000,
});

export const leadTypesQuery = queryOptions({
  queryKey: ["catalog", "lead-types"],
  queryFn: () => unwrap(api.GET("/api/v1/catalog/lead-types")),
  staleTime: 5 * 60_000,
});

export const presetsQuery = queryOptions({
  queryKey: ["presets"],
  queryFn: () => unwrap(api.GET("/api/v1/presets")),
  staleTime: 5 * 60_000,
});

/** The newest searches for Home: real runs, newest first (GET /runs). */
export const recentRunsQuery = queryOptions({
  queryKey: ["runs", { recent: 6 }],
  queryFn: () => unwrap(api.GET("/api/v1/runs", { params: { query: { kind: "run", sort: "-created_at", limit: 6 } } })),
  refetchInterval: 15_000,
});
