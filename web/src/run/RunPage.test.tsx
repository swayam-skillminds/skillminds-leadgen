import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeViolations } from "../test/axe";
import { FakeEventSource, stubFetch } from "../test/fakes";
import { LEAD_TYPES } from "../test/fixtures";
import { renderApp } from "../test/renderApp";
import { toasts } from "../ui/toast";

// Fictional data only: a 2 x 2 map of one source, as the API shapes it.
const HEALTH = { status: "ok", version: "1.0.0", time: "2026-12-03T10:00:00Z", mode: "local", checks: {} };
const INBOX = { items: [], total: 0, limit: 5, offset: 0, unread: 0 };
const CATALOG = Object.entries(LEAD_TYPES).map(([key, value]) => ({ key, ...value }));

const UNITS = ["North|Bakers", "North|Florists", "South|Bakers", "South|Florists"].map((where, i) => {
  const [area, category] = where.split("|");
  return {
    key: `local_business|google_maps|${area}|${category}`, lead_type: "local_business", source: "google_maps", area, category, scope: "combo",
    status: i < 3 ? "done" : "partial", found: 3, new: 2, merged: 1, seconds: 40, expected_seconds: 50, priority: null,
    skip_reason: "", skip_class: null, error: "", started_at: null, finished_at: null,
  };
});

function run(status: string, extra: Record<string, unknown> = {}) {
  return {
    id: 42, project_id: 3, project: "Testville bakers", saved_config_id: 5, config_name: "Testville bakers", kind: "run", status, error: "",
    created_at: "2026-12-03T09:00:00Z", started_at: "2026-12-03T09:01:00Z", finished_at: null, heartbeat_at: null, worker: null, attempts: 1,
    active_seconds: 300, new: 6, updated: 2, units_done: 3, units_total: 4, estimate_p50_seconds: 600, estimate_p90_seconds: 900,
    config: { schema_version: 1, name: "Testville bakers", geography: { country: "IN", places: ["Testville"] }, time_budget_minutes: 15 },
    request: { time_budget_minutes: 15 }, checkpoint: {}, units: { done: 3, partial: 1 }, lead_types: {},
    per_source: [{ lead_type: "local_business", source: "google_maps", units: 4, done: 3, failed: 0, skipped: 0, found: 12, new: 6, merged: 2, seconds: 160, expected_seconds: 200 }],
    failures: { total: 1, by_reason: { blocked: 1 }, by_source: { google_maps: { blocked: 1 } } },
    organizations: { new: 6, updated: 2 }, estimate: { p50_seconds: 600, p90_seconds: 900 },
    actual: { elapsed_seconds: 300, new: 6, merged: 2, units_done: 3, units_skipped: 0, skipped_units: [], deadline_reached: false },
    ai_usage: { cost_usd: 0, calls: 0, rows: [] }, files: [], preview: null, post_progress: [],
    ...extra,
  };
}

const OVERVIEW = {
  scope: "run", run_id: 42, project_id: 3, project: "Testville bakers", against: null, generated_at: "2026-12-03T10:00:00Z",
  timezone: "Asia/Kolkata", currency: "INR", country: "IN", sorted_by: "score (highest first)",
  run_summary: [{ label: "Project", value: "Testville bakers" }, { label: "Run", value: "#42 · completed" }],
  totals: { records: 123456, new: 6, updated: 2, unchanged: 0, excluded_by_suppression: 0, left_out_by_filters: 0, avg_score: 41.5, with_phone: 8, with_email: 1, with_website: 4, with_signal: 0 },
  breakdowns: [{ title: "By score band", rows: [{ label: "40–59", records: 5, share: 0.625, avg_score: 45, with_phone: 5 }] }],
  coverage: [{ field: "Phone", filled: 8, coverage: 1, note: "Published numbers only." }],
  top: [{ rank: 1, id: 9, name: "Crumb & Co", score: 62.5, where: "North, Testville", what_header: "Category", what: "Bakers", phone: "+91 98000 00001", website: "https://crumb.example", signal: null }],
  legend: [], empty_reasons: [],
};

