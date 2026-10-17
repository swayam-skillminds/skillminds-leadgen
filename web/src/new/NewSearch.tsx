import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";
import { api, unwrap, type Schemas } from "../api/client";
import { leadTypesQuery, presetsQuery } from "../api/queries";
import { LeadTypeIcon } from "../brand/Illustrations";
import { Pip } from "../brand/Pip";
import { accentStyle, type Accent } from "../grid/accents";
import { fromEstimateUnit } from "../grid/model";
import { TerritoryGrid } from "../grid/TerritoryGrid";
import type { GridBlockData } from "../grid/types";
import { countryName, formatDuration, MIDPOINT, sourceLabel } from "../lib/format";
import { BriefInput } from "../ui/BriefInput";
import { Container, PageTitle } from "../ui/Page";

type Preset = Schemas["Preset"];
const ACCENTS: Accent[] = ["tangerine", "sky", "mint", "sunflower"];

interface PresetDoc {
  geography?: { areas?: { name: string }[] };
  lead_types?: Record<string, { categories?: { name: string }[] } | undefined>;
}

/** Facts a person can read off a ready-made search, all from its own document. */
function presetFacts(preset: Preset) {
  const doc = preset.document as PresetDoc;
  const kinds = doc.lead_types?.local_business?.categories?.length ?? 0;
  const areas = doc.geography?.areas?.length ?? 0;
  return {
    where: [preset.places.join(", "), countryName(preset.country)].filter(Boolean).join(", "),
    kinds,
    areas,
    order: {
      area: doc.geography?.areas?.map((a) => a.name) ?? [],
      category: doc.lead_types?.local_business?.categories?.map((c) => c.name) ?? [],
    },
  };
}

const slug = (file: string) => file.replace(/\W+/g, "-");

/** The real plan of a ready-made search: POST /estimate (a dry run that makes no requests). */
function PresetPlan({ preset }: { preset: Preset }) {
  const ref = useRef<HTMLElement>(null);
  const facts = presetFacts(preset);
  const leadTypes = useQuery(leadTypesQuery);
  const estimate = useQuery({
    queryKey: ["estimate", "preset", preset.file],
    queryFn: () => unwrap(api.POST("/api/v1/estimate", { body: { config: preset.document } })),
    staleTime: 5 * 60_000,
  });
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [preset.file]);

  const blocks: GridBlockData[] = useMemo(() => {
    if (!estimate.data || !leadTypes.data) return [];
    const units = (estimate.data.units ?? []).map(fromEstimateUnit);
    return leadTypes.data
      .filter((lt) => units.some((u) => u.lead_type === lt.key))
      .map((lt) => ({ leadType: lt.key, title: lt.title, descriptor: lt.grid, units: units.filter((u) => u.lead_type === lt.key) }));
  }, [estimate.data, leadTypes.data]);
  const parts = estimate.data?.units?.length ?? 0;

  return (
    <section ref={ref} aria-labelledby="plan-title" className="mt-12 scroll-mt-24 rounded-xl border-2 border-rule bg-surface p-5 shadow-md sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4" style={{ viewTransitionName: `preset-${slug(preset.file)}` }}>
        <div>
          <p className="font-display text-lg font-bold text-tangerine-deep">The map Pip would explore</p>
          <h2 id="plan-title" className="font-display text-3xl tracking-[-0.025em] font-extrabold">
            {preset.name ?? preset.file}
          </h2>
          <p className="mt-1 text-ink-2">{facts.where}</p>
        </div>
        <Link to="/new" search={(prev: { brief?: string; preset?: string }) => ({ ...prev, preset: undefined })} className="press rounded-pill px-3 py-2 text-sm font-semibold underline decoration-2 underline-offset-4">
          Close the map
        </Link>
      </div>

      {estimate.isPending || leadTypes.isPending ? (
        <div className="mt-6 flex items-center gap-3 text-ink-2">
          <Pip state="thinking" size={64} />
          <p>Pip is planning the route… This is a dry run: nothing is fetched from the web.</p>
        </div>
      ) : null}
      {estimate.isError || leadTypes.isError ? (
        <div role="alert" className="mt-6 flex items-center gap-3">
          <Pip state="oops" size={64} />
          <p>
            Couldn’t plan this search: {(estimate.error ?? leadTypes.error)?.message}{" "}
            <button type="button" className="font-semibold underline decoration-2 underline-offset-4" onClick={() => void estimate.refetch()}>
              Try again
            </button>
          </p>
        </div>
      ) : null}
      {estimate.data && leadTypes.data ? (
        <>
          <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-lg">
            <span>
              <span className="font-display text-2xl font-extrabold">{parts}</span> parts of the map
            </span>
            {estimate.data.p50_seconds != null ? (
              <span>
                about <span className="font-display text-2xl font-extrabold">{formatDuration(estimate.data.p50_seconds)}</span>
                {estimate.data.p90_seconds != null && estimate.data.p90_seconds > estimate.data.p50_seconds ? (
                  <span className="text-ink-2"> (up to {formatDuration(estimate.data.p90_seconds)})</span>
                ) : null}
              </span>
            ) : null}
          </p>
          <p className="mt-1 max-w-[65ch] text-ink-2">
            Each tile is one place and one kind of business, searched on one source. It takes a while because Pip goes slowly and
            politely.
          </p>
          <div className="mt-6">
            <TerritoryGrid blocks={blocks} place={preset.places[0] ?? null} order={facts.order} sourceLabel={sourceLabel} label={`${preset.name ?? preset.file} plan`} />
          </div>
          <details className="mt-6 rounded-lg border-2 border-rule bg-paper-2 px-4 py-3">
            <summary className="cursor-pointer font-semibold">Run it today from the command line</summary>
            <p className="mt-2 text-sm text-ink-2">Starting searches from this page comes with the search builder. Until then, on the machine running the engine:</p>
            <code className="mt-2 block font-mono text-sm [overflow-wrap:anywhere]">python run.py --config presets/{preset.file}</code>
          </details>
        </>
      ) : null}
    </section>
  );
}

