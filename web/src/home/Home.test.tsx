import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeViolations } from "../test/axe";
import { stubFetch } from "../test/fakes";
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
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => vi.unstubAllGlobals());

describe("Home", () => {
  it("shows the workspace's real recent searches with their progress", async () => {
    stubFetch({
      "GET /api/v1/health": HEALTH,
      "GET /api/v1/inbox": INBOX,
      "GET /api/v1/runs": { items: [run(7, "running", 412, 648, 37), run(6, "completed", 72, 72, 120)], total: 2, limit: 6, offset: 0 },
    });
    await renderApp("/");
    expect(await screen.findByRole("heading", { name: "Search 7" })).toBeInTheDocument();
    expect(screen.getByText("412 of 648 parts explored")).toBeInTheDocument();
    expect(screen.getByText("exploring now")).toBeInTheDocument();
    expect(screen.getByText("finished")).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it("invites the first search when there are none", async () => {
    stubFetch({ "GET /api/v1/health": HEALTH, "GET /api/v1/inbox": INBOX, "GET /api/v1/runs": { items: [], total: 0, limit: 6, offset: 0 } });
    await renderApp("/");
    expect(await screen.findByRole("heading", { name: "No searches yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start your first search" })).toHaveAttribute("href", "/new");
  });

  it("says what failed and offers a retry", async () => {
    stubFetch({
      "GET /api/v1/health": HEALTH,
      "GET /api/v1/inbox": INBOX,
      "GET /api/v1/runs": new Response(JSON.stringify({ detail: "database is locked" }), { status: 500 }),
    });
    await renderApp("/");
    expect(await screen.findByRole("alert")).toHaveTextContent("database is locked");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("is the welcome tour on a first visit", async () => {
    localStorage.clear();
    stubFetch({ "GET /api/v1/health": HEALTH, "GET /api/v1/inbox": INBOX });
    await renderApp("/");
    expect(await screen.findByRole("heading", { name: "Find your next customers" })).toBeInTheDocument();
    expect(screen.getByRole("search", { name: "Start a search" })).toBeInTheDocument();
  });
});
