// Form fields generated from the run-config schema's UI hints (GET /schema/run-config `ui`):
// one per field path, its widget, label, help, default and enum from the API. Lists of
// strings and of named items are chip inputs; anything the form can't say well is left to
// the Config editor, and says so.
import { useId, useState, type ReactNode } from "react";
import { getPath, type ConfigError, type Doc } from "./draft";

export interface Hint {
  label: string;
  help: string;
  widget: "text" | "number" | "checkbox" | "select" | "multiselect" | "list" | "group";
  default: unknown;
  enum: string[] | null;
  required: boolean;
  step: string;
  advanced: boolean;
  hidden: boolean;
}

export type Hints = Record<string, Hint>;
export type JsonSchema = Record<string, unknown>;
export interface Suggestion {
  value: string;
  label?: string;
}

/** The JSON Schema node at a dotted path, following $ref and `X | None`. */
export function schemaAt(root: JsonSchema, path: string): JsonSchema | null {
  const defs = (root.$defs ?? {}) as Record<string, JsonSchema>;
  const resolve = (node: JsonSchema | undefined): JsonSchema | null => {
    if (!node) return null;
    const ref = node.$ref;
    if (typeof ref === "string" && ref.startsWith("#/$defs/")) return resolve({ ...defs[ref.slice(8)], ...node, $ref: undefined });
    for (const key of ["anyOf", "allOf"]) {
      const options = ((node[key] as JsonSchema[] | undefined) ?? []).filter((o) => o.type !== "null");
      if (options.length === 1) return resolve({ ...options[0], [key]: undefined });
    }
    return node;
  };
  let node = resolve(root);
  for (const part of path.split(".").filter(Boolean)) {
    const props = (node?.properties ?? {}) as Record<string, JsonSchema>;
    node = resolve(props[part]);
    if (!node) return null;
  }
  return node;
}

/** The direct children of `prefix` in hint order (the schema's own field order). */
export function childPaths(hints: Hints, prefix: string): string[] {
  const depth = prefix ? prefix.split(".").length + 1 : 1;
  return Object.keys(hints).filter((path) => (prefix ? path.startsWith(`${prefix}.`) : true) && path.split(".").length === depth);
}

export const errorsAt = (errors: ConfigError[], path: string) =>
  errors.filter((error) => {
    const at = error.loc.join(".");
    return at === path || at.startsWith(`${path}.`);
  });

export const inputClass =
  "min-h-11 w-full rounded-md border-2 border-rule-strong bg-paper px-3 text-[0.9375rem] placeholder:text-ink-2 focus-visible:border-navy aria-[invalid=true]:border-tangerine-deep";

export function FieldShell({
  id,
  label,
  help,
  errors,
  children,
  inline = false,
}: {
  id: string;
  label: ReactNode;
  help?: string;
  errors: ConfigError[];
  children: ReactNode;
  inline?: boolean;
}) {
  return (
    <div className={inline ? "flex items-start gap-3" : "grid gap-1.5"}>
      {inline ? children : null}
      <div className={inline ? "grid gap-0.5" : "contents"}>
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        {help ? (
          <p id={`${id}-help`} className="max-w-[60ch] text-sm text-ink-2">
            {help}
          </p>
        ) : null}
      </div>
      {inline ? null : children}
      {errors.length ? (
        <p id={`${id}-error`} className="text-sm font-semibold text-tangerine-deep">
          {errors.map((error) => error.msg.replace(/^Value error, /, "")).join(" ")}
        </p>
      ) : null}
    </div>
  );
}

