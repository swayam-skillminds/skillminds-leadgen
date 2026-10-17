import { describe, expect, it } from "vitest";
import { simulatedEvents } from "../specimen/samples";
import { LEAD_TYPES, MUMBAI, NASHIK } from "../test/fixtures";
import {
  MARGIN,
  applyEvents,
  axisValue,
  cellId,
  fromEstimateUnit,
  fromRunUnit,
  layoutBlock,
  liveGrid,
  parseUnitKey,
  summarize,
} from "./model";
import type { GridUnit } from "./types";

const lb = LEAD_TYPES.local_business.grid;

const unit = (over: Partial<GridUnit>): GridUnit => ({
  key: "k",
  lead_type: "local_business",
  source: "google_maps",
  area: "A",
  category: "C",
  state: "done",
  new: 1,
  ...over,
});

describe("layout from the catalog descriptor", () => {
  it("lays the Mumbai preset out as 9 areas x 8 categories, 9 sources per cell", () => {
    const units = MUMBAI.units.map(fromEstimateUnit);
    const layout = layoutBlock(units, lb, { place: MUMBAI.place, order: { area: MUMBAI.areas, category: MUMBAI.categories } });
    expect(units).toHaveLength(648);
    expect(layout.rows!.map((r) => r.id)).toEqual(MUMBAI.areas);
    expect(layout.columns.map((c) => c.id)).toEqual(MUMBAI.categories);
    expect(layout.cells.size).toBe(72);
    for (const keys of layout.cells.values()) expect(keys).toHaveLength(9);
    expect(layout.sources).toHaveLength(9);
    expect(layout.unplaced).toEqual([]);
  });

  it("puts run-wide units in the margin row and area-wide units in the margin column (Nashik)", () => {
    const units = NASHIK.units.map(fromEstimateUnit);
    const layout = layoutBlock(units, lb, { place: NASHIK.place, order: { area: NASHIK.areas, category: NASHIK.categories } });
    expect(layout.rows![0]).toEqual({ id: MARGIN, label: "Whole Nashik", margin: true });
    expect(layout.columns[0]).toEqual({ id: MARGIN, label: "All categories", margin: true });
    const corner = layout.cells.get(cellId(MARGIN, MARGIN)) ?? [];
    const runWide = NASHIK.units.filter((u) => u.area === null && u.category === null).map((u) => u.key);
    expect(corner).toEqual(runWide);
    const areaWide = NASHIK.units.filter((u) => u.area !== null && u.category === null);
    expect(areaWide.length).toBeGreaterThan(0);
    for (const u of areaWide) expect(layout.cells.get(cellId(u.area, MARGIN))).toContain(u.key);
    const placed = [...layout.cells.values()].reduce((n, keys) => n + keys.length, 0);
    expect(placed).toBe(NASHIK.units.length);
  });

  it("gives one-axis lead types a single row, and takes the first non-empty field", () => {
    const hiring = LEAD_TYPES.hiring.grid;
    expect(hiring.rows).toBeNull();
    const units = [
      unit({ key: "hiring|greenhouse|*|acme", lead_type: "hiring", source: "greenhouse", area: null, category: "acme" }),
      unit({ key: "hiring|hn_whos_hiring|*|*", lead_type: "hiring", source: "hn_whos_hiring", area: null, category: null }),
    ];
    const layout = layoutBlock(units, hiring);
    expect(layout.rows).toBeNull();
    expect(layout.columns.map((c) => c.id)).toEqual(["acme", "hn_whos_hiring"]);
    expect(axisValue(units[1], hiring.columns)).toBe("hn_whos_hiring");
  });

  it("every lead type in the catalog has a descriptor the layout understands", () => {
    for (const [key, { grid }] of Object.entries(LEAD_TYPES)) {
      expect(grid.axes === 2 ? grid.rows : null, key).toEqual(grid.rows);
      expect(grid.columns.fields.length, key).toBeGreaterThan(0);
    }
  });
});

describe("the mixed-cell rule", () => {
  it("shows the least-finished state: running > queued > partial > done", () => {
    expect(summarize([unit({ state: "done" }), unit({ state: "partial" })]).state).toBe("partial");
    expect(summarize([unit({ state: "partial" }), unit({ state: "queued" })]).state).toBe("queued");
    expect(summarize([unit({ state: "queued" }), unit({ state: "running" })]).state).toBe("running");
  });

  it("counts new organisations and failures, and only shows failed when nothing else is there", () => {
    const mixed = summarize([unit({ state: "done", new: 14 }), unit({ state: "failed", new: 0 }), unit({ state: "done", new: 3 })]);
    expect(mixed).toMatchObject({ state: "done", newCount: 17, failed: 1, units: 3 });
    expect(summarize([unit({ state: "failed" }), unit({ state: "skipped" })]).state).toBe("failed");
    expect(summarize([unit({ state: "not_run", new: null }), unit({ state: "skipped", new: null })])).toMatchObject({ state: "not_run", newCount: null });
    expect(summarize([]).state).toBeNull();
  });
});

