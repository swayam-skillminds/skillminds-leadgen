import type { Schemas } from "../api/client";
import type { SkipClass } from "../api/events";
import type { CellState } from "./states";

export type GridDescriptor = Schemas["GridDescriptor"];
export type GridAxis = Schemas["GridAxisOut"];
export type UnitField = GridAxis["fields"][number];

/** One work unit as the grid needs it, from an estimate, a run's units or its events. */
export interface GridUnit {
  key: string;
  lead_type: string;
  source: string;
  area: string | null;
  category: string | null;
  state: CellState;
  /** New organisations; null where there is no count yet (an estimate). */
  new: number | null;
  skip_class?: SkipClass | null;
  /** Why it was skipped, cut or failed, as the API says it. */
  reason?: string | null;
}

/** One lead type's block on the grid. */
export interface GridBlockData {
  leadType: string;
  title: string;
  descriptor: GridDescriptor;
  units: GridUnit[];
}

/** A lead type's post-discovery progress (`post_progress` events, GET /runs/{id}). */
export interface PostProgress {
  lead_type: string;
  done: number;
  total: number | null;
  status: "running" | "done" | "skipped" | "failed";
  step: string;
}

/** Selected rows and columns: the run's `options.areas` / `options.categories`.
 * null (or absent) = every value of that axis. */
export type GridSelection = Partial<Record<"areas" | "categories", string[] | null>>;