const describedBy = (id: string, help?: string, errors?: ConfigError[]) =>
  [help ? `${id}-help` : null, errors?.length ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;

/** Chips for a list of strings: Enter or a comma adds, × removes. */
export function ChipList({
  id,
  values,
  onChange,
  suggestions = [],
  placeholder,
  describedBy: described,
  invalid,
  itemLabel = "item",
}: {
  id: string;
  values: string[];
  onChange: (values: string[]) => void;
  suggestions?: Suggestion[];
  placeholder?: string;
  describedBy?: string;
  invalid?: boolean;
  itemLabel?: string;
}) {
  const [text, setText] = useState("");
  const listId = `${id}-suggestions`;
  const add = (raw: string) => {
    const parts = raw
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part && !values.includes(part));
    if (parts.length) onChange([...values, ...parts]);
    setText("");
  };
  return (
    <div className="grid gap-2">
      {values.length ? (
        <ul className="flex flex-wrap gap-2" aria-label={`Chosen (${values.length})`}>
          {values.map((value) => (
            <li key={value} className="inline-flex items-center gap-1 rounded-pill border-2 border-ink bg-accent-soft py-0.5 pl-3 pr-1 text-sm font-semibold">
              {suggestions.find((s) => s.value === value)?.label ?? value}
              <button
                type="button"
                className="press inline-flex size-7 items-center justify-center rounded-pill hover:bg-surface"
                aria-label={`Remove ${itemLabel} ${value}`}
                onClick={() => onChange(values.filter((v) => v !== value))}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <input
          id={id}
          value={text}
          list={suggestions.length ? listId : undefined}
          placeholder={placeholder ?? "Type and press Enter…"}
          aria-describedby={described}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          className={inputClass}
          onChange={(event) => {
            const next = event.target.value;
            // A suggestion picked from the list arrives whole: add it at once.
            if (suggestions.some((s) => s.value === next)) add(next);
            else setText(next);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              add(text);
            } else if (event.key === "Backspace" && !text && values.length) {
              onChange(values.slice(0, -1));
            }
          }}
          onBlur={() => text.trim() && add(text)}
        />
        <button type="button" className="press min-h-11 shrink-0 rounded-pill border-2 border-ink bg-surface px-4 font-semibold hover:bg-paper-2" onClick={() => add(text)}>
          Add
        </button>
      </div>
      {suggestions.length ? (
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </datalist>
      ) : null}
    </div>
  );
}

const labelOfEnum = (value: string) => value.replace(/_/g, " ");

/** One generated field. Lists of objects keep their other fields while chips edit the names. */
export function Field({
  path,
  hint,
  doc,
  schema,
  errors,
  onChange,
  suggestions,
}: {
  path: string;
  hint: Hint;
  doc: Doc;
  schema: JsonSchema;
  errors: ConfigError[];
  onChange: (path: string, value: unknown) => void;
  suggestions?: Suggestion[];
}) {
  const id = useId();
  const mine = errorsAt(errors, path);
  const value = getPath(doc, path);
  const shown = value ?? hint.default;
  const described = describedBy(id, hint.help, mine);
  const invalid = mine.length > 0 || undefined;

  switch (hint.widget) {
    case "checkbox":
      return (
        <FieldShell id={id} label={hint.label} help={hint.help} errors={mine} inline>
          <input
            id={id}
            type="checkbox"
            className="mt-0.5 size-6 shrink-0 accent-[var(--fb-navy)]"
            checked={Boolean(shown)}
            aria-describedby={described}
            onChange={(event) => onChange(path, event.target.checked)}
          />
        </FieldShell>
      );
    case "number":
      return (
        <FieldShell id={id} label={hint.label} help={hint.help} errors={mine}>
          <input
            id={id}
            type="number"
            inputMode="decimal"
            className={`${inputClass} max-w-48`}
            value={value === undefined || value === null ? "" : String(value)}
            placeholder={hint.default != null ? `Default: ${String(hint.default)}` : "Not set"}
            aria-describedby={described}
            aria-invalid={invalid}
            onChange={(event) => onChange(path, event.target.value === "" ? undefined : Number(event.target.value))}
          />
        </FieldShell>
      );
    case "select":
      return (
        <FieldShell id={id} label={hint.label} help={hint.help} errors={mine}>
          <select
            id={id}
            className={`${inputClass} max-w-xs`}
            value={value === undefined || value === null ? "" : String(value)}
            aria-describedby={described}
            aria-invalid={invalid}
            onChange={(event) => onChange(path, event.target.value || undefined)}
          >
            <option value="">{hint.default != null ? `Default (${labelOfEnum(String(hint.default))})` : "Not set"}</option>
            {(hint.enum ?? []).map((option) => (
              <option key={option} value={option}>
                {labelOfEnum(option)}
              </option>
            ))}
          </select>
        </FieldShell>
      );
    case "multiselect": {
      const chosen = Array.isArray(shown) ? (shown as string[]) : [];
      return (
        <fieldset className="grid gap-1.5" aria-describedby={described}>
          <legend className="font-semibold">{hint.label}</legend>
          {hint.help ? (
            <p id={`${id}-help`} className="max-w-[60ch] text-sm text-ink-2">
              {hint.help}
            </p>
          ) : null}
          <div className="mt-1 flex flex-wrap gap-2">
            {(hint.enum ?? []).map((option) => {
              const on = chosen.includes(option);
              return (
                <label
                  key={option}
                  className="press inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-pill border-2 border-rule-strong bg-surface px-3 text-sm font-semibold has-[:checked]:border-ink has-[:checked]:bg-accent-soft has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy"
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    onChange={() => onChange(path, on ? chosen.filter((c) => c !== option) : [...chosen, option])}
                  />
                  <span aria-hidden="true">{on ? "✓" : "+"}</span>
                  {labelOfEnum(option)}
                </label>
              );
            })}
          </div>
          {mine.length ? (
            <p id={`${id}-error`} className="text-sm font-semibold text-tangerine-deep">
              {mine.map((e) => e.msg).join(" ")}
            </p>
          ) : null}
        </fieldset>
      );
    }
    case "list": {
      const items = (schemaAt(schema, path)?.items ?? {}) as JsonSchema;
      const itemNode = schemaAt({ ...schema, properties: { x: items } } as JsonSchema, "x") ?? items;
      const list = Array.isArray(value) ? (value as unknown[]) : [];
      const named = itemNode.type === "object" && Boolean((itemNode.properties as Record<string, unknown> | undefined)?.name);
      if (itemNode.type === "object" && !named) {
        return (
          <FieldShell id={id} label={hint.label} help={hint.help} errors={mine}>
            <p id={id} className="text-sm text-ink-2">
              {list.length ? `${list.length} set.` : "None set."} These are edited in Config mode.
            </p>
          </FieldShell>
        );
      }
      const names = list.map((item) => (named ? String((item as { name?: unknown })?.name ?? "") : String(item)));
      return (
        <FieldShell id={id} label={hint.label} help={hint.help} errors={mine}>
          <ChipList
            id={id}
            values={names}
            suggestions={suggestions}
            describedBy={described}
            invalid={invalid}
            itemLabel={hint.label.toLowerCase()}
            onChange={(next) => {
              if (!named) {
                const numeric = itemNode.type === "integer" || itemNode.type === "number";
                onChange(path, numeric ? next.map(Number).filter((n) => !Number.isNaN(n)) : next);
                return;
              }
              // Keep each named item's other settings (aliases, queries ...).
              const byName = new Map(list.map((item) => [String((item as { name?: unknown }).name), item]));
              onChange(path, next.map((name) => byName.get(name) ?? { name }));
            }}
          />
        </FieldShell>
      );
    }
    case "group":
      return null;
    default:
      return (
        <FieldShell id={id} label={hint.label} help={hint.help} errors={mine}>
          <input
            id={id}
            className={inputClass}
            value={value === undefined || value === null ? "" : String(value)}
            placeholder={hint.default != null && hint.default !== "" ? `Default: ${String(hint.default)}` : undefined}
            aria-describedby={described}
            aria-invalid={invalid}
            onChange={(event) => onChange(path, event.target.value === "" ? undefined : event.target.value)}
          />
        </FieldShell>
      );
  }
}

/** Every child field of `prefix`, groups as nested fieldsets, advanced ones behind a
 * disclosure. `skip` leaves out fields a step renders itself (sources, lists). */
export function HintFields({
  prefix,
  hints,
  doc,
  schema,
  errors,
  onChange,
  skip = [],
  suggestions = {},
  depth = 0,
}: {
  prefix: string;
  hints: Hints;
  doc: Doc;
  schema: JsonSchema;
  errors: ConfigError[];
  onChange: (path: string, value: unknown) => void;
  skip?: string[];
  suggestions?: Record<string, Suggestion[]>;
  depth?: number;
}) {
  const paths = childPaths(hints, prefix).filter((path) => !hints[path].hidden && !skip.includes(path.split(".").pop() ?? ""));
  const render = (path: string) => {
    const hint = hints[path];
    if (hint.widget === "group") {
      if (depth >= 2 || childPaths(hints, path).length === 0) return null;
      return (
        <fieldset key={path} className="grid gap-4 rounded-lg border-2 border-rule p-4">
          <legend className="px-1 font-display font-bold">{hint.label}</legend>
          {hint.help ? <p className="-mt-2 text-sm text-ink-2">{hint.help}</p> : null}
          <HintFields prefix={path} hints={hints} doc={doc} schema={schema} errors={errors} onChange={onChange} suggestions={suggestions} depth={depth + 1} />
        </fieldset>
      );
    }
    return <Field key={path} path={path} hint={hint} doc={doc} schema={schema} errors={errors} onChange={onChange} suggestions={suggestions[path]} />;
  };
  const basic = paths.filter((path) => !hints[path].advanced);
  const advanced = paths.filter((path) => hints[path].advanced);
  return (
    <div className="grid gap-5">
      {basic.map(render)}
      {advanced.length ? (
        <details className="rounded-lg border-2 border-dashed border-rule-strong px-4 py-3">
          <summary className="cursor-pointer font-semibold">More settings ({advanced.length})</summary>
          <div className="mt-4 grid gap-5">{advanced.map(render)}</div>
        </details>
      ) : null}
    </div>
  );
}