function routes(current: () => Record<string, unknown>, overrides: Record<string, unknown> = {}) {
  return stubFetch({
    "GET /api/v1/health": HEALTH,
    "GET /api/v1/inbox": INBOX,
    "GET /api/v1/catalog/lead-types": CATALOG,
    "GET /api/v1/catalog/sources": [],
    "GET /api/v1/runs/42": () => current(),
    "GET /api/v1/runs/42/events/history": [],
    "GET /api/v1/runs/42/units": (url: URL) => {
      const status = url.searchParams.get("status");
      const items = status ? UNITS.filter((u) => u.status === status) : UNITS;
      return { items, total: items.length, limit: 500, offset: 0 };
    },
    "GET /api/v1/runs/42/failures": { items: [{ id: 1, source: "google_maps", reason: "blocked", url: null, query: null, locality: "North", category: "Bakers", business: null, detail: "HTTP 429", created_at: "2026-12-03T09:05:00Z" }], total: 1, limit: 25, offset: 0 },
    "GET /api/v1/runs/42/overview": OVERVIEW,
    "GET /api/v1/queue": { active: [], queued: [] },
    ...overrides,
  });
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("fieldbook.welcomed", "yes");
  FakeEventSource.instances = [];
  vi.stubGlobal("EventSource", FakeEventSource);
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  toasts.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a finished run is its report", () => {
  it("puts the workbook first, names what didn't finish and mirrors the Overview in the run's number format", async () => {
    routes(() => run("completed", { finished_at: "2026-12-03T09:06:00Z" }));
    await renderApp("/runs/42");
    const workbook = await screen.findByTestId("run-workbook");
    expect(workbook).toHaveAttribute("href", "/api/v1/runs/42/export.xlsx");
    expect(screen.getByRole("link", { name: "CSV" })).toHaveAttribute("href", "/api/v1/runs/42/export.csv");
    expect(screen.getByRole("button", { name: "Send to Google Sheets" })).toBeInTheDocument();
    // Indian grouping for an IN run, as the workbook does.
    expect(await screen.findByText("1,23,456")).toBeInTheDocument();
    expect(within(screen.getByTestId("overview-top")).getByText("Crumb & Co")).toBeInTheDocument();
    expect(await screen.findByTestId("unfinished")).toHaveTextContent("1 part was cut short");
    await waitFor(() => expect(screen.getByTestId("unfinished")).toHaveTextContent("Google Maps in South · Florists"));
    // The map as the record, and no live stream for an ended run.
    expect(await screen.findByRole("region", { name: "This search’s map" })).toBeInTheDocument();
    expect(FakeEventSource.instances).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Run it again" })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it("says why an empty search is empty", async () => {
    routes(() => run("completed"), {
      "GET /api/v1/runs/42/overview": { ...OVERVIEW, totals: { ...OVERVIEW.totals, records: 0 }, top: [], breakdowns: [], empty_reasons: ["None of its 4 work units finished."] },
    });
    await renderApp("/runs/42");
    expect(await screen.findByTestId("overview-empty")).toHaveTextContent("None of its 4 work units finished.");
  });

  it("keeps the open tab in the URL", async () => {
    routes(() => run("completed"));
    const { router } = await renderApp("/runs/42?tab=units");
    expect(await screen.findByTestId("units-table")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Failures/ }));
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: "failures" }));
    expect(await screen.findByText("The site blocked us")).toBeInTheDocument();
  });
});

describe("a live run", () => {
  it("shows the numbers on top and follows the stream", async () => {
    routes(() => run("running"));
    await renderApp("/runs/42");
    expect(await screen.findByTestId("run-new")).toHaveTextContent("6");
    expect(screen.getByTestId("run-time")).toHaveTextContent("5 min of 15 min");
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    act(() => {
      FakeEventSource.instances[0].emit({ type: "progress", seq: 1, run_id: 42, at: "", units_done: 4, units_total: 4, units_skipped: 0, new: 9, merged: 2, elapsed_seconds: 360, eta_p50_seconds: 120, eta_p90_seconds: 300, budget_remaining_seconds: 500 } as never);
      FakeEventSource.instances[0].emit({ type: "activity", seq: 2, run_id: 42, at: "", phase: "post", text: "website enrichment: 3/9", lead_type: "local_business" } as never);
    });
    await waitFor(() => expect(screen.getByTestId("run-eta")).toHaveTextContent("2 min"));
    expect(screen.getByTestId("run-eta")).toHaveTextContent("Could be up to 5 min");
    expect(screen.getByTestId("run-activity")).toHaveTextContent("website enrichment: 3/9");
    expect(screen.getByTestId("run-parts")).toHaveTextContent("4 of 4");
  });

  it("cancels only after the 5-second window, and Undo inside it sends nothing", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let current = run("running");
    const { calls } = routes(() => current, { "POST /api/v1/runs/42/cancel": () => (current = run("stopping")) });
    await renderApp("/runs/42");
    fireEvent.click(await screen.findByRole("button", { name: "Cancel search" }));
    const undo = await screen.findByRole("button", { name: "Undo cancel" });
    await waitFor(() => expect(undo).toHaveFocus());
    expect(screen.getByTestId("toast")).toHaveTextContent("Cancelling in 5 seconds");
    fireEvent.click(undo);
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(calls.some((c) => c.startsWith("POST /api/v1/runs/42/cancel"))).toBe(false);
    expect(screen.getByRole("button", { name: "Cancel search" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel search" }));
    await act(() => vi.advanceTimersByTimeAsync(4900));
    expect(calls.some((c) => c.startsWith("POST /api/v1/runs/42/cancel"))).toBe(false);
    await act(() => vi.advanceTimersByTimeAsync(200));
    await waitFor(() => expect(calls.filter((c) => c.startsWith("POST /api/v1/runs/42/cancel"))).toHaveLength(1));
  });

  it("pauses at once, and Undo resumes once the pause has landed", async () => {
    let current = run("running");
    const { calls } = routes(() => current, {
      "POST /api/v1/runs/42/pause": () => {
        current = run("pausing");
        setTimeout(() => (current = run("paused")), 50);
        return current;
      },
      "POST /api/v1/runs/42/resume": () => (current = run("queued")),
    });
    await renderApp("/runs/42");
    fireEvent.click(await screen.findByRole("button", { name: "Pause" }));
    const toast = await screen.findByTestId("toast");
    expect(toast).toHaveTextContent("Pausing your search");
    fireEvent.click(within(toast).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(calls.some((c) => c.startsWith("POST /api/v1/runs/42/resume"))).toBe(true), { timeout: 3000 });
    expect(calls.filter((c) => c.startsWith("POST /api/v1/runs/42/pause"))).toHaveLength(1);
  });

  it("shows the line when a preview cuts in", async () => {
    routes(() => run("running"), {
      "GET /api/v1/queue": {
        active: [run("running")],
        queued: [{ ...run("queued"), id: 43, kind: "preview", config_name: "A quick look" }],
      },
    });
    await renderApp("/runs/42");
    const lane = await screen.findByTestId("queue");
    expect(lane).toHaveTextContent("A preview is cutting in");
    expect(lane).toHaveTextContent("preview, cuts in");
    expect(within(lane).getByRole("link", { current: "page" })).toHaveTextContent("this search");
  });
});
