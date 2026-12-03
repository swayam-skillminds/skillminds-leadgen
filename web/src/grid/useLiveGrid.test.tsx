import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fromEstimateUnit } from "./model";
import { simulatedEvents } from "../specimen/samples";
import { FakeEventSource, stubFetch } from "../test/fakes";
import { MUMBAI } from "../test/fixtures";
import { liveGrid } from "./model";
import { applyRunEvents, foldHistory, frameBatcher, runLive, useLiveGrid } from "./useLiveGrid";
import type { RunEvent } from "../api/events";

function runUnit(u: (typeof MUMBAI.units)[number]) {
  return {
    key: u.key, lead_type: u.lead_type, source: u.source, area: u.area, category: u.category, scope: u.scope,
    status: "pending", found: 0, new: 0, merged: 0, seconds: null, expected_seconds: u.expected_seconds,
    priority: null, skip_reason: "", skip_class: null, error: "", started_at: null, finished_at: null,
  };
}

function Probe({ runId, streamKey = "live" }: { runId: number; streamKey?: string | null }) {
  const { grid, status, error, progress, activity } = useLiveGrid(runId, streamKey);
  const states = new Map<string, number>();
  for (const unit of grid.units.values()) states.set(unit.state, (states.get(unit.state) ?? 0) + 1);
  return (
    <div>
      <p data-testid="status">{status}</p>
      <p data-testid="error">{error}</p>
      <p data-testid="units">{grid.units.size}</p>
      <p data-testid="states">{[...states].sort().map(([s, n]) => `${s}:${n}`).join(" ")}</p>
      <p data-testid="post">{[...grid.post.values()].map((p) => `${p.lead_type}:${p.done}/${p.total}`).join(" ")}</p>
      <p data-testid="progress">{progress ? `${progress.units_done}/${progress.units_total} new ${progress.new}` : ""}</p>
      <p data-testid="activity">{activity?.text ?? ""}</p>
    </div>
  );
}

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.stubGlobal("EventSource", FakeEventSource);
});
afterEach(() => vi.unstubAllGlobals());

describe("useLiveGrid", () => {
  it("loads a 648-unit checkpoint in pages, then follows the event stream until the run ends", async () => {
    const units = MUMBAI.units.map(runUnit);
    const { calls } = stubFetch({
      "GET /api/v1/runs/42/units": (url: URL) => {
        const offset = Number(url.searchParams.get("offset"));
        const limit = Number(url.searchParams.get("limit"));
        return { items: units.slice(offset, offset + limit), total: units.length, limit, offset };
      },
      "GET /api/v1/runs/42/events/history": [],
      "GET /api/v1/runs/42": { id: 42, post_progress: [{ lead_type: "local_business", done: 0, total: null, status: "running", step: "" }] },
    });
    render(<Probe runId={42} />);
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("live"));
    expect(screen.getByTestId("units")).toHaveTextContent("648");
    expect(calls.filter((c) => c.startsWith("GET /api/v1/runs/42/units"))).toHaveLength(2);
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1)); // opened by the effect after that render
    const [source] = FakeEventSource.instances;
    expect(source.url).toBe("/api/v1/runs/42/events?after=0");

    const events = simulatedEvents(MUMBAI.units.map(fromEstimateUnit), 42);
    await act(async () => {
      for (const event of events) source.emit(event);
      source.emit({ type: "post_progress", seq: 5000, lead_type: "local_business", done: 310, total: 310, status: "done", step: "website enrichment" } as never);
      await new Promise((resolve) => setTimeout(resolve, 40));
    });
    expect(screen.getByTestId("states")).toHaveTextContent(/^done:\d+ failed:\d+ partial:\d+$/);
    expect(screen.getByTestId("post")).toHaveTextContent("local_business:310/310");
    expect(screen.getByTestId("status")).toHaveTextContent("live");

    act(() => source.emit({ type: "run_state", seq: 5001, status: "completed", reason: "" } as never));
    expect(source.readyState).toBe(FakeEventSource.CLOSED);
    expect(screen.getByTestId("status")).toHaveTextContent("ended");
  });

  it("says what failed when the run can’t be loaded", async () => {
    const missing = () => new Response(JSON.stringify({ detail: "no run 9", errors: [] }), { status: 404 });
    stubFetch({ "GET /api/v1/runs/9": missing, "GET /api/v1/runs/9/events/history": missing });
    render(<Probe runId={9} />);
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("error"));
    expect(screen.getByTestId("error")).toHaveTextContent("no run 9");
    expect(FakeEventSource.instances).toHaveLength(0);
  });
});

describe("frameBatcher", () => {
  it("hands a burst of events over in one batch per frame", async () => {
    const batches: number[] = [];
    const batcher = frameBatcher((events) => batches.push(events.length));
    for (let i = 0; i < 500; i += 1) batcher.push({ type: "plan", run_id: 1, seq: i, at: "" });
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(batches).toEqual([500]);
    batcher.dispose();
  });
});

const PROGRESS = (seq: number, done: number) =>
  ({ type: "progress", seq, run_id: 7, at: "", units_done: done, units_total: 4, units_skipped: 0, new: done * 2, merged: 0, elapsed_seconds: done * 10, eta_p50_seconds: 30, eta_p90_seconds: 60, budget_remaining_seconds: null }) as RunEvent;

