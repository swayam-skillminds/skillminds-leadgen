import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useMemo, useReducer, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { RunEvent } from "../api/events";
import { everyStateUnits, simulatedEvents } from "../specimen/samples";
import { LEAD_TYPES, MUMBAI } from "../test/fixtures";
import { GridBlock } from "./GridBlock";
import { applyEvents, fromEstimateUnit, liveGrid, type LiveGrid } from "./model";
import { TerritoryGrid } from "./TerritoryGrid";
import type { GridSelection, GridUnit } from "./types";

const LB = LEAD_TYPES.local_business;

function block(units: GridUnit[], leadType = "local_business") {
  const { title, grid } = LEAD_TYPES[leadType];
  return { leadType, title, descriptor: grid, units };
}

const cell = (name: RegExp | string) => screen.getByRole("gridcell", { name });
/** The block's unit summary line, whose parts are separate spans. */
const summaryLine = (text: string) => screen.getByText((_, el) => el?.tagName === "P" && el.textContent === text);

describe("cell states", () => {
  it("shows every state with its glyph and a screen-reader summary", () => {
    render(<GridBlock block={block(everyStateUnits())} place="Pune" keyHref={(s) => `/settings/keys?secret=${s}`} />);
    expect(cell("Kothrud, Venues: done, 14 new, 1 source failed")).toHaveAttribute("data-state", "done");
    expect(cell("Kothrud, Caterers: exploring, 3 new")).toHaveAttribute("data-state", "running");
    expect(cell("Kothrud, Florists: waiting")).toHaveAttribute("data-state", "queued");
    expect(cell("Baner, Venues: partly done, picks up again on resume, 4 new")).toHaveAttribute("data-state", "partial");
    expect(cell("Baner, Caterers: failed, 0 new")).toHaveAttribute("data-state", "failed");
    expect(cell("Baner, Florists: skipped, didn’t fit the time budget")).toHaveClass("hatch");
    expect(cell(/Aundh, Caterers: not run, key missing/)).toHaveAttribute("data-state", "not_run");
    expect(cell("Aundh, Florists: nothing planned")).toHaveAttribute("data-state", "empty");
    // Each state has its own glyph, so it never depends on colour.
    const glyphs = new Set([...document.querySelectorAll("svg[data-state]")].map((svg) => svg.getAttribute("data-state")));
    expect(glyphs).toEqual(new Set(["done", "running", "queued", "partial", "failed", "skipped", "not_run"]));
    // The corner mark only where a source failed under a different state.
    expect(cell("Kothrud, Venues: done, 14 new, 1 source failed").querySelector("[data-corner=failed]")).not.toBeNull();
    expect(cell("Aundh, Venues: done, 27 new").querySelector("[data-corner=failed]")).toBeNull();
  });

  it("puts run-wide and area-wide units in the margins, labelled with the place", () => {
    render(<GridBlock block={block(everyStateUnits())} place="Pune" />);
    expect(screen.getByRole("rowheader", { name: "Whole Pune" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "All categories" })).toBeInTheDocument();
    expect(cell("Whole Pune, All categories: done, 41 new")).toBeInTheDocument();
    expect(cell("Whole Pune, Venues: exploring, 6 new")).toBeInTheDocument();
    expect(cell("Kothrud, All categories: partly done, picks up again on resume, 9 new")).toBeInTheDocument();
  });

  it("links a not-run cell straight to its key in Settings", async () => {
    const onNavigate = vi.fn();
    render(<GridBlock block={block(everyStateUnits())} place="Pune" keyHref={(s) => `/settings/keys?secret=${s}`} onNavigate={onNavigate} />);
    const link = screen.getByRole("link", { name: /Aundh, Caterers: not run, key missing\. Set the key/ });
    expect(link).toHaveAttribute("href", "/settings/keys?secret=google_maps");
    await userEvent.click(link);
    expect(onNavigate).toHaveBeenCalledWith("/settings/keys?secret=google_maps");
  });

  it("source chips show one source's units; All shows the combined cell", async () => {
    render(<GridBlock block={block(everyStateUnits())} place="Pune" />);
    const chips = screen.getByRole("radiogroup", { name: "Local businesses: show sources" });
    expect(within(chips).getByRole("radio", { name: "All" })).toBeChecked();
    expect(cell("Aundh, Venues: done, 27 new")).toBeInTheDocument();
    await userEvent.click(within(chips).getByRole("radio", { name: "google_search" }));
    expect(cell("Aundh, Venues: done, 5 new")).toBeInTheDocument();
    expect(cell("Kothrud, Venues: failed, 0 new")).toBeInTheDocument();
    expect(cell("Aundh, Caterers: nothing planned")).toBeInTheDocument();
  });

  it("draws one-axis lead types as a single row and the post-discovery band", () => {
    const units: GridUnit[] = [
      { key: "tenders|ted|*|*", lead_type: "tenders", source: "ted", area: null, category: null, state: "done", new: 4 },
      { key: "tenders|sam_gov|*|*", lead_type: "tenders", source: "sam_gov", area: null, category: null, state: "not_run", new: null },
    ];
    render(<GridBlock block={block(units, "tenders")} />);
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(cell("ted: done, 4 new")).toBeInTheDocument();
    expect(cell("sam_gov: not run, key missing")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).toBeNull(); // the cells are sources already
  });

  it("shows post-discovery progress, known total or not", () => {
    const units = everyStateUnits();
    const { rerender } = render(<GridBlock block={block(units)} />);
    expect(screen.getByText(/starts once the map is explored/)).toBeInTheDocument();
    rerender(<GridBlock block={block(units)} post={{ lead_type: "local_business", done: 40, total: 310, status: "running", step: "website enrichment" }} />);
    const bar = screen.getByRole("progressbar", { name: "Enrichment: in progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "40");
    expect(bar).toHaveAttribute("aria-valuemax", "310");
    expect(bar).toHaveAttribute("aria-valuetext", "website enrichment: 40 of 310");
    rerender(<GridBlock block={block(units)} post={{ lead_type: "local_business", done: 12, total: null, status: "running", step: "" }} />);
    expect(screen.getByRole("progressbar")).not.toHaveAttribute("aria-valuenow");
    expect(screen.getByText("12 done, total not known yet")).toBeInTheDocument();
  });
});

function Selectable({ initial = {} as GridSelection, onChange = (_: GridSelection) => {} }) {
  const [selection, setSelection] = useState<GridSelection>(initial);
  return (
    <GridBlock
      block={block(everyStateUnits())}
      place="Pune"
      selection={selection}
      onSelectionChange={(next) => {
        setSelection(next);
        onChange(next);
      }}
    />
  );
}

describe("selection by whole rows and columns", () => {
  it("toggles rows (options.areas) and columns (options.categories), never margins", async () => {
    const onChange = vi.fn();
    render(<Selectable onChange={onChange} />);
    const baner = screen.getByRole("rowheader", { name: /Baner/ });
    expect(baner).toHaveAttribute("aria-selected", "true");
    await userEvent.click(baner);
    expect(onChange).toHaveBeenLastCalledWith({ areas: ["Kothrud", "Aundh"] });
    expect(screen.getByRole("rowheader", { name: /Baner/ })).toHaveAttribute("aria-selected", "false");
    expect(cell("Baner, Venues: partly done, picks up again on resume, 4 new, excluded")).toHaveClass("opacity-40");
    await userEvent.click(screen.getByRole("columnheader", { name: /Florists/ }));
    expect(onChange).toHaveBeenLastCalledWith({ areas: ["Kothrud", "Aundh"], categories: ["Venues", "Caterers"] });
    // Selecting it again restores "every value" (null), in plan order.
    await userEvent.click(screen.getByRole("rowheader", { name: /Baner/ }));
    expect(onChange).toHaveBeenLastCalledWith({ areas: null, categories: ["Venues", "Caterers"] });
    // Margins aren't options: they carry no selection state.
    expect(screen.getByRole("rowheader", { name: "Whole Pune" })).not.toHaveAttribute("aria-selected");
  });

  it("is read-only where the descriptor maps no option", () => {
    const units: GridUnit[] = [
      { key: "registrations|companies_house|London|*", lead_type: "registrations", source: "companies_house", area: "London", category: null, state: "queued", new: null },
    ];
    render(<GridBlock block={block(units, "registrations")} selection={{}} onSelectionChange={() => {}} />);
    expect(screen.getByRole("rowheader", { name: "London" })).not.toHaveAttribute("aria-selected");
    expect(screen.getByRole("grid")).not.toHaveAttribute("aria-multiselectable");
  });

  it("toggles with Space and Enter on a focused header", async () => {
    const onChange = vi.fn();
    render(<Selectable onChange={onChange} />);
    const kothrud = screen.getByRole("rowheader", { name: /Kothrud/ });
    act(() => kothrud.focus());
    await userEvent.keyboard(" ");
    expect(onChange).toHaveBeenLastCalledWith({ areas: ["Baner", "Aundh"] });
    await userEvent.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith({ areas: null });
  });
});

describe("keyboard", () => {
  it("has one tab stop and moves between cells and headers with the arrow keys", async () => {
    render(
      <>
        <button type="button">before</button>
        <GridBlock block={block(everyStateUnits())} place="Pune" />
      </>,
    );
    await userEvent.click(screen.getByRole("button", { name: "before" }));
    await userEvent.tab(); // the source chips come first
    await userEvent.tab();
    expect(document.activeElement).toBe(cell("Whole Pune, All categories: done, 41 new"));
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(cell("Whole Pune, Venues: exploring, 6 new"));
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(cell("Kothrud, Venues: done, 14 new, 1 source failed"));
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(document.activeElement).toBe(screen.getByRole("rowheader", { name: "Kothrud" }));
    await userEvent.keyboard("{ArrowUp}{ArrowUp}");
    expect(document.activeElement).toBe(screen.getByRole("columnheader", { name: /Areas \/ Categories/ }));
    await userEvent.keyboard("{Control>}{End}{/Control}");
    expect(document.activeElement).toBe(cell("Aundh, Florists: nothing planned"));
    await userEvent.keyboard("{Home}");
    expect(document.activeElement).toBe(screen.getByRole("rowheader", { name: "Aundh" }));
    await userEvent.keyboard("{PageUp}");
    expect(document.activeElement).toBe(screen.getByRole("columnheader", { name: /Areas \/ Categories/ }));
    // Only one element of the grid is in the tab order.
    expect(screen.getByRole("grid").querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    await userEvent.tab();
    expect(screen.getByRole("grid").contains(document.activeElement)).toBe(false);
  });
});

function LiveMumbai({ onReady }: { onReady: (push: (events: RunEvent[]) => void) => void }) {
  const units = useMemo(() => MUMBAI.units.map(fromEstimateUnit), []);
  const [grid, dispatch] = useReducer((state: LiveGrid, events: RunEvent[]) => applyEvents(state, events), undefined, () => liveGrid(units));
  onReady(dispatch);
  const blocks = useMemo(() => [{ leadType: "local_business", title: LB.title, descriptor: LB.grid, units: [...grid.units.values()] }], [grid.units]);
  return <TerritoryGrid blocks={blocks} place="Mumbai" order={{ area: MUMBAI.areas, category: MUMBAI.categories }} />;
}

describe("live updates at 648 units", () => {
  it("renders the Mumbai plan and follows a whole run's events", () => {
    let push: (events: RunEvent[]) => void = () => {};
    render(<LiveMumbai onReady={(fn) => (push = fn)} />);
    expect(screen.getAllByRole("gridcell")).toHaveLength(72);
    expect(summaryLine("648 parts\u2009·\u2009648 waiting")).toBeInTheDocument();
    const events = simulatedEvents(MUMBAI.units.map(fromEstimateUnit));
    const timings: number[] = [];
    for (let i = 0; i < events.length; i += 11) {
      const start = performance.now();
      act(() => push(events.slice(i, i + 11)));
      timings.push(performance.now() - start);
    }
    timings.sort((a, b) => a - b);
    const done = events.filter((e) => e.type === "unit_finished" && e.status === "done").length;
    const failed = events.filter((e) => e.type === "unit_finished" && e.status === "failed").length;
    const partial = events.filter((e) => e.type === "unit_finished" && e.status === "partial").length;
    expect(summaryLine(`648 parts\u2009·\u2009${done} done\u2009·\u2009${partial} partly done\u2009·\u2009${failed} failed`)).toBeInTheDocument();
    expect(screen.queryAllByRole("gridcell").filter((c) => c.getAttribute("data-state") === "queued")).toHaveLength(0);
    // jsdom is far slower than a browser; this guards against a render per unit, not frames.
    const median = timings[Math.floor(timings.length / 2)];
    expect(median).toBeLessThan(50);
  });
});
