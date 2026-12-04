// The search builder (UI-2): a stepper drawn as a path with checkpoints, the Form / Config
// toggle over one document, and the live rail. Run saves the search (a new version only when
// something changed) and queues it, then opens its run page.
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { ApiError, api, unwrap, type Schemas } from "../api/client";
import { Pip } from "../brand/Pip";
import { formatDateTime } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { LargeScreenNote } from "../ui/kit";
import { Container } from "../ui/Page";
import { AiStep } from "./AiStep";
import { DraftProvider, useDraft } from "./DraftContext";
import { canonical, diffLines, loadDraft, newDraft, STEPS, STEP_TITLES, type ConfigError, type Doc, type Step } from "./draft";
import type { Hints, JsonSchema } from "./fields";
import { runConfigSchemaQuery, runOptions, useLive } from "./live";
import { Rail } from "./Rail";
import { BasicsStep, FiltersStep, OutputStep, TimeStep, WhereStep, type StepProps } from "./steps";
import { WhatStep } from "./WhatStep";

// CodeMirror is most of the builder's weight and only Config mode needs it.
const ConfigEditor = lazy(() => import("./ConfigEditor").then((m) => ({ default: m.ConfigEditor })));

type Mode = "form" | "config";
type SavedConfig = Schemas["SavedConfig"];

const STEP_PAGES: Record<Step, (props: StepProps) => ReactNode> = {
  basics: BasicsStep,
  where: WhereStep,
  what: WhatStep,
  filters: FiltersStep,
  time: TimeStep,
  ai: AiStep,
  output: OutputStep,
};

const toYaml = (doc: Doc) => stringifyYaml(doc, { lineWidth: 0 });
const smallSecondary = buttonClass("secondary", "md", "min-h-10 px-4 text-sm");

function stepOfError(error: ConfigError, hints: Hints): Step {
  const step = hints[String(error.loc[0] ?? "")]?.step;
  return (STEPS as readonly string[]).includes(step ?? "") ? (step as Step) : "basics";
}

