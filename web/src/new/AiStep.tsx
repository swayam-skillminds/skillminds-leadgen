// The AI step (UI-2): which helpers are set up, which features this search uses, its budget
// against the estimate's AI cost, the planner's suggestions as changes to accept or reject
// (POST /ai/plan), and "Find more sources" (POST /ai/source-discovery) with approve / reject
// in place. AI is optional: every part of this page says what happens without it.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { api, unwrap, type Schemas } from "../api/client";
import { Pip } from "../brand/Pip";
import { buttonClass } from "../ui/buttons";
import { useDraft } from "./DraftContext";
import { diffDocuments, getPath, pathString, setPath, type Change } from "./draft";
import { Field } from "./fields";
import { providersQuery } from "./live";
import { Note, StepIntro, type StepProps } from "./steps";

const usd = (value: number) => `$${value.toFixed(2)}`;
const show = (value: unknown) => {
  if (value === undefined) return "nothing";
  if (Array.isArray(value)) return value.map((v) => (v && typeof v === "object" ? String((v as { name?: unknown }).name ?? JSON.stringify(v)) : String(v))).join(", ") || "nothing";
  if (value && typeof value === "object") return JSON.stringify(value);
  return String(value);
};
const small = buttonClass("primary", "md", "min-h-10 px-4 text-sm");
const smallSecondary = buttonClass("secondary", "md", "min-h-10 px-4 text-sm");

