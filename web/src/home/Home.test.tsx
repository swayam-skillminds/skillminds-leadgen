import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeViolations } from "../test/axe";
import { FakeEventSource, stubFetch } from "../test/fakes";
import { renderApp } from "../test/renderApp";

const HEALTH = { status: "ok", version: "1.0.0", time: "2026-10-17T10:00:00Z", mode: "local", checks: {} };
const INBOX = { items: [], total: 0, limit: 5, offset: 0, unread: 0 };
const run = (id: number, status: string, done: number, total: number, fresh: number) => ({
  id, project_id: 1, project: "Pune dentists", saved_config_id: null, config_name: `Search ${id}`, kind: "run", status, error: null,
  created_at: "2026-10-17T09:00:00Z", started_at: null, finished_at: null, heartbeat_at: null, worker: null, attempts: 1,
  active_seconds: 0, new: fresh, updated: 0, units_done: done, units_total: total, estimate_p50_seconds: null, estimate_p90_seconds: null,
});

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("fieldbook.welcomed", "yes");
  FakeEventSource.instances = [];
  vi.stubGlobal("EventSource", FakeEventSource);
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => vi.unstubAllGlobals());

const BOARD_EMPTY = {
  "GET /api/v1/queue": { active: [], queued: [] },
  "GET /api/v1/schedules": { items: [], total: 0, limit: 500, offset: 0 },
};

const UNITS = ["North|Bakers", "North|Florists", "South|Bakers", "South|Florists"].map((where, i) => {
  const [area, category] = where.split("|");
  return {
    key: `local_business|google_maps|${area}|${category}`, lead_type: "local_business", source: "google_maps", area, category, scope: "combo",
    status: i < 2 ? "done" : i === 2 ? "running" : "queued", found: 3, new: 2, merged: 1, seconds: 40, expected_seconds: 50, priority: null,
    skip_reason: "", skip_class: null, error: "", started_at: null, finished_at: null,
  };
});

describe("Home status board", () => {
  it("shows what runs now, what finished since last look, what needs attention and what comes next", async () => {
    const finished = { ...run(6, "completed", 72, 72, 120), updated: 14, finished_at: "2026-12-02T09:00:00Z" };
    const { calls } = stubFetch({
      "GET /api/v1/health": HEALTH,
      "GET /api/v1/inbox": (url: URL) =>
        url.searchParams.get("unread") === "true"
          ? {
              items: [
                { id: 3, kind: "key_missing", title: "A source was skipped: the key sam-gov-api-key isn't configured", body: "", run_id: 6, project_id: 1, link: { setting: "keys", secret: "sam-gov-api-key", run_id: 6 }, created_at: "2026-12-02T09:00:00Z", read_at: null, read: false },
                { id: 2, kind: "run_completed", title: "Run 6 finished", body: "", run_id: 6, project_id: 1, link: { run_id: 6 }, created_at: "2026-12-02T09:00:00Z", read_at: null, read: false },
              ],
              total: 2, limit: 50, offset: 0, unread: 2,
            }
          : INBOX,
      "GET /api/v1/runs": (url: URL) =>
        url.searchParams.has("finished_after")
          ? // As the API does: only runs that ended after the moment asked for.
            Date.parse(finished.finished_at) > Date.parse(url.searchParams.get("finished_after") ?? "")
            ? { items: [finished], total: 1, limit: 50, offset: 0 }
            : { items: [], total: 0, limit: 50, offset: 0 }
          : { items: [finished], total: 1, limit: 6, offset: 0 },
      "GET /api/v1/queue": { active: [{ ...run(7, "running", 2, 4, 3), estimate_p50_seconds: 600, estimate_p90_seconds: 900 }], queued: [run(8, "queued", 0, 0, 0)] },
      "GET /api/v1/runs/7": { ...run(7, "running", 2, 4, 3), post_progress: [] },
      "GET /api/v1/runs/7/units": { items: UNITS, total: 4, limit: 500, offset: 0 },
      "GET /api/v1/runs/7/events/history": [
        { type: "progress", run_id: 7, seq: 5, at: "2026-12-03T09:10:00Z", units_done: 2, units_total: 4, units_skipped: 0, new: 3, merged: 0, elapsed_seconds: 300, eta_p50_seconds: 600, eta_p90_seconds: 1800, budget_remaining_seconds: null },
      ],
      "GET /api/v1/schedules": {
        items: [
          { id: 1, name: "Weekly bakers", saved_config_id: 4, config_name: "Pune bakers", cron: "30 6 * * 1", timezone: "Asia/Kolkata", enabled: true, only_new: true, overrides: {}, next_run_at: "2026-12-07T01:00:00Z", last_run_at: null, last_run_id: null, created_at: "2026-12-01T00:00:00Z", next_runs: [] },
        ],
        total: 1, limit: 500, offset: 0,
      },
    });
    localStorage.setItem("fieldbook.lastLooked", "2026-12-01T00:00:00.000Z");
    await renderApp("/");
    const running = await screen.findByTestId("running-run");
    expect(await within(running).findByText("50%")).toBeInTheDocument();
    expect(running).toHaveTextContent("2 of 4 parts explored, about 10 min left (up to 30 min)");
    expect(screen.getByTestId("board-running")).toHaveTextContent("1 search is waiting in line.");
    expect(calls.some((call) => call.startsWith("GET /api/v1/runs?") && call.includes("finished_after=2026-12-01T00%3A00%3A00.000Z"))).toBe(true);
    const finishedCard = screen.getByTestId("board-finished");
    expect(await within(finishedCard).findByText(/120 new finds/)).toBeInTheDocument();
    expect(within(finishedCard).getByRole("link", { name: "Download the workbook of Search 6" })).toHaveAttribute("href", "/api/v1/runs/6/export.xlsx");
    const attention = screen.getByTestId("board-attention");
    // Only items that ask for something: a finished run is news, not attention.
    expect(await within(attention).findByRole("link", { name: /sam-gov-api-key/ })).toHaveAttribute("href", "/settings/keys?secret=sam-gov-api-key");
    expect(within(attention).queryByText("Run 6 finished")).toBeNull();
    const coming = screen.getByTestId("board-coming");
    expect(await within(coming).findByText("Weekly bakers")).toBeInTheDocument();
    expect(coming).toHaveTextContent("Every Monday at 06:30");
    await userEvent.click(within(finishedCard).getByRole("button", { name: "Seen them" }));
    expect(await within(finishedCard).findByText(/Nothing finished since/)).toBeInTheDocument();
    expect(Date.parse(localStorage.getItem("fieldbook.lastLooked") ?? "")).toBeGreaterThan(Date.parse("2026-12-01T00:00:00Z"));
    expect(await axeViolations()).toEqual([]);
  });
});

