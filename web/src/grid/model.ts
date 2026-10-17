// Pure functions behind the territory grid: where a unit sits, how a cell sums up its
// units, and how API data and run events become grid units. Layout only: nothing here
// estimates, scores or decides anything the API hasn't said (A.2.1).
import type { Schemas } from "../api/client";
import type { RunEvent } from "../api/events";
import { STATE_RANK, type CellState } from "./states";
import type { GridAxis, GridDescriptor, GridUnit, PostProgress, UnitField } from "./types";

export const MARGIN = "\u0000margin";

export interface AxisValue {
  /** The axis value, or MARGIN for the margin row/column. */
  id: string;
  label: string;
  margin: boolean;
}

export interface BlockLayout {
  rows: AxisValue[] | null;
  columns: AxisValue[];
  /** cell id -> unit keys, in unit order. */
  cells: Map<string, string[]>;
  /** Units no axis value or margin can place (shouldn't happen; counted, not hidden). */
  unplaced: string[];
  sources: string[];
}

export const cellId = (row: string | null, column: string) => `${row ?? ""}\u0001${column}`;

/** A unit's value on an axis: the first non-empty of its fields, else the margin. */
export function axisValue(unit: Pick<GridUnit, "area" | "category" | "source">, axis: GridAxis) {
  for (const field of axis.fields) {
    const value = unit[field];
    if (value) return value;
  }
  return axis.margin !== null ? MARGIN : null;
}

export function marginLabel(axis: GridAxis, place: string | null | undefined): string {
  return (axis.margin ?? "").replaceAll("{place}", place || "run");
}

/**
 * Lays a block out: margin first, then values in `order` (when given, e.g. the
 * config's areas) or in the order units first name them (plan order).
 */
export function layoutBlock(
  units: GridUnit[],
  descriptor: GridDescriptor,
  options: { place?: string | null; order?: Partial<Record<UnitField, string[]>> } = {},
): BlockLayout {
  const rowAxis = descriptor.rows;
  const columnAxis = descriptor.columns;
  const rowSeen = new Map<string, true>();
  const columnSeen = new Map<string, true>();
  const cells = new Map<string, string[]>();
  const unplaced: string[] = [];
  const sources = new Map<string, true>();

  for (const unit of units) {
    sources.set(unit.source, true);
    const column = axisValue(unit, columnAxis);
    const row = rowAxis ? axisValue(unit, rowAxis) : null;
    if (column === null || (rowAxis && row === null)) {
      unplaced.push(unit.key);
      continue;
    }
    columnSeen.set(column, true);
    if (row !== null) rowSeen.set(row, true);
    const id = cellId(row, column);
    const list = cells.get(id);
    if (list) list.push(unit.key);
    else cells.set(id, [unit.key]);
  }

  const values = (axis: GridAxis, seen: Map<string, true>): AxisValue[] => {
    const preferred = options.order?.[axis.fields[0]] ?? [];
    const ordered = [
      ...preferred.filter((value) => seen.has(value)),
      ...[...seen.keys()].filter((value) => value !== MARGIN && !preferred.includes(value)),
    ];
    const list = ordered.map((value) => ({ id: value, label: value, margin: false }));
    if (seen.has(MARGIN)) {
      list.unshift({ id: MARGIN, label: marginLabel(axis, options.place), margin: true });
    }
    return list;
  };

  return {
    rows: rowAxis ? values(rowAxis, rowSeen) : null,
    columns: values(columnAxis, columnSeen),
    cells,
    unplaced,
    sources: [...sources.keys()],
  };
}

export interface CellSummary {
  /** The glyph's state; null when the cell has no work (in this source filter). */
  state: CellState | null;
  units: number;
  /** New organisations across its units; null when none of them has a count. */
  newCount: number | null;
  /** Units that ended failed (the corner mark when the cell shows another state). */
  failed: number;
  notRun: number;
}

/** Sums up a cell (A.5's mixed-cell rule): least-finished state, new count, failures. */
export function summarize(units: (GridUnit | undefined)[]): CellSummary {
  let state: CellState | null = null;
  let newCount: number | null = null;
  let failed = 0;
  let notRun = 0;
  let count = 0;
  for (const unit of units) {
    if (!unit) continue;
    count += 1;
    if (state === null || STATE_RANK[unit.state] < STATE_RANK[state]) state = unit.state;
    if (unit.new !== null) newCount = (newCount ?? 0) + unit.new;
    if (unit.state === "failed") failed += 1;
    if (unit.state === "not_run") notRun += 1;
  }
  return { state, units: count, newCount, failed, notRun };
}