/** The steps as a path with checkpoints: done (visited, nothing to fix), to fix, here, ahead. */
function StepPath({ step, visited, problems }: { step: Step; visited: Set<Step>; problems: Record<Step, number> }) {
  return (
    <nav aria-label="Steps">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-3">
        {STEPS.map((s, i) => {
          const here = s === step;
          const fix = problems[s] > 0;
          const done = visited.has(s) && !fix && !here;
          return (
            <li key={s} className="flex items-center gap-1">
              {i > 0 ? (
                <svg aria-hidden="true" width="22" height="6" viewBox="0 0 22 6" className="text-rule-strong max-sm:hidden">
                  <path d="M1 3h20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 5" />
                </svg>
              ) : null}
              <Link
                to="/new/build"
                search={{ step: s, mode: "form" }}
                // The router marks the active step aria-current="page" (each step is its own URL).
                className={[
                  "press inline-flex min-h-10 items-center gap-2 rounded-pill border-2 px-3 text-sm font-semibold",
                  here ? "border-ink bg-navy text-on-navy shadow-md" : "border-rule-strong bg-surface hover:bg-paper-2",
                ].join(" ")}
              >
                <span
                  aria-hidden="true"
                  className={[
                    "inline-flex size-5 items-center justify-center rounded-pill border-2 text-[0.6875rem] font-bold",
                    here ? "border-on-navy" : fix ? "border-ink bg-sunflower text-ink" : done ? "border-ink bg-mint text-ink" : "border-rule-strong",
                  ].join(" ")}
                >
                  {fix ? "!" : done ? "✓" : i + 1}
                </span>
                {STEP_TITLES[s]}
                {fix ? <span className="sr-only">{`, ${problems[s]} to fix`}</span> : done ? <span className="sr-only">, done</span> : null}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Two versions of a saved search, compared as a line diff of their YAML. */
function Versions({ savedId }: { savedId: number }) {
  const { update } = useDraft();
  const versions = useQuery({
    queryKey: ["configs", savedId, "versions"],
    queryFn: () => unwrap(api.GET("/api/v1/configs/{config_id}/versions", { params: { path: { config_id: savedId } } })),
  });
  const list = versions.data ?? [];
  const [pair, setPair] = useState<[number, number] | null>(null);
  const left = pair?.[0] ?? list[list.length - 2]?.version ?? list[0]?.version;
  const right = pair?.[1] ?? list[list.length - 1]?.version;
  const versionQuery = (version: number | undefined) => ({
    queryKey: ["configs", savedId, "version", version],
    queryFn: () => unwrap(api.GET("/api/v1/configs/{config_id}", { params: { path: { config_id: savedId }, query: { version } } })),
    enabled: version !== undefined,
    staleTime: Infinity,
  });
  const a = useQuery(versionQuery(left));
  const b = useQuery(versionQuery(right));
  const lines = useMemo(() => (a.data && b.data ? diffLines(toYaml(a.data.document), toYaml(b.data.document)) : []), [a.data, b.data]);
  const changed = lines.filter((l) => l.kind !== "same").length;
  if (versions.isPending) return <p className="text-ink-2">Fetching the versions…</p>;
  if (versions.isError) return <p role="alert">Couldn’t load the versions: {versions.error.message}</p>;
  if (list.length < 2) return <p className="text-ink-2">Only one version so far. Each run that changes the search saves a new one.</p>;
  const pick = (index: 0 | 1, value: number) => setPair(index === 0 ? [value, right ?? value] : [left ?? value, value]);
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        {([0, 1] as const).map((index) => (
          <label key={index} className="grid gap-1 text-sm font-semibold">
            {index === 0 ? "Compare" : "with"}
            <select className="min-h-10 rounded-md border-2 border-rule-strong bg-paper px-2" value={index === 0 ? left : right} onChange={(event) => pick(index, Number(event.target.value))}>
              {list.map((v) => (
                <option key={v.version} value={v.version}>
                  Version {v.version} ({formatDateTime(v.created_at)})
                </option>
              ))}
            </select>
          </label>
        ))}
        {b.data ? (
          <button
            type="button"
            className={smallSecondary}
            onClick={() =>
              update((d) => ({
                ...d,
                document: b.data!.document,
                saved: { id: savedId, version: b.data!.version, name: b.data!.name, baseline: canonical(b.data!.document) },
              }))
            }
          >
            Load version {right}
          </button>
        ) : null}
      </div>
      {a.data && b.data ? (
        <>
          <p className="text-sm text-ink-2" role="status">
            {changed ? `${changed} lines differ.` : "These two versions say the same thing."}
          </p>
          <pre className="max-h-96 overflow-auto rounded-md border-2 border-rule bg-paper p-3 font-mono text-sm leading-6" tabIndex={0} aria-label={`Differences between version ${left} and version ${right}`}>
            {lines.map((line, i) => (
              <div key={i} className={line.kind === "added" ? "bg-mint-soft" : line.kind === "removed" ? "bg-tangerine-soft" : ""}>
                <span aria-hidden="true" className="inline-block w-5 select-none text-ink-2">
                  {line.kind === "added" ? "+" : line.kind === "removed" ? "−" : " "}
                </span>
                <span className="sr-only">{line.kind === "added" ? "added: " : line.kind === "removed" ? "removed: " : ""}</span>
                {line.text || " "}
              </div>
            ))}
          </pre>
        </>
      ) : (
        <p className="text-ink-2">Fetching both versions…</p>
      )}
    </div>
  );
}

function FileTools() {
  const { draft, update } = useDraft();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const download = () => {
    const blob = new Blob([toYaml(draft.document)], { type: "application/yaml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${String(draft.document.name ?? "search").replace(/[^\w-]+/g, "-").toLowerCase()}.yaml`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={smallSecondary} onClick={download}>
        Download as YAML
      </button>
      <label className={`${smallSecondary} cursor-pointer has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy`}>
        Import a file
        <input
          type="file"
          accept=".yaml,.yml,.json,application/json,application/yaml,text/yaml"
          className="sr-only"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setError(null);
            try {
              const form = new FormData();
              form.append("file", file);
              const saved = await unwrap(api.POST("/api/v1/configs/import/file", { body: form as never, bodySerializer: (body: unknown) => body as FormData }));
              update(() => ({
                ...newDraft(saved.document, `Imported from ${file.name}`),
                saved: { id: saved.id, version: saved.version, name: saved.name, baseline: canonical(saved.document) },
              }));
              void navigate({ to: "/new/build", search: { step: "basics", mode: "form" } });
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : String(caught));
            }
          }}
        />
      </label>
      <p className="w-full text-sm text-ink-2">An imported file is saved as a search (an old-style config.yaml is converted), and opens here.</p>
      {error ? (
        <p role="alert" className="w-full text-sm font-semibold text-tangerine-deep">
          Couldn’t import that file: {error}
        </p>
      ) : null}
    </div>
  );
}

async function saveDraft(document: Doc, saved: { id: number } | null): Promise<SavedConfig> {
  const asVersion = (id: number) =>
    // An unchanged document is not a new version: the API answers with the latest one.
    unwrap(api.POST("/api/v1/configs/{config_id}/versions", { params: { path: { config_id: id } }, body: { document, description: "Saved when the search was run" } }));
  if (saved) return asVersion(saved.id);
  try {
    return await unwrap(api.POST("/api/v1/configs", { body: { document, name: String(document.name ?? "") || null, description: "Saved when the search was run" } }));
  } catch (caught) {
    if (!(caught instanceof ApiError) || caught.status !== 409) throw caught;
    // A saved search of that name exists: this run becomes its newest version.
    const name = String(document.name ?? "");
    const found = await unwrap(api.GET("/api/v1/configs", { params: { query: { q: name, limit: 50 } } }));
    const same = found.items.find((c) => c.name === name);
    if (!same) throw caught;
    return asVersion(same.id);
  }
}

function RunButton({ valid, settling }: { valid: boolean; settling: boolean }) {
  const { draft, update } = useDraft();
  const navigate = useNavigate();
  const run = useMutation({
    mutationFn: async () => {
      const saved = await saveDraft(draft.document, draft.saved);
      const queued = await unwrap(api.POST("/api/v1/runs", { body: { saved_config_id: saved.id, version: saved.version, options: runOptions(draft.options) } }));
      return { saved, queued };
    },
    onSuccess: ({ saved, queued }) => {
      update((d) => ({ ...d, saved: { id: saved.id, version: saved.version, name: saved.name, baseline: canonical(saved.document) } }));
      void navigate({ to: "/runs/$runId", params: { runId: String(queued.id) } });
    },
  });
  return (
    <div className="grid justify-items-end gap-1">
      <button type="button" className={buttonClass("primary", "lg")} disabled={!valid || settling || run.isPending} onClick={() => run.mutate()}>
        {run.isPending ? "Setting out…" : "Run this search"}
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {run.isError ? (
        <p role="alert" className="max-w-sm text-sm font-semibold text-tangerine-deep">
          Couldn’t start it: {run.error.message}
        </p>
      ) : !valid && !settling ? (
        <p className="text-sm text-ink-2">Fix what the plan lists first.</p>
      ) : null}
    </div>
  );
}

function BuilderBody({ step, mode, hints, schema }: { step: Step; mode: Mode; hints: Hints; schema: JsonSchema }) {
  const { draft, setDocument } = useDraft();
  const navigate = useNavigate();
  const live = useLive(draft.document, draft.options);
  const [visited, setVisited] = useState<Set<Step>>(() => new Set([step]));
  const [yamlText, setYamlText] = useState(() => toYaml(draft.document));
  const [parseError, setParseError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Doc | null>(null);
  const [panel, setPanel] = useState<"versions" | "files" | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  const editorLabel = useId();
  const editorHelp = useId();

  // Mark the step visited while rendering it (React's "adjust state on a prop change").
  if (!visited.has(step)) setVisited(new Set([...visited, step]));
  // A new step's heading takes focus (not on the first paint), so keyboard and screen-reader
  // users start at its top.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (mode === "form") formRef.current?.querySelector<HTMLElement>("#step-title")?.focus();
  }, [step, mode]);

  const problems = useMemo(() => {
    const out = Object.fromEntries(STEPS.map((s) => [s, 0])) as Record<Step, number>;
    for (const error of live.errors) out[stepOfError(error, hints)] += 1;
    return out;
  }, [live.errors, hints]);

  const valid = live.validation?.valid === true && !parseError;
  const canLeaveConfig = !parseError && valid && !live.settling;
  const index = STEPS.indexOf(step);
  const Page = STEP_PAGES[step];

  const toConfig = () => {
    setSnapshot(draft.document);
    setYamlText(toYaml(draft.document));
    setParseError(null);
    void navigate({ to: "/new/build", search: { step, mode: "config" } });
  };
  const toForm = () => void navigate({ to: "/new/build", search: { step, mode: "form" } });

  return (
    <Container className="py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="text-sm text-ink-2">{draft.origin}</p>
          <h1 className="font-display text-[clamp(2rem,2vw+1.25rem,3rem)] font-extrabold leading-[1.05] tracking-[-0.015em] [overflow-wrap:anywhere]">
            {String(draft.document.name ?? "") || "New search"}
          </h1>
          <p className="mt-1 text-sm text-ink-2">
            {draft.saved
              ? `Saved as “${draft.saved.name}”, version ${draft.saved.version}${canonical(draft.document) !== draft.saved.baseline ? " (changed since)" : ""}`
              : "Not saved yet: it is saved when you run it."}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-3">
          <div role="group" aria-label="Edit as" className="inline-flex rounded-pill border-2 border-ink bg-surface p-1">
            <button
              type="button"
              aria-pressed={mode === "form"}
              disabled={mode === "config" && !canLeaveConfig}
              title={mode === "config" && !canLeaveConfig ? "Fix the problems marked in the editor first" : undefined}
              onClick={mode === "form" ? undefined : toForm}
              className="press min-h-10 rounded-pill px-4 text-sm font-semibold aria-pressed:bg-navy aria-pressed:text-on-navy disabled:cursor-not-allowed disabled:opacity-55"
            >
              Form
            </button>
            <button
              type="button"
              aria-pressed={mode === "config"}
              onClick={mode === "config" ? undefined : toConfig}
              className="press min-h-10 rounded-pill px-4 text-sm font-semibold aria-pressed:bg-navy aria-pressed:text-on-navy"
            >
              Config
            </button>
          </div>
          <RunButton valid={valid} settling={live.settling} />
        </div>
      </div>

      <div className="mt-4">
        <LargeScreenNote what="Shaping a search" />
      </div>
      {mode === "form" ? <StepPath step={step} visited={visited} problems={problems} /> : null}

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
        <div ref={formRef} className="min-w-0">
          {mode === "form" ? (
            <section aria-labelledby="step-title">
              <Page hints={hints} schema={schema} errors={live.errors} live={live} />
              <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-rule-strong pt-6">
                {index > 0 ? (
                  <Link to="/new/build" search={{ step: STEPS[index - 1], mode: "form" }} className={buttonClass("secondary")}>
                    Back: {STEP_TITLES[STEPS[index - 1]]}
                  </Link>
                ) : (
                  <span />
                )}
                {index < STEPS.length - 1 ? (
                  <Link to="/new/build" search={{ step: STEPS[index + 1], mode: "form" }} className={buttonClass("primary")}>
                    Next: {STEP_TITLES[STEPS[index + 1]]}
                  </Link>
                ) : (
                  <RunButton valid={valid} settling={live.settling} />
                )}
              </div>
            </section>
          ) : (
            <section aria-labelledby={editorLabel} className="grid gap-3">
              <h2 id={editorLabel} className="font-display text-3xl font-extrabold tracking-[-0.01em]">
                The whole search, as YAML
              </h2>
              <p id={editorHelp} className="max-w-[65ch] text-ink-2">
                The same search as the form, every setting included. Problems are underlined where they are. Hover a name for its help, or press Ctrl+Space
                for suggestions. Tab moves on from the editor.
              </p>
              <Suspense fallback={<div className="min-h-[24rem] rounded-md border-2 border-rule-strong bg-paper p-4 text-ink-2">Opening the editor…</div>}>
                <ConfigEditor
                  initialText={yamlText}
                  revision={yamlText}
                  hints={hints}
                  errors={live.errors}
                  labelledBy={editorLabel}
                  describedBy={editorHelp}
                  onText={(text) => {
                    setYamlText(text);
                    try {
                      const parsed: unknown = parseYaml(text);
                      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("the search must be a mapping of settings (name: …, geography: …)");
                      setParseError(null);
                      setDocument(parsed as Doc);
                    } catch (caught) {
                      setParseError(caught instanceof Error ? caught.message.split("\n")[0] : String(caught));
                    }
                  }}
                />
              </Suspense>
              <div role="status" aria-live="polite" className="text-sm" data-testid="config-status">
                {parseError ? (
                  <p className="font-semibold text-tangerine-deep">This isn’t valid YAML yet: {parseError}</p>
                ) : live.settling ? (
                  <p className="text-ink-2">Checking…</p>
                ) : live.errors.length ? (
                  <p className="font-semibold text-tangerine-deep">
                    {live.errors.length === 1 ? "1 problem is" : `${live.errors.length} problems are`} marked in the editor. Fix {live.errors.length === 1 ? "it" : "them"} to go
                    back to the form.
                  </p>
                ) : (
                  <p className="text-ink-2">Valid. You can switch back to the form at any time.</p>
                )}
              </div>
              {!canLeaveConfig && snapshot ? (
                <div>
                  <button
                    type="button"
                    className={buttonClass("quiet")}
                    onClick={() => {
                      setDocument(snapshot);
                      setParseError(null);
                      toForm();
                    }}
                  >
                    Discard my edits and go back to the form
                  </button>
                </div>
              ) : null}
            </section>
          )}

          <div className="mt-10 grid gap-3 rounded-lg border-2 border-rule bg-paper-2 p-4">
            <div className="flex flex-wrap gap-2">
              {draft.saved ? (
                <button type="button" aria-expanded={panel === "versions"} className={smallSecondary} onClick={() => setPanel(panel === "versions" ? null : "versions")}>
                  Versions
                </button>
              ) : null}
              <button type="button" aria-expanded={panel === "files"} className={smallSecondary} onClick={() => setPanel(panel === "files" ? null : "files")}>
                Import or download
              </button>
            </div>
            {panel === "versions" && draft.saved ? <Versions savedId={draft.saved.id} /> : null}
            {panel === "files" ? <FileTools /> : null}
          </div>
        </div>
        <div className="lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:pb-6">
          <Rail live={live} hints={hints} />
        </div>
      </div>
    </Container>
  );
}

export function Builder({ step, mode }: { step: Step; mode: Mode }) {
  const [initial] = useState(loadDraft);
  const country = initial ? String((initial.document.geography as { country?: string } | undefined)?.country ?? "") : "";
  const schema = useQuery(runConfigSchemaQuery(country || undefined));
  if (!initial) {
    return (
      <Container className="py-16">
        <div className="flex max-w-2xl flex-wrap items-center gap-6">
          <Pip state="idle" size={120} />
          <div>
            <h1 className="font-display text-4xl font-extrabold tracking-[-0.015em]">Nothing on the drawing board</h1>
            <p className="mt-2 text-lg text-ink-2">Start from a description, a ready-made search or a blank page.</p>
            <Link to="/new" className={buttonClass("primary", "lg", "mt-5")}>
              Start a search
            </Link>
          </div>
        </div>
      </Container>
    );
  }
  if (schema.isPending)
    return (
      // A screen tall: the footer stays put while the form arrives.
      <Container className="min-h-dvh py-16">
        <div className="flex items-center gap-4 text-ink-2" aria-busy="true">
          <Pip state="thinking" size={72} />
          <p>Laying out the form…</p>
        </div>
      </Container>
    );
  if (schema.isError)
    return (
      <Container className="py-16">
        <div role="alert" className="flex items-center gap-4">
          <Pip state="oops" size={72} />
          <p>
            Couldn’t load the search form: {schema.error.message}{" "}
            <button type="button" className="font-semibold underline" onClick={() => void schema.refetch()}>
              Try again
            </button>
          </p>
        </div>
      </Container>
    );
  return (
    <DraftProvider initial={initial}>
      <BuilderBody step={step} mode={mode} hints={schema.data.ui as unknown as Hints} schema={schema.data.schema as JsonSchema} />
    </DraftProvider>
  );
}
