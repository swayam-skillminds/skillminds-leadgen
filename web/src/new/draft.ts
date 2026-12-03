// The search being shaped (UI-2): one run-config document shared by the Form and the Config
// editor, plus the run options the grid's row/column selection maps to. Everything here is
// document plumbing (paths, storage, diffs); the API validates, estimates and runs it.

export type Doc = Record<string, unknown>;
export type Path = (string | number)[];

export interface DraftOptions {
  /** Selected rows / columns of a selectable grid (`options.areas` / `options.categories`). */
  areas?: string[] | null;
  categories?: string[] | null;
}

export interface SavedRef {
  id: number;
  version: number;
  name: string;
  /** The saved version's document, as JSON: a Run saves a new version only when it changed. */
  baseline: string;
}

export interface Draft {
  document: Doc;
  options: DraftOptions;
  /** Where it started, in words ("Ready-made: Mumbai event vendors", "Your description"). */
  origin: string;
  saved: SavedRef | null;
  /** What the ICP builder said about its draft (shown on Basics until dismissed). */
  notes?: string[];
}

export const STEPS = ["basics", "where", "what", "filters", "time", "ai", "output"] as const;
export type Step = (typeof STEPS)[number];

export const STEP_TITLES: Record<Step, string> = {
  basics: "Basics",
  where: "Where",
  what: "What",
  filters: "Filters",
  time: "Time",
  ai: "AI",
  output: "Output",
};

export const isStep = (value: unknown): value is Step => typeof value === "string" && (STEPS as readonly string[]).includes(value);

// --- paths -----------------------------------------------------------------------------------

export const splitPath = (path: string): Path => path.split(".").filter(Boolean);

export function getPath(doc: unknown, path: Path | string): unknown {
  let node: unknown = doc;
  for (const part of typeof path === "string" ? splitPath(path) : path) {
    if (node === null || typeof node !== "object") return undefined;
    node = (node as Record<string | number, unknown>)[part];
  }
  return node;
}

const isEmptyValue = (value: unknown) =>
  value === undefined || value === "" || (Array.isArray(value) && value.length === 0);

/** A copy of `doc` with `path` set; `undefined` (or an empty string or list) removes the key
 * and then any object it leaves empty, so the document only says what was chosen. */
export function setPath(doc: Doc, path: Path | string, value: unknown): Doc {
  const parts = typeof path === "string" ? splitPath(path) : path;
  if (parts.length === 0) return (value as Doc) ?? {};
  const [head, ...rest] = parts;
  const copy = { ...doc } as Record<string | number, unknown>;
  if (rest.length === 0) {
    if (isEmptyValue(value)) delete copy[head];
    else copy[head] = value;
    return copy as Doc;
  }
  const child = copy[head];
  const next = setPath(child && typeof child === "object" && !Array.isArray(child) ? (child as Doc) : {}, rest, value);
  if (Object.keys(next).length === 0) delete copy[head];
  else copy[head] = next;
  return copy as Doc;
}

export const pathString = (path: Path) => path.join(".");

// --- the starting documents ------------------------------------------------------------------

/** A blank search: the schema's own example shape, without its place and category. */
export function blankDocument(): Doc {
  return {
    schema_version: 1,
    name: "My search",
    project: "My search",
    geography: { country: "IN", places: [] },
    lead_types: { local_business: { categories: [] } },
  };
}

export function newDraft(document: Doc, origin: string, extra: Partial<Draft> = {}): Draft {
  return { document, options: {}, origin, saved: null, ...extra };
}

// --- storage: the draft survives a reload (per tab), never the URL ---------------------------

const KEY = "fieldbook.draft.v1";

export function loadDraft(): Draft | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as Draft;
    return draft && typeof draft.document === "object" ? draft : null;
  } catch {
    return null;
  }
}

export function storeDraft(draft: Draft | null) {
  try {
    if (draft) sessionStorage.setItem(KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Private mode or a full quota: the draft lives for this page only.
  }
}

/** Stable JSON (sorted keys): two documents that say the same thing compare equal. */
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === "object" && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : inner,
  );
}

// --- suggestions as changes: the planner's revised config against ours ------------------------

export interface Change {
  path: Path;
  before: unknown;
  after: unknown;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Every place two documents differ, as small as it can be said: objects are compared key by
 * key, anything else (lists included) as a whole. Accepting a change sets `after` at `path`. */
export function diffDocuments(before: unknown, after: unknown, path: Path = []): Change[] {
  if (isObject(before) && isObject(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    return keys.flatMap((key) => diffDocuments(before[key], after[key], [...path, key]));
  }
  if (isObject(after) && before === undefined) {
    return Object.keys(after).flatMap((key) => diffDocuments(undefined, after[key], [...path, key]));
  }
  return canonical(before) === canonical(after) ? [] : [{ path, before, after }];
}

// --- line diff: comparing two versions --------------------------------------------------------

export type DiffLine = { kind: "same" | "added" | "removed"; text: string };

/** A line diff (longest common subsequence), for comparing two versions' YAML. */
export function diffLines(a: string, b: string): DiffLine[] {
  const left = a.split("\n");
  const right = b.split("\n");
  const n = left.length;
  const m = right.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1)
    for (let j = m - 1; j >= 0; j -= 1)
      lcs[i][j] = left[i] === right[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (left[i] === right[j]) {
      out.push({ kind: "same", text: left[i] });
      i += 1;
      j += 1;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push({ kind: "removed", text: left[i] });
      i += 1;
    } else {
      out.push({ kind: "added", text: right[j] });
      j += 1;
    }
  }
  while (i < n) out.push({ kind: "removed", text: left[i++] });
  while (j < m) out.push({ kind: "added", text: right[j++] });
  return out;
}

// --- validation errors -----------------------------------------------------------------------

export interface ConfigError {
  loc: Path;
  msg: string;
  type?: string;
}

export function asConfigErrors(errors: unknown[]): ConfigError[] {
  return errors.map((error) => {
    if (error && typeof error === "object" && "msg" in error) {
      const e = error as { loc?: unknown; msg: unknown; type?: unknown };
      return {
        loc: Array.isArray(e.loc) ? (e.loc as Path) : [],
        msg: String(e.msg),
        type: typeof e.type === "string" ? e.type : undefined,
      };
    }
    return { loc: [], msg: String(error) };
  });
}

/** "geography › places: Field required" in words a person reads. */
export function errorText(error: ConfigError): string {
  const msg = error.msg.replace(/^Value error, /, "");
  return error.loc.length ? `${error.loc.join(" › ")}: ${msg}` : msg;
}