describe("API data and events become grid units", () => {
  it("maps estimate units: fits -> queued, budget -> skipped, key -> not run", () => {
    const base = MUMBAI.units[0];
    expect(fromEstimateUnit(base).state).toBe("queued");
    expect(fromEstimateUnit({ ...base, fits: false, skip_class: "budget", skipped_reason: "doesn’t fit" }).state).toBe("skipped");
    expect(fromEstimateUnit({ ...base, fits: false, unavailable: "key not configured: SAM.gov" }).state).toBe("not_run");
  });

  it("maps a run's checkpoint statuses", () => {
    const row = {
      key: "local_business|google_maps|A|C", lead_type: "local_business", source: "google_maps", area: "A", category: "C",
      scope: "combo", status: "pending" as const, found: 0, new: 0, merged: 0, seconds: null, expected_seconds: 1,
      priority: null, skip_reason: "", skip_class: null, error: "", started_at: null, finished_at: null,
    };
    expect(fromRunUnit(row).state).toBe("queued");
    expect(fromRunUnit({ ...row, status: "partial", new: 4 })).toMatchObject({ state: "partial", new: 4 });
    expect(fromRunUnit({ ...row, status: "skipped", skip_class: "key" }).state).toBe("not_run");
    expect(fromRunUnit({ ...row, status: "skipped", skip_class: "budget" }).state).toBe("skipped");
  });

  it("parses unit keys, with * for none", () => {
    expect(parseUnitKey("local_business|stayvista|*|*")).toEqual({ lead_type: "local_business", source: "stayvista", area: null, category: null });
    expect(parseUnitKey("local_business|google_maps|Baner|Venues")).toMatchObject({ area: "Baner", category: "Venues" });
  });

  it("applies events, ignores replays it already has, and keeps identity when nothing changed", () => {
    const units = MUMBAI.units.slice(0, 3).map(fromEstimateUnit);
    let grid = liveGrid(units);
    const [a] = units;
    grid = applyEvents(grid, [
      { type: "unit_started", run_id: 1, seq: 1, at: "", unit: a.key, lead_type: a.lead_type, source: a.source, area: a.area, category: a.category, expected_seconds: null },
    ]);
    expect(grid.units.get(a.key)!.state).toBe("running");
    grid = applyEvents(grid, [
      { type: "unit_finished", run_id: 1, seq: 2, at: "", unit: a.key, lead_type: a.lead_type, source: a.source, status: "partial", found: 5, new: 4, merged: 0, seconds: 3, error: "" },
      { type: "post_progress", run_id: 1, seq: 3, at: "", lead_type: "local_business", done: 3, total: 10, status: "running", step: "website enrichment" },
    ]);
    expect(grid.units.get(a.key)).toMatchObject({ state: "partial", new: 4 });
    expect(grid.post.get("local_business")).toMatchObject({ done: 3, total: 10 });
    const same = applyEvents(grid, [
      { type: "unit_started", run_id: 1, seq: 1, at: "", unit: a.key, lead_type: a.lead_type, source: a.source, area: a.area, category: a.category, expected_seconds: null },
    ]);
    expect(same).toBe(grid);
    const skipped = applyEvents(grid, [
      { type: "unit_skipped", run_id: 1, seq: 4, at: "", unit: units[1].key, lead_type: "local_business", source: units[1].source, reason: "no key", skip_class: "key" },
      { type: "unit_skipped", run_id: 1, seq: 5, at: "", unit: units[2].key, lead_type: "local_business", source: units[2].source, reason: "budget", skip_class: "budget" },
    ]);
    expect(skipped.units.get(units[1].key)!.state).toBe("not_run");
    expect(skipped.units.get(units[2].key)!.state).toBe("skipped");
  });

  it("takes a 648-unit run's 1,296 events in well under a frame's budget per batch", () => {
    const units = MUMBAI.units.map(fromEstimateUnit);
    const events = simulatedEvents(units, 7);
    expect(events).toHaveLength(1296);
    let grid = liveGrid(units);
    const start = performance.now();
    for (let i = 0; i < events.length; i += 11) grid = applyEvents(grid, events.slice(i, i + 11));
    const perBatch = (performance.now() - start) / Math.ceil(events.length / 11);
    expect([...grid.units.values()].every((u) => ["done", "failed", "partial"].includes(u.state))).toBe(true);
    expect(perBatch).toBeLessThan(4);
  });
});