/** New search. Turning a brief into a plan is UI-2 (POST /ai/icp + the stepper); until then
 * the brief is kept and every ready-made search opens its real plan. */
export function NewSearch({ brief, preset: chosen }: { brief?: string; preset?: string }) {
  const presets = useQuery(presetsQuery);
  const selected = presets.data?.find((p) => p.file === chosen);
  return (
    <Container className="py-12">
      <div className="flex items-end justify-between gap-6">
        <PageTitle lead="Tell Pip who you’re looking for, or open a ready-made search to see its map.">New search</PageTitle>
        <Pip state={brief ? "thinking" : "idle"} size={120} className="mb-6 max-sm:hidden" />
      </div>
      <div className="max-w-3xl">
        <BriefInput key={brief ?? ""} defaultValue={brief ?? ""} tail="none" readyMade={false} />
      </div>
      {brief ? (
        <div className="mt-6 flex max-w-3xl items-start gap-4 rounded-xl border-[3px] border-ink bg-sunflower-soft p-5 shadow-md" role="status">
          <p>
            Pip noted <span className="font-semibold">“{brief}”</span>. Turning a sentence into a search plan is the very next thing
            being built. Meanwhile, open the ready-made search closest to it and see the exact map Pip would explore.
          </p>
        </div>
      ) : null}

      <section aria-labelledby="ready-made-title" className="mt-14 scroll-mt-24" id="ready-made">
        <h2 id="ready-made-title" className="font-display text-3xl tracking-[-0.025em] font-extrabold">
          Ready-made searches
        </h2>
        <p className="mt-2 max-w-[60ch] text-ink-2">Complete searches someone already set up: the places, the kinds of business and where to look.</p>
        {presets.isPending ? <p className="mt-6 text-ink-2">Fetching the ready-made searches…</p> : null}
        {presets.isError ? (
          <div role="alert" className="mt-6 flex items-center gap-4">
            <Pip state="oops" size={64} />
            <p>
              Couldn’t load the ready-made searches: {presets.error.message}{" "}
              <button type="button" className="font-semibold underline decoration-2 underline-offset-4" onClick={() => void presets.refetch()}>
                Try again
              </button>
            </p>
          </div>
        ) : null}
        {presets.data && presets.data.length === 0 ? <p className="mt-6 text-ink-2">No ready-made searches are installed.</p> : null}
        {presets.data && presets.data.length > 0 ? (
          <ul className="mt-6 grid auto-rows-fr gap-5 md:grid-cols-2 xl:grid-cols-3">
            {presets.data.map((preset, i) => {
              const facts = presetFacts(preset);
              const isOpen = preset.file === chosen;
              return (
                <li key={preset.file} style={accentStyle(ACCENTS[i % ACCENTS.length])}>
                  <Link
                    to="/new"
                    search={{ brief, preset: preset.file }}
                    aria-current={isOpen ? "true" : undefined}
                    className="press sticker group flex h-full flex-col gap-3 rounded-lg bg-surface p-5 transition-[transform,box-shadow] hover:-translate-y-1 hover:shadow-lift aria-[current=true]:bg-accent-soft"
                    style={isOpen ? undefined : { viewTransitionName: `preset-${slug(preset.file)}` }}
                  >
                    <span className="flex size-14 items-center justify-center rounded-md bg-accent-soft group-aria-[current=true]:bg-surface">
                      <LeadTypeIcon kind="local_business" size={40} />
                    </span>
                    <span className="font-display text-xl font-bold">{preset.name ?? preset.file}</span>
                    <span className="text-ink-2">{facts.where}</span>
                    <span className="text-ink-2">
                      {[facts.areas ? `${facts.areas} areas` : null, facts.kinds ? `${facts.kinds} kinds of business` : null].filter(Boolean).join(MIDPOINT)}
                    </span>
                    <span className="mt-auto inline-flex items-center gap-1.5 font-semibold">
                      {isOpen ? "Its map is below" : "See its map"}
                      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" className="transition-transform group-hover:translate-x-1">
                        <path d={isOpen ? "M10 4v11M5 11l5 5 5-5" : "M4 10h11M11 5l5 5-5 5"} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>
      {selected ? <PresetPlan key={selected.file} preset={selected} /> : null}
    </Container>
  );
}