describe("Home", () => {
  it("shows the workspace's real recent searches with their progress", async () => {
    stubFetch({
      "GET /api/v1/health": HEALTH,
      "GET /api/v1/inbox": INBOX,
      "GET /api/v1/runs": (url: URL) =>
        url.searchParams.has("finished_after")
          ? { items: [], total: 0, limit: 50, offset: 0 }
          : { items: [run(7, "running", 412, 648, 37), run(6, "completed", 72, 72, 120)], total: 2, limit: 6, offset: 0 },
      ...BOARD_EMPTY,
    });
    await renderApp("/");
    expect(await screen.findByRole("heading", { name: "Search 7" })).toBeInTheDocument();
    expect(screen.getByText("412 of 648 parts explored")).toBeInTheDocument();
    expect(screen.getByText("exploring now")).toBeInTheDocument();
    expect(screen.getByText("finished")).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it("invites the first search when there are none", async () => {
    stubFetch({ "GET /api/v1/health": HEALTH, "GET /api/v1/inbox": INBOX, "GET /api/v1/runs": { items: [], total: 0, limit: 6, offset: 0 }, ...BOARD_EMPTY });
    await renderApp("/");
    expect(await screen.findByRole("heading", { name: "No searches yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start your first search" })).toHaveAttribute("href", "/new");
  });

  it("says what failed and offers a retry", async () => {
    stubFetch({
      "GET /api/v1/health": HEALTH,
      "GET /api/v1/inbox": INBOX,
      // A fresh response per call: Recent and the board's "Finished" both ask for runs.
      "GET /api/v1/runs": () => new Response(JSON.stringify({ detail: "database is locked" }), { status: 500 }),
      ...BOARD_EMPTY,
    });
    await renderApp("/");
    const alerts = await screen.findAllByRole("alert");
    expect(alerts.some((alert) => alert.textContent?.includes("database is locked"))).toBe(true);
    expect(screen.getAllByRole("button", { name: "Try again" }).length).toBeGreaterThan(0);
  });

  it("is the welcome tour on a first visit", async () => {
    localStorage.clear();
    stubFetch({ "GET /api/v1/health": HEALTH, "GET /api/v1/inbox": INBOX });
    await renderApp("/");
    expect(await screen.findByRole("heading", { name: "Find your next customers" })).toBeInTheDocument();
    expect(screen.getByRole("search", { name: "Start a search" })).toBeInTheDocument();
  });
});
