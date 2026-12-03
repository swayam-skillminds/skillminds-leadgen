// The stepper's pages (UI-2): Basics, Where, Filters, Time and Output. What and AI live in
// their own files. Every field comes from the schema's UI hints; the words around them are
// plain English, with the precise term one hover away.
import { useId, type ReactNode } from "react";
import { countryName } from "../lib/format";
import { useDraft } from "./DraftContext";
import { getPath, type ConfigError } from "./draft";
import { ChipList, Field, FieldShell, HintFields, errorsAt, inputClass, type Hints, type JsonSchema } from "./fields";
import type { Live } from "./live";

export interface StepProps {
  hints: Hints;
  schema: JsonSchema;
  errors: ConfigError[];
  live: Live;
}

export function StepIntro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="mb-6">
      <h2 id="step-title" tabIndex={-1} className="font-display text-3xl font-extrabold tracking-[-0.025em] focus:outline-none">
        {title}
      </h2>
      <p className="mt-2 max-w-[60ch] text-ink-2">{children}</p>
    </header>
  );
}

export function Note({ tone = "info", children }: { tone?: "info" | "warn"; children: ReactNode }) {
  return (
    <div className={["rounded-lg border-2 px-4 py-3 text-[0.9375rem]", tone === "warn" ? "border-ink bg-sunflower-soft" : "border-rule bg-paper-2"].join(" ")}>
      {children}
    </div>
  );
}