describe("reopening a run", () => {
  const checkpoint = () =>
    liveGrid([
      { key: "demo|maps|North|Bakers", lead_type: "demo", source: "maps", area: "North", category: "Bakers", state: "done", new: 2 },
      { key: "demo|maps|South|Bakers", lead_type: "demo", source: "maps", area: "South", category: "Bakers", state: "queued", new: 0 },
    ]);

  it("keeps the checkpoint's unit states and takes the numbers, activity and bands from the history", () => {
    const history = [
      { type: "unit_started", seq: 1, run_id: 7, at: "", unit: "demo|maps|South|Bakers", lead_type: "demo", source: "maps", area: "South", category: "Bakers", expected_seconds: 10 },
      { type: "unit_finished", seq: 2, run_id: 7, at: "", unit: "demo|maps|South|Bakers", lead_type: "demo", source: "maps", status: "partial", found: 1, new: 1, merged: 0, seconds: 3, error: "" },
      PROGRESS(3, 1),
      { type: "activity", seq: 4, run_id: 7, at: "", phase: "post", text: "website enrichment: 3/9", lead_type: "demo" },
      { type: "post_progress", seq: 5, run_id: 7, at: "", lead_type: "demo", done: 3, total: 9, status: "running", step: "website enrichment" },
    ] as RunEvent[];
    const state = foldHistory(history, checkpoint());
    // A resumed run re-queued the partial unit: the checkpoint (queued) wins over the old event.
    expect(state.grid.units.get("demo|maps|South|Bakers")?.state).toBe("queued");
    expect(state.grid.units.get("demo|maps|North|Bakers")?.state).toBe("done");
    expect(state.progress?.units_done).toBe(1);
    expect(state.activity?.text).toBe("website enrichment: 3/9");
    expect(state.grid.post.get("demo")).toMatchObject({ done: 3, total: 9 });
    expect(state.grid.seq).toBe(5);
    // A replayed event at or before the cursor changes nothing.
    expect(applyRunEvents(state, [PROGRESS(5, 4)])).toBe(state);
    expect(applyRunEvents(state, [PROGRESS(6, 2)]).progress?.units_done).toBe(2);
  });

  it("counts failure events so the failures list can refresh", () => {
    const state = applyRunEvents(runLive(), [
      { type: "failure", seq: 1, run_id: 7, at: "", source: "maps", reason: "blocked", detail: "", url: null },
      { type: "failure", seq: 2, run_id: 7, at: "", source: "maps", reason: "blocked", detail: "", url: null },
    ] as RunEvent[]);
    expect(state.failures).toBe(2);
  });

  it("replays the history, then streams only what comes after it; no stream once ended", async () => {
    const units = [
      { key: "demo|maps|North|Bakers", lead_type: "demo", source: "maps", area: "North", category: "Bakers", scope: "combo", status: "done", found: 2, new: 2, merged: 0, seconds: 3, expected_seconds: 10, priority: null, skip_reason: "", skip_class: null, error: "", started_at: null, finished_at: null },
    ];
    stubFetch({
      "GET /api/v1/runs/7/events/history": [PROGRESS(11, 4), { type: "activity", seq: 12, run_id: 7, at: "", phase: "finalise", text: "demo: rescore, export", lead_type: "demo" }],
      "GET /api/v1/runs/7/units": { items: units, total: 1, limit: 500, offset: 0 },
      "GET /api/v1/runs/7": { id: 7, post_progress: [] },
    });
    const view = render(<Probe runId={7} streamKey={null} />);
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("ended"));
    expect(screen.getByTestId("progress")).toHaveTextContent("4/4 new 8");
    expect(screen.getByTestId("activity")).toHaveTextContent("demo: rescore, export");
    expect(screen.getByTestId("states")).toHaveTextContent("done:1");
    expect(FakeEventSource.instances).toHaveLength(0);

    // The run is resumed: the page follows again from the last event it has.
    view.rerender(<Probe runId={7} streamKey="attempt-2" />);
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    expect(FakeEventSource.instances[0].url).toBe("/api/v1/runs/7/events?after=12");
    expect(screen.getByTestId("status")).toHaveTextContent("live");
  });

  it("catches up from the history when the page stops following before the stream said the run ended", async () => {
    const unit = { key: "demo|maps|North|Bakers", lead_type: "demo", source: "maps", area: "North", category: "Bakers", scope: "combo", status: "running", found: 0, new: 0, merged: 0, seconds: null, expected_seconds: 10, priority: null, skip_reason: "", skip_class: null, error: "", started_at: null, finished_at: null };
    const finished = { type: "unit_finished", seq: 13, run_id: 7, at: "", unit: unit.key, lead_type: "demo", source: "maps", status: "done", found: 2, new: 2, merged: 0, seconds: 3 };
    const { calls } = stubFetch({
      "GET /api/v1/runs/7/events/history": (url: URL) => (url.searchParams.get("after") === "12" ? [finished] : [PROGRESS(12, 0)]),
      "GET /api/v1/runs/7/units": { items: [unit], total: 1, limit: 500, offset: 0 },
      "GET /api/v1/runs/7": { id: 7, post_progress: [] },
    });
    const view = render(<Probe runId={7} streamKey="attempt-1" />);
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    expect(screen.getByTestId("states")).toHaveTextContent("running:1");
    // The status poll sees the end first: the page stops following, then reads what it missed.
    view.rerender(<Probe runId={7} streamKey={null} />);
    await waitFor(() => expect(screen.getByTestId("states")).toHaveTextContent("done:1"));
    expect(calls.filter((c) => c.includes("events/history")).at(-1)).toContain("after=12");
    expect(screen.getByTestId("status")).toHaveTextContent("ended");
  });
});
