// New search: the Start strip (UI-2). Describe what you want (POST /ai/icp drafts a search; it
// works without AI from an offering), start from a ready-made search, a recent one, or a blank
// page. Each opens the builder with the draft in it.
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { api, unwrap, type Schemas } from "../api/client";
import { leadTypesQuery, presetsQuery, recentRunsQuery } from "../api/queries";
import { Annotate } from "../brand/Annotate";
import { LeadTypeIcon } from "../brand/Illustrations";
import { Pip } from "../brand/Pip";
import { accentStyle, type Accent } from "../grid/accents";
import { countryName, formatDateTime, MIDPOINT } from "../lib/format";
import { useTypedPlaceholder } from "../ui/BriefInput";
import { buttonClass } from "../ui/buttons";
import { Container, PageTitle } from "../ui/Page";
import { FRIENDLY } from "../welcome/friendly";
import { blankDocument, loadDraft, newDraft, storeDraft, type Doc, type Draft } from "./draft";
import { ChipList, inputClass } from "./fields";
import { offeringsQuery } from "./live";

type Preset = Schemas["Preset"];
type RunSummary = Schemas["RunSummary"];
const ACCENTS: Accent[] = ["tangerine", "sky", "mint", "sunflower"];

function useOpenDraft() {
  const navigate = useNavigate();
  return (draft: Draft) => {
    storeDraft(draft);
    void navigate({ to: "/new/build", search: { step: "basics", mode: "form" } });
  };
}

const leadTypesOf = (doc: Doc) =>
  Object.entries((doc.lead_types as Record<string, { enabled?: boolean } | undefined>) ?? {})
    .filter(([, section]) => section?.enabled !== false)
    .map(([key]) => key);

const presetDraft = (preset: Preset) => newDraft(structuredClone(preset.document as Doc), `Ready-made: ${preset.name ?? preset.file}`);

function Describe({ brief: initialBrief }: { brief?: string }) {
  const open = useOpenDraft();
  const id = useId();
  const offerings = useQuery(offeringsQuery);
  const [brief, setBrief] = useState(initialBrief ?? "");
  const [offering, setOffering] = useState("");
  const [country, setCountry] = useState("");
  const [places, setPlaces] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
  const [empty, setEmpty] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const placeholder = useTypedPlaceholder(!focused && brief === "");
  const draft = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/ai/icp", {
          body: {
            brief: brief.trim(),
            offering: offering || null,
            country: country.length === 2 ? country.toUpperCase() : null,
            places: places.length ? places : null,
          },
        }),
      ),
    onSuccess: (result) => {
      const notes = [...result.notes, ...result.errors.map((e) => String(e))];
      const origin = result.source === "ai" ? "Drafted by Pip from your description" : "Drafted from your offering (no AI answered)";
      open(newDraft(result.config as Doc, origin, { notes }));
    },
  });
  const needsOffering = Boolean(draft.error?.message.includes("offering"));

  return (
    <section aria-labelledby={`${id}-title`} className="relative rounded-xl border-[3px] border-ink bg-surface p-5 shadow-lift sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id={`${id}-title`} className="font-display text-2xl font-extrabold tracking-[-0.02em] sm:text-3xl">
            Describe what you <Annotate kind="underline">want</Annotate>
          </h2>
          <p className="mt-1 max-w-[60ch] text-ink-2">What you sell, to whom and where. Pip drafts the whole search; you check it before anything runs.</p>
        </div>
        <Pip state={draft.isPending || brief ? "thinking" : "idle"} size={72} className="shrink-0 max-sm:hidden" />
      </div>
      <form
        className="mt-5 grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!brief.trim()) {
            setEmpty(true);
            input.current?.focus();
            return;
          }
          draft.mutate();
        }}
      >
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-brief`} className="font-semibold">
            Your description
          </label>
          <textarea
            ref={input}
            id={`${id}-brief`}
            name="brief"
            value={brief}
            rows={2}
            maxLength={2000}
            aria-invalid={empty || undefined}
            aria-describedby={`${id}-brief-hint`}
            placeholder={placeholder}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(event) => {
              setBrief(event.target.value);
              setEmpty(false);
            }}
            className="min-h-20 w-full resize-y rounded-md border-2 border-rule-strong bg-paper px-4 py-3 text-lg placeholder:text-ink-2 focus-visible:border-navy aria-[invalid=true]:border-tangerine-deep"
          />
          <p id={`${id}-brief-hint`} aria-live="polite" className={["text-sm", empty ? "font-semibold text-tangerine-deep" : "text-ink-2"].join(" ")}>
            {empty ? "Type a few words first, like “We build websites for dental clinics in Pune”." : "A sentence or two is enough."}
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-[1fr_12rem]">
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-offering`} className="font-semibold">
              What you offer
            </label>
            <select
              id={`${id}-offering`}
              name="offering"
              value={offering}
              onChange={(event) => setOffering(event.target.value)}
              aria-invalid={needsOffering || undefined}
              aria-describedby={`${id}-offering-hint`}
              className={inputClass}
            >
              <option value="">Let Pip work it out from the description</option>
              {(offerings.data?.items ?? []).map((o) => (
                <option key={o.key} value={o.key}>
                  {o.title}
                </option>
              ))}
            </select>
            <p id={`${id}-offering-hint`} className="text-sm text-ink-2">
              Works without AI too: pick an offering and Pip starts from it.
            </p>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-country`} className="font-semibold">
              Country code <span className="font-normal text-ink-2">(optional)</span>
            </label>
            <input
              id={`${id}-country`}
              name="country"
              value={country}
              maxLength={2}
              autoComplete="off"
              spellCheck={false}
              placeholder="IN"
              aria-describedby={`${id}-country-hint`}
              onChange={(event) => setCountry(event.target.value.replace(/[^a-z]/gi, "").toUpperCase())}
              className={`${inputClass} uppercase`}
            />
            <p id={`${id}-country-hint`} className="text-sm text-ink-2">
              {country.length === 2 ? countryName(country) : "Two letters, like IN or GB."}
            </p>
          </div>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-places`} className="font-semibold">
            Places <span className="font-normal text-ink-2">(optional)</span>
          </label>
          <ChipList id={`${id}-places`} values={places} onChange={setPlaces} itemLabel="place" placeholder="Add a city…" />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" className={buttonClass("primary", "lg")} disabled={draft.isPending}>
            {draft.isPending ? "Drafting…" : "Draft my search"}
          </button>
          <p className="max-w-[46ch] text-sm text-ink-2">
            The draft includes who you’re after. That part describes your target; it doesn’t filter what the search finds.
          </p>
        </div>
        {draft.isError ? (
          <div role="alert" className="flex items-start gap-3 rounded-lg border-2 border-ink bg-sunflower-soft p-4">
            <Pip state="oops" size={48} />
            <p>
              <span className="font-semibold">Pip couldn’t draft that.</span> {draft.error.message}
              {needsOffering ? " Pick what you offer above and try again." : ""}
            </p>
          </div>
        ) : null}
      </form>
    </section>
  );
}

