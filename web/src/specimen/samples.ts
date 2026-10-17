// Specimen data: invented units that put every cell state on screen. It's used only on
// /specimen and in tests, and is labelled as invented wherever it shows.
import type { RunEvent } from "../api/events";
import type { CellState } from "../grid/states";
import type { GridDescriptor, GridUnit } from "../grid/types";

const unit = (
  lead_type: string,
  source: string,
  area: string | null,
  category: string | null,
  state: CellState,
  newCount: number | null = null,
): GridUnit => ({
  key: [lead_type, source, area ?? "*", category ?? "*"].join("|"),
  lead_type,
  source,
  area,
  category,
  state,
  new: newCount,
  skip_class: state === "not_run" ? "key" : state === "skipped" ? "budget" : null,
});

/** One small local_business block with every state, a mixed cell and both margins. */
export function everyStateUnits(): GridUnit[] {
  const lb = "local_business";
  return [
    unit(lb, "stayvista", null, null, "done", 41),
    unit(lb, "wedmegood", null, "Venues", "running", 6),
    unit(lb, "google_maps", "Kothrud", null, "partial", 9),
    unit(lb, "google_maps", "Kothrud", "Venues", "done", 14),
    unit(lb, "google_search", "Kothrud", "Venues", "failed", 0),
    unit(lb, "google_maps", "Kothrud", "Caterers", "running", 3),
    unit(lb, "google_search", "Kothrud", "Caterers", "queued"),
    unit(lb, "google_maps", "Kothrud", "Florists", "queued"),
    unit(lb, "google_maps", "Baner", "Venues", "partial", 4),
    unit(lb, "google_maps", "Baner", "Caterers", "failed", 0),
    unit(lb, "google_maps", "Baner", "Florists", "skipped"),
    unit(lb, "justdial", "Baner", "Florists", "skipped"),
    unit(lb, "google_maps", "Aundh", "Venues", "done", 22),
    unit(lb, "google_search", "Aundh", "Venues", "done", 5),
    unit(lb, "google_maps", "Aundh", "Caterers", "not_run"),
  ];
}

/** A few invented units for a lead type, laid out by its real descriptor. */
export function unitsFor(leadType: string, descriptor: GridDescriptor): GridUnit[] {
  const states: CellState[] = ["done", "running", "queued", "partial", "failed", "skipped", "not_run"];
  const columnField = descriptor.columns.fields[0];
  const rowField = descriptor.rows?.fields[0];
  const columns = ["Alpha", "Bravo", "Charlie"];
  const rows = descriptor.rows ? ["North", "South"] : [null];
  const out: GridUnit[] = [];
  let i = 0;
  for (const row of rows) {
    for (const column of columns) {
      const fields = { area: null as string | null, category: null as string | null, source: "specimen" };
      fields[columnField] = column;
      if (rowField && row) fields[rowField] = row;
      const state = states[i % states.length];
      out.push({
        key: `${leadType}|${fields.source}|${fields.area ?? "*"}|${fields.category ?? "*"}|${i}`,
        lead_type: leadType,
        ...fields,
        state,
        new: state === "queued" || state === "not_run" || state === "skipped" ? null : (i * 7) % 23,
      });
      i += 1;
    }
  }
  return out;
}

/** An invented run over a plan's units: each unit starts, then ends done (mostly),
 * failed or partial. Deterministic, for the specimen replay and the 648-unit test. */
export function simulatedEvents(units: GridUnit[], runId = 0): RunEvent[] {
  const events: RunEvent[] = [];
  let seq = 0;
  const at = new Date(0).toISOString();
  units.forEach((u, index) => {
    if (u.state === "not_run") {
      events.push({ type: "unit_skipped", run_id: runId, seq: ++seq, at, unit: u.key, lead_type: u.lead_type, source: u.source, reason: "key not configured", skip_class: "key" });
      return;
    }
    events.push({ type: "unit_started", run_id: runId, seq: ++seq, at, unit: u.key, lead_type: u.lead_type, source: u.source, area: u.area, category: u.category, expected_seconds: null });
    const status = index % 29 === 0 ? "failed" : index % 41 === 0 ? "partial" : "done";
    events.push({ type: "unit_finished", run_id: runId, seq: ++seq, at, unit: u.key, lead_type: u.lead_type, source: u.source, status, found: (index * 7) % 19, new: status === "failed" ? 0 : (index * 5) % 13, merged: 0, seconds: 1, error: status === "failed" ? "blocked" : "" });
  });
  return events;
}
