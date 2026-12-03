// Server state for projects, records and organisations (UI-4). Every number on these
// screens comes from one of these queries; the browser filters, sorts and scores nothing.
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "../api/client";

export const PAGE_SIZE = 50;

export const projectsQuery = queryOptions({
  queryKey: ["projects"],
  queryFn: () => unwrap(api.GET("/api/v1/projects", { params: { query: { sort: "-updated_at", limit: 200 } } })),
});

export const projectQuery = (projectId: number) =>
  queryOptions({
    queryKey: ["projects", projectId],
    queryFn: () => unwrap(api.GET("/api/v1/projects/{project_id}", { params: { path: { project_id: projectId } } })),
  });

export const projectOverviewQuery = (projectId: number) =>
  queryOptions({
    queryKey: ["projects", projectId, "overview"],
    queryFn: () => unwrap(api.GET("/api/v1/projects/{project_id}/overview", { params: { path: { project_id: projectId } } })),
    staleTime: 60_000,
  });

/** The project's searches, newest first (the Search history tab, the "against" picker). */
export const projectRunsQuery = (projectId: number, status?: "completed") =>
  queryOptions({
    queryKey: ["runs", { project: projectId, status }],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/runs", {
          params: { query: { project_id: projectId, kind: "run", sort: "-created_at", limit: 100, ...(status ? { status: [status] } : {}) } },
        }),
      ),
  });

export const projectConfigsQuery = (projectName: string) =>
  queryOptions({
    queryKey: ["configs", { project: projectName }],
    queryFn: () => unwrap(api.GET("/api/v1/configs", { params: { query: { project: projectName, sort: "-updated_at", limit: 100 } } })),
  });

export const schedulesQuery = queryOptions({
  queryKey: ["schedules"],
  queryFn: () => unwrap(api.GET("/api/v1/schedules", { params: { query: { limit: 500 } } })),
});

/** What the records table asks for: everything in it lives in the URL (A.6). */
export type RecordsFilter = {
  q?: string;
  change?: "new" | "updated" | "unchanged";
  has?: ("phone" | "email" | "website")[];
  type?: string;
  sort?: string;
  page: number;
  against?: number;
};

function recordsParams(filter: RecordsFilter) {
  return {
    q: filter.q || undefined,
    has: filter.has?.length ? filter.has : undefined,
    lead_type: filter.type || undefined,
    sort: filter.sort || undefined,
    limit: PAGE_SIZE,
    offset: filter.page * PAGE_SIZE,
  };
}

export type RecordsSource = { kind: "run"; id: number } | { kind: "project"; id: number };

export const recordsQuery = (source: RecordsSource, filter: RecordsFilter) =>
  queryOptions({
    queryKey: ["records", source.kind, source.id, filter],
    queryFn: () =>
      source.kind === "run"
        ? unwrap(
            api.GET("/api/v1/runs/{run_id}/records", {
              params: {
                path: { run_id: source.id },
                query: { ...recordsParams(filter), change: filter.change, against: filter.against },
              },
            }),
          )
        : unwrap(api.GET("/api/v1/projects/{project_id}/records", { params: { path: { project_id: source.id }, query: recordsParams(filter) } })),
    placeholderData: keepPreviousData,
  });

/** The diff against a run (or the project's previous one): its counts, and the gone list. */
export const diffQuery = (runId: number, against: number | undefined, change?: "only_in_against", page = 0) =>
  queryOptions({
    queryKey: ["runs", runId, "diff", { against, change, page }],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/runs/{run_id}/diff", {
          params: { path: { run_id: runId }, query: { against, change, limit: change ? PAGE_SIZE : 1, offset: page * PAGE_SIZE } },
        }),
      ),
    placeholderData: keepPreviousData,
  });

export const organizationQuery = (orgId: number) =>
  queryOptions({
    queryKey: ["organizations", orgId],
    queryFn: () => unwrap(api.GET("/api/v1/organizations/{org_id}", { params: { path: { org_id: orgId } } })),
  });

export const suppressionListsQuery = queryOptions({
  queryKey: ["suppression-lists"],
  queryFn: () => unwrap(api.GET("/api/v1/suppression-lists", { params: { query: { sort: "name", limit: 500 } } })),
});
