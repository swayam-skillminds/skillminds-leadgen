import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fromEstimateUnit } from "./model";
import { simulatedEvents } from "../specimen/samples";
import { FakeEventSource, stubFetch } from "../test/fakes";
import { MUMBAI } from "../test/fixtures";
import { frameBatcher, useLiveGrid } from "./useLiveGrid";

function runUnit(u: (typeof MUMBAI.units)[number]) {
  return {
    key: u.key, lead_type: u.lead_type, source: u.source, area: u.area, category: u.category, scope: u.scope,
    status: "pending", found: 0, new: 0, merged: 0, seconds: null, expected_seconds: u.expected_seconds,
    priority: null, skip_reason: "", skip_class: null, error: "", started_at: null, finished_at: null,
  };
}

function Probe({ runId }: { runId: number }) {
  const { grid, status, error } = useLiveGrid(runId);
  const states = new Map<string, number>();
  for (const unit of grid.units.values()) states.set(unit.state, (states.get(unit.state) ?? 0) + 1);
  return (
    <div>
      <p data-testid="status">{status}</p>
      <p data-testid="error">{error}</p>
      <p data-testid="units">{grid.units.size}</p>
      <p data-testid="states">{[...states].sort().map(([s, n]) => `${s}:${n}`).join(" ")}</p>
      <p data-testid="post">{[...grid.post.values()].map((p) => `${p.lead_type}:${p.done}/${p.total}`).join(" ")}</p>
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
      "GET /api/v1/runs/42": { id: 42, post_progress: [{ lead_type: "local_business", done: 0, total: null, status: "running", step: "" }] },
    });
    render(<Probe runId={42} />);
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("live"));
    expect(screen.getByTestId("units")).toHaveTextContent("648");
    expect(calls.filter((c) => c.startsWith("GET /api/v1/runs/42/units"))).toHaveLength(2);
    const [source] = FakeEventSource.instances;
    expect(source.url).toBe("/api/v1/runs/42/events");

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

  it("says what failed when the run can't be loaded", async () => {
    stubFetch({ "GET /api/v1/runs/9": new Response(JSON.stringify({ detail: "no run 9", errors: [] }), { status: 404 }) });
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
    for (let i = 0; i < 500; i += 1) batcher.push({ type: "progress", run_id: 1, seq: i, at: "" });
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(batches).toEqual([500]);
    batcher.dispose();
  });
});
