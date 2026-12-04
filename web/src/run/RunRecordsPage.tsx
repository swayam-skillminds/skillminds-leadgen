// /runs/$runId/records: every find of one search, compared with an earlier one (UI-4 §3-5).
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useCallback } from "react";
import { Pip } from "../brand/Pip";
import { formatDateTime, MIDPOINT } from "../lib/format";
import { RecordsView } from "../records/RecordsView";
import type { RecordsSearch } from "../records/search";
import { buttonClass } from "../ui/buttons";
import { Container } from "../ui/Page";
import { runQuery } from "./queries";

type Snapshot = { lead_types?: Record<string, unknown>; filters?: { suppression_lists?: string[] }; geography?: { country?: string } };

export function RunRecordsPage({ runId, search, onSearch }: { runId: number; search: RecordsSearch; onSearch: (next: RecordsSearch) => void }) {
  const run = useQuery(runQuery(runId));
  const patch = useCallback((change: Partial<RecordsSearch>) => onSearch({ ...search, ...change }), [onSearch, search]);

  if (run.isError) {
    return (
      <Container className="flex flex-col items-start gap-6 py-12 sm:flex-row sm:items-center">
        <Pip state="oops" size={120} />
        <div role="alert" className="grid gap-3">
          <h1 className="font-display text-[clamp(2rem,3vw+1rem,3rem)] font-extrabold tracking-[-0.015em]">Couldn’t open this search’s finds</h1>
          <p className="text-ink-2">{run.error.message}</p>
          <Link to="/projects" className={buttonClass("secondary")}>
            See your projects
          </Link>
        </div>
      </Container>
    );
  }
  const data = run.data;
  const snapshot = (data?.config ?? {}) as Snapshot;
  const name = data ? data.config_name || data.project || `Search ${data.id}` : "";
  return (
    <Container className="grid gap-8 py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <nav aria-label="Breadcrumbs" className="mb-2 text-sm text-ink-2">
            {data ? (
              <>
                <Link to="/projects/$projectId" params={{ projectId: String(data.project_id) }} search={{}} className="inline-flex min-h-6 items-center font-semibold underline decoration-2 underline-offset-4">
                  {data.project}
                </Link>
                {MIDPOINT}
                <Link to="/runs/$runId" params={{ runId: String(runId) }} className="inline-flex min-h-6 items-center font-semibold underline decoration-2 underline-offset-4">
                  Search {runId}, its report
                </Link>
              </>
            ) : (
              <span className="inline-block h-4 w-48 animate-pulse rounded-pill bg-paper-2" />
            )}
          </nav>
          <h1 className="font-display text-[clamp(2.25rem,3vw+1.25rem,3.5rem)] leading-[1.02] font-extrabold tracking-[-0.015em]">Every find</h1>
          <p className="mt-2 max-w-[60ch] text-lg text-ink-2">
            Exactly as the workbook has them: the same scores, the same order. Press a row to see where each fact came from.
            {data?.finished_at ? <span className="block text-sm">Search finished {formatDateTime(data.finished_at)}.</span> : null}
          </p>
        </div>
      </header>
      {data ? (
        <RecordsView
          source={{ kind: "run", id: runId }}
          search={search}
          onSearch={patch}
          projectId={data.project_id}
          leadTypes={Object.keys(snapshot.lead_types ?? {})}
          usedBySearch={snapshot.filters?.suppression_lists ?? []}
          country={snapshot.geography?.country}
          label={`Finds of ${name}`}
        />
      ) : (
        <div role="status" className="h-96 animate-pulse rounded-xl bg-paper-2" aria-busy="true" aria-label="Loading the search" />
      )}
    </Container>
  );
}
