// What to look for (UI-2): the lead types that apply in the chosen country, each with its
// settings form (from the schema hints and the catalog's option lists), its sources (greyed
// out with the reason where they don't apply, with the terms-review badge) and, for the lead
// types that work from a list, the upload → preview → import of that list.
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { api, unwrap, type Schemas } from "../api/client";
import { LeadTypeIcon } from "../brand/Illustrations";
import { accentOf, accentStyle } from "../grid/accents";
import { sourceLabel } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { FRIENDLY } from "../welcome/friendly";
import { useDraft } from "./DraftContext";
import { getPath, type Doc } from "./draft";
import { Field, HintFields, errorsAt, type Suggestion } from "./fields";
import { leadTypesForCountryQuery, sourcesQuery } from "./live";
import { Note, StepIntro, type StepProps } from "./steps";

type LeadTypeInfo = Schemas["LeadTypeInfo"];
type SourceInfo = Schemas["SourceInfo"];

const section = (doc: Doc, key: string) => getPath(doc, ["lead_types", key]) as Record<string, unknown> | undefined;
const isEnabled = (doc: Doc, key: string) => {
  const s = section(doc, key);
  return s !== undefined && s.enabled !== false;
};

/** Suggestions for list fields, from the catalog's option lists (UI-0). */
function suggestionsFor(lt: LeadTypeInfo): Record<string, Suggestion[]> {
  const options = (lt.options ?? {}) as Record<string, Record<string, unknown>[] | undefined>;
  const at = (field: string) => `lead_types.${lt.key}.${field}`;
  const out: Record<string, Suggestion[]> = {};
  if (options.technologies) out[at("technologies")] = options.technologies.map((t) => ({ value: String(t.name), label: `${String(t.name)} (${String(t.category ?? "")})` }));
  if (options.ats_kinds) out[at("boards")] = options.ats_kinds.map((k) => ({ value: `${String(k.value)}:`, label: `${String(k.label)} board (kind:token)` }));
  if (options.code_presets) {
    const codes = (kind: "cpv" | "naics") =>
      options.code_presets!.flatMap((p) => ((p[kind] as string[] | undefined) ?? []).map((code) => ({ value: code, label: `${code} ${String(p.label)}` })));
    out[at("cpv")] = codes("cpv");
    out[at("naics")] = codes("naics");
  }
  if (options.sic_divisions) {
    const sic = options.sic_divisions.map((d) => ({ value: String(d.code), label: `${String(d.code)} ${String(d.label)}` }));
    out[at("industry_codes")] = sic;
    out[at("exclude_codes")] = sic;
  }
  return out;
}

async function uploadTargets(file: File) {
  const form = new FormData();
  form.append("file", file);
  return unwrap(api.POST("/api/v1/audit/targets", { body: form as never, bodySerializer: (body: unknown) => body as FormData }));
}

