// The welcome page's example map: invented places and kinds of business, shown with no
// numbers and labelled "Example" (UI-REDESIGN-PROMPT section 2.4). It runs once when it
// scrolls into view, through the real grid component (Pitch: the site behaves like the product).
import type { CellState } from "../grid/states";
import type { GridDescriptor, GridUnit } from "../grid/types";

export const DEMO_DESCRIPTOR: GridDescriptor = {
  axes: 2,
  rows: { label: "Places", fields: ["area"], margin: null, option: null },
  columns: { label: "Kinds of business", fields: ["category"], margin: null, option: null },
  switcher: null,
  post_band: null,
  post_only: false,
};

const PLACES = ["Kothrud", "Baner", "Aundh", "Viman Nagar"];
const KINDS = ["Caterers", "Florists", "Venues", "Decorators", "Photographers"];

export function demoUnits(state: CellState = "queued"): GridUnit[] {
  return PLACES.flatMap((area) =>
    KINDS.map((category) => ({
      key: `demo|maps|${area}|${category}`,
      lead_type: "local_business",
      source: "google_maps",
      area,
      category,
      state,
      new: null,
    })),
  );
}

/** The order the example explores: a diagonal sweep, three tiles at a time. */
export function demoSteps(): { key: string; state: CellState }[] {
  const units = demoUnits();
  const order = [...units].sort((a, b) => {
    const da = PLACES.indexOf(a.area!) + KINDS.indexOf(a.category!);
    const db = PLACES.indexOf(b.area!) + KINDS.indexOf(b.category!);
    return da - db || PLACES.indexOf(a.area!) - PLACES.indexOf(b.area!);
  });
  const steps: { key: string; state: CellState }[] = [];
  order.forEach((unit, i) => {
    steps.push({ key: unit.key, state: "running" });
    // Each tile finishes three steps after it starts; one partial tile for honesty's sake.
    if (i >= 2) steps.push({ key: order[i - 2].key, state: i === 9 ? "partial" : "done" });
  });
  steps.push({ key: order[order.length - 2].key, state: "done" }, { key: order[order.length - 1].key, state: "done" });
  return steps;
}
