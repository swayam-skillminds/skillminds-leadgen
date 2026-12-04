import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeViolations } from "../test/axe";
import { FakeEventSource, stubFetch } from "../test/fakes";
import { renderApp } from "../test/renderApp";
import { setupPending } from "./steps";

const INBOX = { items: [], total: 0, limit: 20, offset: 0, unread: 0 };
const health = (mode: string) => ({
  status: "degraded",
  version: "1.0.0",
  time: "2026-12-04T10:00:00Z",
  mode,
  checks: {
    database: { status: "ok", detail: "sqlite, schema 0007" },
    worker: { status: "warn", detail: "no worker is running" },
    keys: { status: "ok", detail: "none configured (all optional)" },
  },
});
const settings = (mode: string, setup = { finished_at: null as string | null, skipped_at: null as string | null }) => ({
  retention: {},
  keep_awake: true,
  robots_txt: true,
  ai: {},
  setup,
  data_dir: "/data",
  database: "sqlite:///data/app.sqlite3",
  mode,
});

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("fieldbook.welcomed", "yes");
  FakeEventSource.instances = [];
  vi.stubGlobal("EventSource", FakeEventSource);
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => vi.unstubAllGlobals());

describe("first-run setup", () => {
  it("is pending until finished or skipped", () => {
    expect(setupPending(undefined)).toBe(false);
    expect(setupPending({ finished_at: null, skipped_at: null })).toBe(true);
    expect(setupPending({ finished_at: "2026-12-04T10:00:00Z", skipped_at: null })).toBe(false);
    expect(setupPending({ finished_at: null, skipped_at: "2026-12-04T10:00:00Z" })).toBe(false);
  });

  it("checks the system in plain words, says what to do, and passes axe", async () => {
    stubFetch({ "GET /api/v1/health": health("local"), "GET /api/v1/inbox": INBOX, "GET /api/v1/settings": settings("local") });
    const { container } = await renderApp("/setup");
    expect(await screen.findByText("1 thing needs a look. The rest can wait: searches still start.")).toBeTruthy();
    const worker = container.querySelector('[data-check="worker"]') as HTMLElement;
    expect(within(worker).getByText("needs a look")).toBeTruthy();
    expect(within(worker).getByText(/python -m leadscraper worker/)).toBeTruthy();
    // Keys are a step of their own, not a check here.
    expect(container.querySelector('[data-check="keys"]')).toBeNull();
    const steps = screen.getByRole("navigation", { name: "Setup steps" });
    expect(within(steps).getAllByRole("link").map((l) => l.textContent?.replace(/^\d/, ""))).toEqual(["System check", "Keys", "Try a search", "Notifications"]);
    expect(await axeViolations(container)).toEqual([]);
  });

  it("has no keys step in server mode, and Finish records it once for the installation", async () => {
    const patches: unknown[] = [];
    stubFetch({
      "GET /api/v1/health": health("server"),
      "GET /api/v1/inbox": INBOX,
      "GET /api/v1/settings": settings("server"),
      "GET /api/v1/notifications": { items: [], total: 0, limit: 200, offset: 0 },
      "PATCH /api/v1/settings": async (_url: URL, request: Request) => {
        const body = await request.json();
        patches.push(body);
        return settings("server", { finished_at: body.setup.finished_at, skipped_at: null });
      },
    });
    await renderApp("/setup?step=notify");
    const steps = await screen.findByRole("navigation", { name: "Setup steps" });
    await vi.waitFor(() => expect(within(steps).queryByText("Keys")).toBeNull());
    expect(screen.getByRole("heading", { name: "Step 3 of 3: Notifications" })).toBeTruthy();
    // No desktop notifications on a server.
    expect(await screen.findByRole("button", { name: "Add a webhook or email" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Tell me on this computer" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Finish setup" }));
    expect(await screen.findByRole("heading", { name: "All set" })).toBeTruthy();
    expect(patches).toHaveLength(1);
    expect((patches[0] as { setup: { finished_at: string } }).setup.finished_at).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(screen.getByRole("link", { name: "Start your first search" })).toBeTruthy();
  });

  it("is offered on Home until skipped", async () => {
    const patches: unknown[] = [];
    let current = settings("local");
    stubFetch({
      "GET /api/v1/health": health("local"),
      "GET /api/v1/inbox": INBOX,
      "GET /api/v1/settings": () => current,
      "GET /api/v1/runs": { items: [], total: 0, limit: 6, offset: 0 },
      "GET /api/v1/queue": { active: [], queued: [] },
      "GET /api/v1/schedules": { items: [], total: 0, limit: 500, offset: 0 },
      "PATCH /api/v1/settings": async (_url: URL, request: Request) => {
        const body = await request.json();
        patches.push(body);
        current = settings("local", { finished_at: null, skipped_at: body.setup.skipped_at });
        return current;
      },
    });
    await renderApp("/");
    const invite = await screen.findByTestId("setup-invite");
    expect(within(invite).getByRole("link", { name: "Start setup" }).getAttribute("href")).toBe("/setup");
    await userEvent.click(within(invite).getByRole("button", { name: "Not now" }));
    await vi.waitFor(() => expect(screen.queryByTestId("setup-invite")).toBeNull());
    expect(patches).toEqual([{ setup: { skipped_at: expect.stringMatching(/^\d{4}-/) } }]);
  });
});