/** A list of businesses for an audit-style lead type: upload, check, then use it. */
function ListPanel({ leadType, title }: { leadType: string; title: string }) {
  const { draft, set } = useDraft();
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ name: string; targets: Record<string, unknown>[]; read: number; skipped: number } | null>(null);
  const current = (getPath(draft.document, ["lead_types", leadType, "targets"]) as Record<string, unknown>[] | undefined) ?? [];
  const columns = preview ? [...new Set(preview.targets.slice(0, 8).flatMap((t) => Object.keys(t).filter((k) => t[k] != null && t[k] !== "")))] : [];

  return (
    <section aria-label={`List for ${title}`} className="grid gap-3 rounded-lg border-2 border-ink bg-sky-soft p-4">
      <h4 className="font-display text-lg font-bold">Your list</h4>
      <p className="text-sm">A spreadsheet (CSV or XLSX) of businesses or websites: one per row, with columns like name, website, phone. Nothing is stored until you use it.</p>
      {current.length ? (
        <p className="flex flex-wrap items-center gap-3">
          <span className="font-semibold">{current.length === 1 ? "1 business" : `${current.length} businesses`} on the list.</span>
          <button type="button" className={buttonClass("quiet")} onClick={() => set(["lead_types", leadType, "targets"], undefined)}>
            Clear the list
          </button>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <label className={buttonClass("secondary", "md", "cursor-pointer has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy")}>
          {current.length ? "Upload a new list" : "Upload a list"}
          <input
            id={inputId}
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setBusy(true);
              setError(null);
              try {
                const result = await uploadTargets(file);
                setPreview({ name: file.name, targets: result.targets, read: result.read, skipped: result.skipped });
              } catch (caught) {
                setError(caught instanceof Error ? caught.message : String(caught));
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        {busy ? <span role="status">Reading the list…</span> : null}
      </div>
      {error ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          Couldn’t read that file: {error}
        </p>
      ) : null}
      {preview ? (
        <div className="grid gap-3 rounded-md border-2 border-rule bg-surface p-3">
          <p>
            <span className="font-semibold">{preview.name}</span>: {preview.read} rows read, {preview.targets.length} businesses
            {preview.skipped ? `, ${preview.skipped} rows skipped (no name or website)` : ""}.
          </p>
          {preview.targets.length ? (
            <div role="region" className="max-h-64 overflow-auto rounded-sm border border-rule" tabIndex={0} aria-label="The list’s first rows">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">The first rows of {preview.name}</caption>
                <thead className="sticky top-0 bg-paper-2">
                  <tr>
                    {columns.map((c) => (
                      <th key={c} scope="col" className="px-2 py-1.5 font-semibold capitalize">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.targets.slice(0, 8).map((target, i) => (
                    <tr key={i} className="border-t border-rule">
                      {columns.map((c) => (
                        <td key={c} className="px-2 py-1.5 [overflow-wrap:anywhere]">
                          {String(target[c] ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {preview.targets.length > 8 ? <p className="text-sm text-ink-2">and {preview.targets.length - 8} more.</p> : null}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={buttonClass("primary")}
              disabled={!preview.targets.length}
              onClick={() => {
                set(["lead_types", leadType, "targets"], preview.targets);
                setPreview(null);
              }}
            >
              Use {preview.targets.length === 1 ? "this business" : `these ${preview.targets.length} businesses`}
            </button>
            <button type="button" className={buttonClass("secondary")} onClick={() => setPreview(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function SourcesPanel({ leadType, sources }: { leadType: string; sources: SourceInfo[] }) {
  const { draft, set } = useDraft();
  const configured = getPath(draft.document, ["lead_types", leadType, "sources"]) as Record<string, Record<string, unknown>> | undefined;
  const mine = sources.filter((s) => s.lead_type === leadType);
  if (!mine.length) return null;
  const defaults = (s: SourceInfo) => (s.defaults ?? {}) as Record<string, unknown>;
  const on = (s: SourceInfo) => {
    if (!s.applicable) return false;
    const entry = configured?.[s.name];
    if (configured && leadType === "local_business") return Boolean(entry) && entry?.enabled !== false;
    if (entry && "enabled" in entry) return entry.enabled !== false;
    return defaults(s).enabled !== false;
  };
  const toggle = (s: SourceInfo, enabled: boolean) => {
    if (leadType === "local_business" && !configured) {
      // An explicit list replaces "every applicable source": write them all first, at their
      // catalog defaults, so switching one off leaves the others as they were.
      const all = Object.fromEntries(mine.filter((x) => x.applicable).map((x) => [x.name, { ...defaults(x), enabled: on(x) }]));
      all[s.name] = { ...defaults(s), enabled };
      set(["lead_types", leadType, "sources"], all);
      return;
    }
    if (leadType === "local_business" && configured && !configured[s.name]) {
      set(["lead_types", leadType, "sources", s.name], { ...defaults(s), enabled });
      return;
    }
    set(["lead_types", leadType, "sources", s.name, "enabled"], enabled);
  };
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-semibold">Where it looks</legend>
      <ul className="grid gap-2 sm:grid-cols-2">
        {mine.map((s) => {
          const key = s.key as { secret_name: string; configured: boolean; required: boolean } | null | undefined;
          const id = `src-${leadType}-${s.name}`;
          return (
            <li key={`${s.name}-${s.kind}`} className={["flex items-start gap-3 rounded-md border-2 p-3", s.applicable ? "border-rule bg-surface" : "border-dashed border-rule bg-paper-2"].join(" ")}>
              <input
                id={id}
                type="checkbox"
                role="switch"
                className="mt-0.5 size-6 shrink-0 accent-[var(--fb-navy)]"
                checked={on(s)}
                disabled={!s.applicable}
                aria-describedby={`${id}-why`}
                onChange={(event) => toggle(s, event.target.checked)}
              />
              <div className="grid min-w-0 gap-1">
                <label htmlFor={id} className={s.applicable ? "font-semibold" : "font-semibold text-ink-2"} title={s.name}>
                  {sourceLabel(s.name)}
                  {s.kind === "enrichment" ? <span className="font-normal text-ink-2"> (fills in details)</span> : null}
                </label>
                <p id={`${id}-why`} className="text-sm text-ink-2">
                  {!s.applicable ? `Doesn’t apply here: ${s.reason ?? "not for this country"}.` : s.terms ? `${String(s.terms).split(". ")[0].replace(/\.$/, "")}.` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  {s.review ? (
                    <span className="inline-flex items-center rounded-pill border-2 border-ink bg-sunflower-soft px-2 text-xs font-bold" title={String(s.terms ?? "")}>
                      Terms under review
                    </span>
                  ) : null}
                  {key && !key.configured ? (
                    <Link
                      to="/settings/keys"
                      search={{ secret: key.secret_name }}
                      className="inline-flex min-h-6 items-center rounded-pill border-2 border-dashed border-ink px-2 text-xs font-bold underline-offset-2 hover:underline"
                    >
                      {key.required ? "Needs a key: add it" : "Faster with a key"}
                    </Link>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

export function WhatStep({ hints, schema, errors }: StepProps) {
  const { draft, set } = useDraft();
  const doc = draft.document;
  const country = (getPath(doc, "geography.country") as string | undefined) ?? undefined;
  const verticals = (getPath(doc, "lead_types.local_business.verticals") as string[] | undefined) ?? [];
  const leadTypes = useQuery(leadTypesForCountryQuery(country));
  const sources = useQuery(sourcesQuery(country, verticals));
  const [open, setOpen] = useState<string | null>(() => Object.keys((doc.lead_types as Record<string, unknown> | undefined) ?? {})[0] ?? null);
  const typeErrors = errors.filter((e) => e.loc[0] === "lead_types" && e.loc.length <= 1);

  return (
    <>
      <StepIntro title="What">Pick what Pip should look for. Each kind of find has its own settings and sources, and you can switch on several.</StepIntro>
      {typeErrors.length ? (
        <p role="alert" className="mb-4 font-semibold text-tangerine-deep">
          {typeErrors.map((e) => e.msg.replace(/^Value error, /, "")).join(" ")}
        </p>
      ) : null}
      {leadTypes.isPending ? (
        // Placeholders hold the list's room, so nothing below jumps when it arrives.
        <ul className="grid gap-4" aria-busy="true" aria-label="Fetching what Pip can find…">
          {Array.from({ length: 9 }, (_, i) => (
            <li key={i} className="h-[5.25rem] rounded-xl border-2 border-rule bg-paper-2" />
          ))}
        </ul>
      ) : null}
      {leadTypes.isError ? (
        <p role="alert">
          Couldn’t load the kinds of finds: {leadTypes.error.message}{" "}
          <button type="button" className="font-semibold underline" onClick={() => void leadTypes.refetch()}>
            Try again
          </button>
        </p>
      ) : null}
      <ul className="grid gap-4">
        {(leadTypes.data ?? []).map((lt) => {
          const enabled = isEnabled(doc, lt.key);
          const friendly = FRIENDLY[lt.key];
          const expanded = enabled && open === lt.key;
          const title = friendly?.title ?? lt.title;
          const panelId = `lt-panel-${lt.key}`;
          const ltErrors = errorsAt(errors, `lead_types.${lt.key}`);
          const hasList = Boolean(hints[`lead_types.${lt.key}.targets`]);
          return (
            <li key={lt.key} style={accentStyle(accentOf(lt.key))} className={["rounded-xl border-2 bg-surface", enabled ? "border-ink shadow-md" : "border-rule"].join(" ")}>
              <div className="flex items-start gap-4 p-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-accent-soft">
                  <LeadTypeIcon kind={lt.key} size={34} />
                </span>
                <div className="min-w-0 flex-1">
                  <label className="flex cursor-pointer items-center justify-between gap-3">
                    <span>
                      <span className="block font-display text-lg font-bold" title={lt.key}>
                        {title}
                      </span>
                      <span className="block text-sm text-ink-2">{friendly?.line ?? lt.description}</span>
                    </span>
                    <input
                      type="checkbox"
                      role="switch"
                      className="size-6 shrink-0 accent-[var(--fb-navy)]"
                      checked={enabled}
                      disabled={!lt.applicable}
                      aria-describedby={lt.applicable ? undefined : `lt-why-${lt.key}`}
                      onChange={(event) => {
                        const current = section(doc, lt.key);
                        if (event.target.checked) {
                          set(["lead_types", lt.key], { ...(current ?? {}), enabled: true });
                          setOpen(lt.key);
                        } else if (!current || Object.keys(current).every((k) => k === "enabled")) {
                          set(["lead_types", lt.key], undefined);
                        } else {
                          set(["lead_types", lt.key, "enabled"], false);
                        }
                      }}
                    />
                  </label>
                  {!lt.applicable ? (
                    <p id={`lt-why-${lt.key}`} className="mt-1 text-sm text-ink-2">
                      Not available here: {lt.reason}
                    </p>
                  ) : null}
                  {ltErrors.length && !expanded ? (
                    <p className="mt-1 text-sm font-semibold text-tangerine-deep">{ltErrors.length === 1 ? "1 setting needs a look." : `${ltErrors.length} settings need a look.`}</p>
                  ) : null}
                  {enabled ? (
                    <button
                      type="button"
                      className="mt-2 min-h-6 text-sm font-semibold underline decoration-2 underline-offset-4"
                      aria-expanded={expanded}
                      aria-controls={expanded ? panelId : undefined}
                      onClick={() => setOpen(expanded ? null : lt.key)}
                    >
                      {expanded ? `Hide the settings for ${title.toLowerCase()}` : `Settings for ${title.toLowerCase()}`}
                    </button>
                  ) : null}
                </div>
              </div>
              {expanded ? (
                <div id={panelId} className="grid gap-6 border-t-2 border-rule px-4 pb-5 pt-4">
                  {hasList ? <ListPanel leadType={lt.key} title={title} /> : null}
                  <HintFields
                    prefix={`lead_types.${lt.key}`}
                    hints={hints}
                    doc={doc}
                    schema={schema}
                    errors={errors}
                    onChange={set}
                    skip={["enabled", "sources", "targets"]}
                    suggestions={suggestionsFor(lt)}
                  />
                  {sources.data ? <SourcesPanel leadType={lt.key} sources={sources.data} /> : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {hints["fields.include"] ? (
        <div className="mt-8">
          <Field
            path="fields.include"
            hint={{ ...hints["fields.include"], label: "Details to collect", help: "Leave a detail out and the sources that only fill it stay at home, which makes the search faster." }}
            doc={doc}
            schema={schema}
            errors={errors}
            onChange={set}
          />
        </div>
      ) : null}
      <div className="mt-6">
        <Note>Not sure? Start with one kind of find. The map beside the form shows every part of the search as you change things.</Note>
      </div>
    </>
  );
}