export function BasicsStep({ hints, schema, errors }: StepProps) {
  const { draft, set, update } = useDraft();
  return (
    <>
      <StepIntro title="Basics">Name the search, and the project its finds are kept in. Searches with the same project share one list, so nothing is found twice.</StepIntro>
      {draft.notes?.length ? (
        <div className="mb-6">
          <Note tone="warn">
            <p className="font-semibold">Pip drafted this from your description. Check these before you run it:</p>
            <ul className="mt-2 list-disc pl-5">
              {draft.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            <button type="button" className="mt-2 min-h-6 font-semibold underline decoration-2 underline-offset-4" onClick={() => update((d) => ({ ...d, notes: [] }))}>
              Got it
            </button>
          </Note>
        </div>
      ) : null}
      <div className="grid gap-5">
        {["name", "project", "description"].map((path) =>
          hints[path] ? <Field key={path} path={path} hint={hints[path]} doc={draft.document} schema={schema} errors={errors} onChange={set} /> : null,
        )}
      </div>
    </>
  );
}

// ISO 3166-1 alpha-2 regions the browser can name, minus retired, reserved and private-use
// codes. The API validates the choice (an unknown code is its 422).
const RETIRED = new Set(["AN", "BU", "CS", "DD", "DY", "FX", "HV", "NH", "RH", "SU", "TP", "UK", "VD", "YD", "YU", "ZR", "EU", "EZ", "UN", "ZZ", "AC", "CP", "DG", "EA", "IC", "TA"]);
let countries: { code: string; name: string }[] | null = null;
function countryList() {
  if (countries) return countries;
  const out: { code: string; name: string }[] = [];
  for (let a = 65; a <= 90; a += 1)
    for (let b = 65; b <= 90; b += 1) {
      const code = String.fromCharCode(a, b);
      if (RETIRED.has(code) || code.startsWith("X") || code.startsWith("Q")) continue;
      const name = countryName(code);
      if (name && name !== code && !/unknown/i.test(name)) out.push({ code, name });
    }
  countries = out.sort((x, y) => x.name.localeCompare(y.name));
  return countries;
}

export function WhereStep({ hints, schema, errors }: StepProps) {
  const { draft, set } = useDraft();
  const doc = draft.document;
  const countryId = useId();
  const placesId = useId();
  const country = String(getPath(doc, "geography.country") ?? "");
  const places = (getPath(doc, "geography.places") as string[] | undefined) ?? [];
  const placeErrors = errorsAt(errors, "geography.places");
  const countryErrors = errorsAt(errors, "geography.country");
  const advanced = Object.fromEntries(Object.entries(hints).filter(([path, h]) => path.startsWith("geography.") && h.advanced).map(([k, h]) => [k, { ...h, advanced: false }]));
  return (
    <>
      <StepIntro title="Where">The country decides phone formats, money and which sources apply. Places are cities or regions, in your own words.</StepIntro>
      <div className="grid gap-6">
        <FieldShell id={countryId} label="Country" help={hints["geography.country"]?.help} errors={countryErrors}>
          <select id={countryId} className={`${inputClass} max-w-sm`} value={country} onChange={(event) => set("geography.country", event.target.value)} aria-invalid={countryErrors.length > 0 || undefined}>
            {country && !countryList().some((c) => c.code === country) ? <option value={country}>{country}</option> : null}
            {countryList().map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </FieldShell>
        <FieldShell
          id={placesId}
          label="Places"
          help="Cities or regions, like “Pune” or “Greater Manchester”. Pip finds each one on the map before the search sets out."
          errors={placeErrors}
        >
          <ChipList id={placesId} values={places} itemLabel="place" placeholder="Add a city or region…" invalid={placeErrors.length > 0} onChange={(next) => set("geography.places", next)} />
        </FieldShell>
        {places.length === 0 && placeErrors.length === 0 ? (
          <Note>
            <span className="font-semibold">Not needed for a list-only search.</span> Everything you picked works from a list you upload, so no places are searched.
          </Note>
        ) : null}
        {hints["geography.areas"] ? (
          <Field
            path="geography.areas"
            hint={{ ...hints["geography.areas"], label: "Areas (optional)", help: "Neighbourhoods or districts inside the place, searched one by one. Leave it empty to search each place as a whole." }}
            doc={doc}
            schema={schema}
            errors={errors}
            onChange={set}
          />
        ) : null}
        {hints["geography.radius_km"] ? <Field path="geography.radius_km" hint={hints["geography.radius_km"]} doc={doc} schema={schema} errors={errors} onChange={set} /> : null}
        <details className="rounded-lg border-2 border-dashed border-rule-strong px-4 py-3">
          <summary className="cursor-pointer font-semibold">Map details</summary>
          <p className="mt-2 text-sm text-ink-2">The centre, state and timezone are filled in by looking the place up, unless you set them here.</p>
          <div className="mt-4">
            <HintFields prefix="geography" hints={advanced} doc={doc} schema={schema} errors={errors} onChange={set} />
          </div>
        </details>
      </div>
    </>
  );
}

export function FiltersStep({ hints, schema, errors, live }: StepProps) {
  const { draft, set } = useDraft();
  const unapplied = live.validation?.unapplied ?? [];
  const icpHints = Object.fromEntries(Object.entries(hints).filter(([path]) => path.startsWith("icp.")).map(([k, h]) => [k, { ...h, advanced: false }]));
  return (
    <>
      <StepIntro title="Filters">Leave out what you don’t want in the workbook. Filters apply to the exported finds; the search itself still looks everywhere.</StepIntro>
      <div className="grid gap-6">
        <HintFields prefix="filters" hints={hints} doc={draft.document} schema={schema} errors={errors} onChange={set} />
        {unapplied.length ? (
          <Note tone="warn">
            <p className="font-semibold">Set, but not acted on yet by this version:</p>
            <ul className="mt-1 list-disc pl-5">
              {unapplied.map((item) => (
                <li key={String(item)}>{String(item)}</li>
              ))}
            </ul>
          </Note>
        ) : null}
        {Object.keys(icpHints).length ? (
          <section aria-labelledby="icp-title" className="grid gap-4 rounded-lg border-2 border-rule p-4">
            <h3 id="icp-title" className="font-display text-xl font-bold">
              Ideal customer
            </h3>
            <Note tone="warn">
              <span className="font-semibold">This describes who you’re after, but it does not filter the finds.</span> It is kept with the search for reference
              and for AI drafting. Use the filters above to leave finds out.
            </Note>
            <HintFields prefix="icp" hints={icpHints} doc={draft.document} schema={schema} errors={errors} onChange={set} />
          </section>
        ) : null}
      </div>
    </>
  );
}

const DEPTHS: { value: "quick" | "balanced" | "deep"; title: string; text: string }[] = [
  { value: "quick", title: "Quick look", text: "Fewer pages per source. Good for a first taste." },
  { value: "balanced", title: "Balanced", text: "The usual. Pip’s default pace and depth." },
  { value: "deep", title: "Deep dive", text: "More pages and results per source. Takes longer." },
];
const BUDGETS = [15, 30, 60, 120, 240];
const chip = "press min-h-10 rounded-pill border-2 border-rule-strong bg-surface px-4 text-sm font-semibold aria-pressed:border-ink aria-pressed:bg-sky-soft";

export function TimeStep({ hints, errors }: StepProps) {
  const { draft, set } = useDraft();
  const depth = String(getPath(draft.document, "depth") ?? hints.depth?.default ?? "balanced");
  const budget = getPath(draft.document, "time_budget_minutes") as number | undefined;
  const budgetId = useId();
  const budgetErrors = errorsAt(errors, "time_budget_minutes");
  return (
    <>
      <StepIntro title="Time">How thorough, and how long it may take. With a time limit, Pip does the most promising parts first and says what it left out.</StepIntro>
      <fieldset className="grid gap-3">
        <legend className="mb-2 font-semibold">
          How thorough <span className="font-normal text-ink-2">(depth)</span>
        </legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {DEPTHS.map((option) => (
            <label
              key={option.value}
              className="press sticker flex cursor-pointer flex-col gap-1 rounded-lg bg-surface p-4 has-[:checked]:bg-sky-soft has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy"
            >
              <input type="radio" name="depth" className="sr-only" value={option.value} checked={depth === option.value} onChange={() => set("depth", option.value === "balanced" ? undefined : option.value)} />
              <span className="font-display text-lg font-bold">
                <span aria-hidden="true">{depth === option.value ? "● " : "○ "}</span>
                {option.title}
              </span>
              <span className="text-sm text-ink-2">{option.text}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-8">
        <FieldShell id={budgetId} label="Time limit" help="Minutes the search may take. No limit: it runs until every part is done." errors={budgetErrors}>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={budget === undefined} className={chip} onClick={() => set("time_budget_minutes", undefined)}>
              No limit
            </button>
            {BUDGETS.map((minutes) => (
              <button key={minutes} type="button" aria-pressed={budget === minutes} className={chip} onClick={() => set("time_budget_minutes", minutes)}>
                {minutes < 60 ? `${minutes} min` : `${minutes / 60} h`}
              </button>
            ))}
            <input
              id={budgetId}
              type="number"
              min={1}
              inputMode="numeric"
              className={`${inputClass} w-32`}
              placeholder="Minutes"
              value={budget ?? ""}
              aria-invalid={budgetErrors.length > 0 || undefined}
              onChange={(event) => set("time_budget_minutes", event.target.value === "" ? undefined : Number(event.target.value))}
            />
          </div>
        </FieldShell>
      </div>
    </>
  );
}

export function OutputStep({ hints, schema, errors }: StepProps) {
  const { draft, set } = useDraft();
  return (
    <>
      <StepIntro title="Output">The workbook is what you take away: an Overview tab and a Records tab, one row per business. The rest are extras.</StepIntro>
      <HintFields prefix="output" hints={hints} doc={draft.document} schema={schema} errors={errors} onChange={set} />
    </>
  );
}
