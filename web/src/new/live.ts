// The live rail's data (UI-2): every change to the draft is validated by the API and, when
// valid, estimated by it (a dry run), debounced so typing never floods it. Nothing is computed
// here: the grid, the times, what fits and what can't run all come from POST /estimate.
import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, unwrap, type Schemas } from "../api/client";
import { asConfigErrors, canonical, type ConfigError, type Doc, type DraftOptions } from "./draft";

/** How long the rail waits after the last change before asking the API (< 1 s in all). */
export const RAIL_DEBOUNCE_MS = 300;

export function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return settled;
}

export type Estimate = Schemas["Estimate"];
export type Validation = Schemas["ConfigValidation"];

/** Run options the API honours, from the draft's grid selection (absent = everything). */
export function runOptions(options: DraftOptions): Schemas["RunOptions"] {
  const out: Schemas["RunOptions"] = {};
  if (options.areas) out.areas = options.areas;
  if (options.categories) out.categories = options.categories;
  return out;
}

export interface Live {
  validation: Validation | undefined;
  errors: ConfigError[];
  estimate: Estimate | undefined;
  /** The estimate failed (not a validation problem: those are `errors`). */
  estimateError: Error | null;
  validationError: Error | null;
  /** A change hasn't reached the rail yet (debounce or a request in flight). */
  settling: boolean;
  retry: () => void;
}

const SEP = "\u0000";

export function useLive(document: Doc, options: DraftOptions): Live {
  const current = `${canonical(document)}${SEP}${canonical(runOptions(options))}`;
  const settled = useDebounced(current, RAIL_DEBOUNCE_MS);
  const [settledDoc, settledOpt] = settled.split(SEP);

  const validation = useQuery({
    queryKey: ["draft", "validate", settledDoc],
    queryFn: () => unwrap(api.POST("/api/v1/configs/validate", { body: JSON.parse(settledDoc) as Doc })),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: false,
  });
  const valid = validation.data?.valid === true && !validation.isPlaceholderData;
  const estimate = useQuery({
    queryKey: ["draft", "estimate", settledDoc, settledOpt],
    queryFn: () =>
      unwrap(
        api.POST("/api/v1/estimate", {
          body: { config: JSON.parse(settledDoc) as Doc, options: JSON.parse(settledOpt) as Schemas["RunOptions"] },
        }),
      ),
    enabled: valid,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: false,
  });

  return {
    validation: validation.data,
    errors: validation.data && !validation.data.valid ? asConfigErrors(validation.data.errors) : [],
    estimate: estimate.data,
    estimateError: estimate.error,
    validationError: validation.error,
    settling: settled !== current || validation.isFetching || estimate.isFetching,
    retry: () => {
      void validation.refetch();
      if (valid) void estimate.refetch();
    },
  };
}

// --- what the form is generated from ---------------------------------------------------------

export const runConfigSchemaQuery = (country: string | undefined) =>
  queryOptions({
    queryKey: ["schema", "run-config", country ?? ""],
    queryFn: () => unwrap(api.GET("/api/v1/schema/run-config", { params: { query: country ? { country } : {} } })),
    staleTime: 10 * 60_000,
    placeholderData: keepPreviousData,
  });

export const leadTypesForCountryQuery = (country: string | undefined) =>
  queryOptions({
    queryKey: ["catalog", "lead-types", country ?? ""],
    queryFn: () => unwrap(api.GET("/api/v1/catalog/lead-types", { params: { query: country ? { country } : {} } })),
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });

export const sourcesQuery = (country: string | undefined, verticals: string[]) =>
  queryOptions({
    queryKey: ["catalog", "sources", country ?? "", verticals.join(",")],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/catalog/sources", {
          params: { query: { ...(country ? { country } : {}), ...(verticals.length ? { verticals } : {}) } },
        }),
      ),
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });

export const providersQuery = queryOptions({
  queryKey: ["ai", "providers"],
  queryFn: () => unwrap(api.GET("/api/v1/ai/providers")),
  staleTime: 60_000,
});

export const offeringsQuery = queryOptions({
  queryKey: ["ai", "offerings"],
  queryFn: () => unwrap(api.GET("/api/v1/ai/offerings")),
  staleTime: 10 * 60_000,
});

/** Is a long run active? A preview cuts in (it pauses that run briefly, then resumes it). */
export const activeRunsQuery = queryOptions({
  queryKey: ["runs", { status: "running" }],
  queryFn: () => unwrap(api.GET("/api/v1/runs", { params: { query: { status: ["running"], kind: "run", limit: 1 } } })),
  refetchInterval: 15_000,
});