function Providers() {
  const providers = useQuery(providersQuery);
  if (providers.isPending)
    // The same shape as the answer, so the sections below don't jump when it arrives.
    return (
      <section aria-busy="true" aria-labelledby="providers-title" className="grid gap-3">
        <h3 id="providers-title" className="font-display text-xl font-bold">
          AI helpers
        </h3>
        <p className="text-ink-2">Checking which AI helpers are set up…</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="h-[4.75rem] rounded-md border-2 border-rule bg-paper-2" />
          ))}
        </ul>
      </section>
    );
  if (providers.isError)
    return (
      <p role="alert">
        Couldn’t check the AI helpers: {providers.error.message}{" "}
        <button type="button" className="font-semibold underline" onClick={() => void providers.refetch()}>
          Try again
        </button>
      </p>
    );
  const rows = providers.data.providers;
  const usable = rows.filter((p) => p.usable);
  return (
    <section aria-labelledby="providers-title" className="grid gap-3">
      <h3 id="providers-title" className="font-display text-xl font-bold">
        AI helpers
      </h3>
      <p className="text-ink-2">
        {usable.length
          ? `Ready: ${usable.map((p) => p.name).join(", ")}. Tried in this order: ${providers.data.chain.join(" → ")}.`
          : "None is set up, so AI stays off and everything still works. Add a key in Settings to switch it on."}
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {rows.map((p) => (
          <li key={p.name} className="flex items-start gap-3 rounded-md border-2 border-rule bg-surface p-3">
            <span aria-hidden="true" className={["mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-pill border-2 border-ink text-xs font-bold", p.usable ? "bg-mint" : "bg-paper-2"].join(" ")}>
              {p.usable ? "✓" : "–"}
            </span>
            <div className="min-w-0">
              <p className="font-semibold">
                {p.name}
                <span className="sr-only">{p.usable ? ": ready" : ": not ready"}</span>
                {p.bills_separately ? <span className="font-normal text-ink-2"> (billed per use)</span> : null}
              </p>
              {!p.usable && p.problem ? <p className="text-sm text-ink-2 [overflow-wrap:anywhere]">{p.problem}</p> : null}
              {!p.usable && p.key_secret_name ? (
                <Link to="/settings/keys" search={{ secret: p.key_secret_name }} className="inline-block min-h-6 text-sm font-semibold underline decoration-2 underline-offset-4">
                  Add its key
                </Link>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Features() {
  const { draft, set } = useDraft();
  const providers = useQuery(providersQuery);
  const features = (providers.data?.features ?? []).filter((f) => f.when === "run");
  const chosen = (getPath(draft.document, "ai.features") as string[] | undefined) ?? [];
  if (!features.length) return null;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-semibold">What AI may do during the search</legend>
      <p className="text-sm text-ink-2">With none picked, the standard set runs. Every contact AI reads off a page is checked against that page.</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {features.map((f) => {
          const id = `feature-${f.name}`;
          return (
            <li key={f.name} className="flex items-start gap-3 rounded-md border-2 border-rule bg-surface p-3">
              <input
                id={id}
                type="checkbox"
                className="mt-0.5 size-6 shrink-0 accent-[var(--fb-navy)]"
                checked={chosen.includes(f.name)}
                onChange={(event) => set("ai.features", event.target.checked ? [...chosen, f.name] : chosen.filter((c) => c !== f.name))}
                aria-describedby={`${id}-text`}
              />
              <div>
                <label htmlFor={id} className="font-semibold capitalize" title={f.name}>
                  {f.name.replace(/_/g, " ")}
                </label>
                <p id={`${id}-text`} className="text-sm text-ink-2">
                  {f.description}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/** The planner's revised config, as changes to accept or reject one by one. */
function Planner() {
  const { draft, setDocument, set } = useDraft();
  const [changes, setChanges] = useState<Change[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const plan = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/ai/plan", { body: { config: draft.document } })),
    onSuccess: (result) => {
      setChanges(diffDocuments(draft.document, result.config).filter((c) => c.path[0] !== "schema_version"));
      setNotes(result.changes);
    },
  });
  const drop = (change: Change) => setChanges((list) => (list ?? []).filter((c) => c !== change));
  return (
    <section aria-labelledby="planner-title" className="grid gap-3 rounded-xl border-2 border-ink bg-surface p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <Pip state={plan.isPending ? "thinking" : "idle"} size={56} />
        <div>
          <h3 id="planner-title" className="font-display text-xl font-bold">
            Ideas from Pip
          </h3>
          <p className="text-sm text-ink-2">More areas for your places, other words for each kind of business, title variants. Nothing changes until you accept it.</p>
        </div>
      </div>
      <div>
        <button type="button" className={buttonClass("secondary")} disabled={plan.isPending} onClick={() => plan.mutate()}>
          {plan.isPending ? "Thinking…" : changes ? "Ask again" : "Suggest improvements"}
        </button>
      </div>
      {plan.isError ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          No ideas this time: {plan.error.message}
        </p>
      ) : null}
      {notes.length ? (
        <ul className="list-disc pl-5 text-sm text-ink-2">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
      {changes && changes.length === 0 ? <p role="status">Nothing to change: Pip has no suggestions for this search.</p> : null}
      {changes && changes.length > 0 ? (
        <>
          <ul className="grid gap-2" aria-label="Suggested changes">
            {changes.map((change) => (
              <li key={pathString(change.path)} className="grid gap-2 rounded-md border-2 border-rule bg-paper p-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">{change.path.join(" › ")}</p>
                  <p className="[overflow-wrap:anywhere]">
                    <span className="text-ink-2">From </span>
                    {show(change.before)}
                    <span className="text-ink-2"> to </span>
                    <span className="font-semibold">{show(change.after)}</span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={small}
                    aria-label={`Accept the change to ${change.path.join(" ")}`}
                    onClick={() => {
                      set(change.path, change.after);
                      drop(change);
                    }}
                  >
                    Accept
                  </button>
                  <button type="button" className={smallSecondary} aria-label={`Reject the change to ${change.path.join(" ")}`} onClick={() => drop(change)}>
                    Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div>
            <button
              type="button"
              className={buttonClass("quiet")}
              onClick={() => {
                setDocument(changes.reduce((doc, change) => setPath(doc, change.path, change.after), draft.document));
                setChanges([]);
              }}
            >
              Accept all {changes.length}
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}

type Candidate = Schemas["CandidateSourceOut"];

/** Directories and feeds AI proposes for this search: approve or reject each in place. */
function FindSources() {
  const { draft } = useDraft();
  const client = useQueryClient();
  const doc = draft.document;
  const country = String(getPath(doc, "geography.country") ?? "");
  const places = (getPath(doc, "geography.places") as string[] | undefined) ?? [];
  const categories = ((getPath(doc, "lead_types.local_business.categories") as { name?: string }[] | undefined) ?? []).map((c) => String(c.name ?? "")).filter(Boolean);
  const [found, setFound] = useState<{ candidates: Candidate[]; rejected: Record<string, unknown>[]; note?: string | null } | null>(null);
  const discover = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/ai/source-discovery", { body: { country, categories, places, limit: 10 } })),
    onSuccess: (result) => {
      setFound({ candidates: result.candidates, rejected: result.rejected, note: result.note });
      void client.invalidateQueries({ queryKey: ["inbox"] });
    },
  });
  const decide = useMutation({
    mutationFn: ({ id, status }: { id: number; status: "approved" | "rejected" }) =>
      unwrap(api.POST("/api/v1/ai/candidate-sources/{candidate_id}/decision", { params: { path: { candidate_id: id } }, body: { status } })),
    onSuccess: (row) => setFound((f) => (f ? { ...f, candidates: f.candidates.map((c) => (c.id === row.id ? row : c)) } : f)),
  });
  return (
    <section aria-labelledby="find-sources-title" className="grid gap-3 rounded-xl border-2 border-rule bg-surface p-4">
      <h3 id="find-sources-title" className="font-display text-xl font-bold">
        Find more sources
      </h3>
      <p className="text-sm text-ink-2">
        Pip can look for local directories and feeds that list {categories.length ? categories.slice(0, 3).join(", ") : "these businesses"}
        {places.length ? ` in ${places.join(", ")}` : ""}. Nothing is searched there until you approve it.
      </p>
      <div>
        <button type="button" className={buttonClass("secondary")} disabled={discover.isPending || !categories.length || !country} onClick={() => discover.mutate()}>
          {discover.isPending ? "Looking…" : "Find more sources"}
        </button>
        {!categories.length ? <p className="mt-2 text-sm text-ink-2">Add a kind of local business on the What step first.</p> : null}
      </div>
      {discover.isError ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          Couldn’t look for sources: {discover.error.message}
        </p>
      ) : null}
      {decide.isError ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          Couldn’t save that decision: {decide.error.message}
        </p>
      ) : null}
      {found ? (
        <div className="grid gap-2">
          {found.note ? <p className="text-sm text-ink-2">{found.note}</p> : null}
          {found.candidates.length === 0 ? <p role="status">No new sources this time.</p> : null}
          <ul className="grid gap-2">
            {found.candidates.map((c) => (
              <li key={c.id} className="grid gap-2 rounded-md border-2 border-rule bg-paper p-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">{c.name}</p>
                  <a href={c.url} target="_blank" rel="noreferrer noopener" className="underline [overflow-wrap:anywhere]">
                    {c.host || c.url}
                  </a>
                  {c.rationale ? <p className="text-ink-2">{c.rationale}</p> : null}
                </div>
                {c.status === "proposed" ? (
                  <div className="flex gap-2">
                    <button type="button" className={small} aria-label={`Approve ${c.name}`} onClick={() => decide.mutate({ id: c.id, status: "approved" })}>
                      Approve
                    </button>
                    <button type="button" className={smallSecondary} aria-label={`Reject ${c.name}`} onClick={() => decide.mutate({ id: c.id, status: "rejected" })}>
                      Reject
                    </button>
                  </div>
                ) : (
                  <p className="text-sm font-semibold">{c.status === "approved" ? "✓ Approved" : "Rejected"}</p>
                )}
              </li>
            ))}
          </ul>
          {found.rejected.length ? (
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold">Left out ({found.rejected.length})</summary>
              <ul className="mt-1 list-disc pl-5 text-ink-2">
                {found.rejected.map((r, i) => (
                  <li key={i}>
                    {String(r.url ?? r.name ?? "")}: {String(r.reason ?? r.why ?? "")}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function AiStep({ hints, schema, errors, live }: StepProps) {
  const { draft, set } = useDraft();
  const enabled = Boolean(getPath(draft.document, "ai.enabled"));
  const ai = (live.estimate as Record<string, unknown> | undefined)?.ai as { cost_usd?: number; cap_usd?: number | null; calls?: number } | null | undefined;
  return (
    <>
      <StepIntro title="AI">Optional. AI can tidy names, read contacts the usual rules missed and suggest ideas. It works within a budget you set, and never shows or stores your keys.</StepIntro>
      <div className="grid gap-8">
        <Providers />
        <div className="grid gap-5">
          {hints["ai.enabled"] ? <Field path="ai.enabled" hint={{ ...hints["ai.enabled"], label: "Use AI in this search" }} doc={draft.document} schema={schema} errors={errors} onChange={set} /> : null}
          {enabled ? (
            <>
              <Features />
              {hints["ai.budget_usd"] ? <Field path="ai.budget_usd" hint={{ ...hints["ai.budget_usd"], label: "AI budget for this search (USD)" }} doc={draft.document} schema={schema} errors={errors} onChange={set} /> : null}
              <Note>
                {ai && typeof ai.cost_usd === "number" ? (
                  <>
                    This search would spend about <span className="font-semibold">{usd(ai.cost_usd)}</span> on AI
                    {typeof ai.calls === "number" ? ` over ${ai.calls} calls` : ""}
                    {ai.cap_usd != null ? `, never more than ${usd(ai.cap_usd)}` : ""}.
                  </>
                ) : live.settling ? (
                  "Working out the AI cost…"
                ) : (
                  "No AI work is expected for this search as it stands."
                )}
              </Note>
            </>
          ) : null}
        </div>
        <Planner />
        <FindSources />
      </div>
    </>
  );
}