function PresetCard({ preset, index }: { preset: Preset; index: number }) {
  const open = useOpenDraft();
  const catalog = useQuery(leadTypesQuery);
  const titleOf = (key: string) => FRIENDLY[key]?.title ?? catalog.data?.find((lt) => lt.key === key)?.title ?? key;
  const doc = preset.document as Doc;
  const kinds = leadTypesOf(doc);
  const categories = ((doc.lead_types as { local_business?: { categories?: unknown[] } } | undefined)?.local_business?.categories ?? []).length;
  const where = [preset.places.join(", "), countryName(preset.country)].filter(Boolean).join(", ");
  return (
    <li style={accentStyle(ACCENTS[index % ACCENTS.length])}>
      <button
        type="button"
        onClick={() => open(presetDraft(preset))}
        className="press sticker group flex h-full w-full flex-col items-start gap-3 rounded-lg bg-surface p-5 text-left transition-[transform,box-shadow] hover:-translate-y-1 hover:shadow-lift"
      >
        <span className="flex size-14 items-center justify-center rounded-md bg-accent-soft">
          <LeadTypeIcon kind={kinds[0] ?? "local_business"} size={40} />
        </span>
        <span className="font-display text-xl font-bold">{preset.name ?? preset.file}</span>
        <span className="text-ink-2">{where}</span>
        <span className="text-sm text-ink-2">
          {[kinds.map(titleOf).join(", "), categories ? `${categories} kinds of business` : null].filter(Boolean).join(MIDPOINT)}
        </span>
        <span className="mt-auto inline-flex items-center gap-1.5 font-semibold">
          Start from this
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" className="transition-transform group-hover:translate-x-1 motion-reduce:transition-none">
            <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
    </li>
  );
}

const isRunConfig = (config: unknown): config is Doc => Boolean(config) && typeof (config as Doc).schema_version === "number";