/** "lead_type|source|area|category" with "*" for none (leadtypes/base.WorkUnit.key). */
export function parseUnitKey(key: string) {
  const parts = key.split("|");
  const none = (value: string | undefined) => (value === undefined || value === "*" ? null : value);
  return {
    lead_type: parts[0] ?? "",
    source: parts[1] ?? "",
    area: none(parts.length > 4 ? parts.slice(2, -1).join("|") : parts[2]),
    category: none(parts.length > 3 ? parts[parts.length - 1] : undefined),
  };
}

/** A unit of the estimate's per-unit plan (POST /estimate `units[]`). */
export function fromEstimateUnit(unit: Schemas["EstimateUnit"]): GridUnit {
  const notRun = unit.unavailable !== null || unit.skip_class === "key";
  return {
    key: unit.key,
    lead_type: unit.lead_type,
    source: unit.source,
    area: unit.area,
    category: unit.category,
    state: notRun ? "not_run" : unit.fits ? "queued" : "skipped",
    new: null,
    skip_class: notRun ? "key" : unit.skip_class,
    reason: unit.unavailable ?? unit.skipped_reason,
  };
}

/** A unit of a run's checkpoint (GET /runs/{id}/units). */
export function fromRunUnit(unit: Schemas["WorkUnit"]): GridUnit {
  const state: CellState =
    unit.status === "pending"
      ? "queued"
      : unit.status === "skipped"
        ? unit.skip_class === "key"
          ? "not_run"
          : "skipped"
        : unit.status;
  return {
    key: unit.key,
    lead_type: unit.lead_type,
    source: unit.source,
    area: unit.area,
    category: unit.category,
    state,
    new: unit.new,
    skip_class: unit.skip_class ?? null,
    reason: unit.error || unit.skip_reason || null,
  };
}

const FINISHED: Record<string, CellState> = {
  done: "done",
  failed: "failed",
  partial: "partial",
  skipped: "skipped",
};

/** The live state of a run on the grid: units by key, post-discovery bands by lead type. */
export interface LiveGrid {
  units: Map<string, GridUnit>;
  post: Map<string, PostProgress>;
  /** The last event applied (a reconnect resumes after it). */
  seq: number;
  runState: string | null;
}

export function liveGrid(units: GridUnit[] = [], post: PostProgress[] = []): LiveGrid {
  return {
    units: new Map(units.map((unit) => [unit.key, unit])),
    post: new Map(post.map((band) => [band.lead_type, band])),
    seq: 0,
    runState: null,
  };
}

/**
 * Applies a batch of run events (SSE) to the grid. Returns the same object when nothing
 * on the grid changed, so React skips the render; batches keep a 648-unit run's event
 * rate to one render per frame.
 */
export function applyEvents(grid: LiveGrid, events: RunEvent[]): LiveGrid {
  let units: Map<string, GridUnit> | null = null;
  let post: Map<string, PostProgress> | null = null;
  let seq = grid.seq;
  let runState = grid.runState;

  const unitOf = (key: string): GridUnit => {
    const current = (units ?? grid.units).get(key);
    if (current) return current;
    const parsed = parseUnitKey(key);
    return { key, ...parsed, state: "queued", new: null };
  };
  const put = (unit: GridUnit) => {
    units ??= new Map(grid.units);
    units.set(unit.key, unit);
  };

  for (const event of events) {
    if (event.seq && event.seq <= grid.seq) continue; // a replay of what we have
    seq = Math.max(seq, event.seq || 0);
    switch (event.type) {
      case "unit_started":
        put({ ...unitOf(event.unit), state: "running", reason: null });
        break;
      case "unit_finished":
        put({
          ...unitOf(event.unit),
          state: FINISHED[event.status] ?? "done",
          new: event.new,
          reason: event.error || null,
        });
        break;
      case "unit_skipped": {
        const key = event.skip_class === "key";
        put({
          ...unitOf(event.unit),
          state: key ? "not_run" : "skipped",
          skip_class: event.skip_class,
          reason: event.reason,
        });
        break;
      }
      case "post_progress":
        post ??= new Map(grid.post);
        post.set(event.lead_type, {
          lead_type: event.lead_type,
          done: event.done,
          total: event.total,
          status: event.status,
          step: event.step,
        });
        break;
      case "run_state":
        runState = event.status;
        break;
      default:
        break;
    }
  }
  if (!units && !post && seq === grid.seq && runState === grid.runState) return grid;
  return { units: units ?? grid.units, post: post ?? grid.post, seq, runState };
}