function RecentCard({ run }: { run: RunSummary }) {
  const open = useOpenDraft();
  const title = run.config_name ?? run.project ?? `Search ${run.id}`;
  // The list holds summaries: the run's own config comes with the run.
  const load = useMutation({
    mutationFn: () => unwrap(api.GET("/api/v1/runs/{run_id}", { params: { path: { run_id: run.id } } })),
    onSuccess: (full) => {
      if (isRunConfig(full.config)) open(newDraft(structuredClone(full.config), `Again: ${title}`));
    },
  });
  const unusable = load.isSuccess && !isRunConfig(load.data.config);
  return (
    <li>
      <button
        type="button"
        onClick={() => load.mutate()}
        disabled={load.isPending}
        className="press flex h-full w-full flex-col items-start gap-1 rounded-lg border-2 border-rule-strong bg-surface p-4 text-left hover:border-ink"
      >
        <span className="font-display text-lg font-bold">{title}</span>
        <span className="text-sm text-ink-2">{formatDateTime(run.created_at)}</span>
        <span className="mt-2 text-sm font-semibold">{load.isPending ? "Opening…" : "Search again, or change it first"}</span>
      </button>
      {load.isError || unusable ? (
        <p role="alert" className="mt-2 text-sm">
          {load.isError ? `Couldn’t open it: ${load.error.message}` : "This search was made from an older kind of config; open it from its project instead."}
        </p>
      ) : null}
    </li>
  );
}

export function NewSearch({ brief, preset: chosen }: { brief?: string; preset?: string }) {
  const open = useOpenDraft();
  const presets = useQuery(presetsQuery);
  const recent = useQuery(recentRunsQuery);
  const [resume] = useState(loadDraft);
  const opened = useRef(false);
  // A link to /new?preset=FILE opens that ready-made search straight away.
  const fromLink = chosen ? presets.data?.find((p) => p.file === chosen) : undefined;
  useEffect(() => {
    if (fromLink && !opened.current) {
      opened.current = true;
      open(presetDraft(fromLink));
    }
  }, [fromLink, open]);
  const recentRuns = (recent.data?.items ?? []).slice(0, 3);

  return (
    <Container className="py-12">
      <PageTitle lead="Tell Pip who you’re looking for, or start from something that already works.">New search</PageTitle>
      {resume ? (
        <p className="-mt-4 mb-8 flex flex-wrap items-center gap-3 rounded-lg border-2 border-rule bg-paper-2 px-4 py-3">
          <span>
            You were shaping <span className="font-semibold">“{String(resume.document.name ?? "a search")}”</span>.
          </span>
          <Link to="/new/build" search={{ step: "basics", mode: "form" }} className={buttonClass("secondary", "md", "min-h-10 px-4 text-sm")}>
            Carry on
          </Link>
        </p>
      ) : null}
      <div className="max-w-4xl">
        <Describe brief={brief} />
      </div>

      <section aria-labelledby="ready-made-title" className="mt-14 scroll-mt-24" id="ready-made">
        <h2 id="ready-made-title" className="font-display text-3xl font-extrabold tracking-[-0.025em]">
          Ready-made searches
        </h2>
        <p className="mt-2 max-w-[60ch] text-ink-2">Complete searches someone already set up: the places, what to look for and where. Open one and change anything.</p>
        {presets.isPending ? (
          <ul className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading the ready-made searches">
            {[0, 1, 2].map((i) => (
              <li key={i} className="h-48 rounded-lg border-2 border-rule bg-paper-2" />
            ))}
          </ul>
        ) : null}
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
        {presets.data?.length ? (
          <ul className="mt-6 grid auto-rows-fr gap-5 md:grid-cols-2 xl:grid-cols-3">
            {presets.data.map((preset, i) => (
              <PresetCard key={preset.file} preset={preset} index={i} />
            ))}
          </ul>
        ) : null}
      </section>

      <div className="mt-14 grid gap-10 lg:grid-cols-[2fr_1fr]">
        <section aria-labelledby="recent-title">
          <h2 id="recent-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
            Recent searches
          </h2>
          {recent.isPending ? <p className="mt-3 text-ink-2">Fetching your recent searches…</p> : null}
          {recent.isError ? (
            <p role="alert" className="mt-3">
              Couldn’t load recent searches: {recent.error.message}{" "}
              <button type="button" className="font-semibold underline" onClick={() => void recent.refetch()}>
                Try again
              </button>
            </p>
          ) : null}
          {recent.data && recentRuns.length === 0 ? <p className="mt-3 text-ink-2">None yet. Your searches show up here to run again.</p> : null}
          {recentRuns.length ? (
            <ul className="mt-4 grid gap-4 sm:grid-cols-3">
              {recentRuns.map((run) => (
                <RecentCard key={run.id} run={run} />
              ))}
            </ul>
          ) : null}
        </section>
        <section aria-labelledby="blank-title" className="rounded-xl border-2 border-dashed border-ink p-5">
          <h2 id="blank-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
            A blank page
          </h2>
          <p className="mt-2 text-ink-2">Know exactly what you want? Fill in every step yourself.</p>
          <button type="button" className={buttonClass("secondary", "md", "mt-4")} onClick={() => open(newDraft(blankDocument(), "A blank search"))}>
            Start blank
          </button>
        </section>
      </div>
    </Container>
  );
}
