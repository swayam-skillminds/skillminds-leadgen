import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRODUCT_NAME } from "../brand/name";
import { axeViolations } from "../test/axe";
import { stubFetch } from "../test/fakes";
import { renderApp } from "../test/renderApp";

const HEALTH = {
  status: "degraded",
  version: "1.0.0",
  time: "2026-10-17T10:00:00Z",
  mode: "local",
  checks: {
    database: { status: "ok", detail: "sqlite, schema 0007" },
    browser: { status: "ok", detail: "Playwright 1.63.0" },
    worker: { status: "warn", detail: "no worker is running" },
  },
};

function inbox(unread: number) {
  return {
    items: [
      { id: 1, kind: "run_completed", title: "Run 42 (Pune dentists) finished: 37 new, 12 updated", body: "", run_id: 42, project_id: 3, link: { run_id: 42 }, created_at: "2026-10-17T09:00:00Z", read_at: null, read: unread === 0 },
    ],
    total: 1,
    limit: 5,
    offset: 0,
    unread,
  };
}

beforeEach(() => {
  document.documentElement.removeAttribute("data-theme");
  localStorage.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => vi.unstubAllGlobals());

describe("the app shell", () => {
  it("has the navigation, the real inbox count and the real system status", async () => {
    stubFetch({ "GET /api/v1/health": HEALTH, "GET /api/v1/inbox": inbox(3) });
    await renderApp("/");
    const nav = screen.getAllByRole("navigation", { name: "Main" })[0];
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Home", "Projects", "New search", "Lists", "Sources", "Settings",
    ]);
    expect(screen.getByRole("link", { name: `${PRODUCT_NAME} home` })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Inbox, 3 unread" })).toBeInTheDocument();
    const status = await screen.findByRole("link", { name: /System status: Worker is off\. Running on this computer\. worker: no worker is running/ });
    expect(status).toHaveAttribute("href", "/settings/system");
    expect(status).toHaveAttribute("data-status", "attention");
    expect(await axeViolations()).toEqual([]);
  });

  it("lists the newest inbox items and marks them read for the workspace", async () => {
    let unread = 2;
    const { fetch } = stubFetch({
      "GET /api/v1/health": HEALTH,
      "GET /api/v1/inbox": () => inbox(unread),
      "POST /api/v1/inbox/read-all": () => {
        unread = 0;
        return { marked: 2, unread: 0 };
      },
    });
    await renderApp("/");
    await userEvent.click(await screen.findByRole("button", { name: "Inbox, 2 unread" }));
    const dialog = await screen.findByRole("dialog", { name: "Inbox" });
    expect(within(dialog).getByText(/Run 42 \(Pune dentists\) finished/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Mark all read" }));
    await waitFor(() => expect(within(dialog).queryByRole("button", { name: "Mark all read" })).toBeNull());
    // The button it pressed is gone; focus stays in the dialog, so Escape still closes it.
    expect(dialog).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(await screen.findByRole("button", { name: "Inbox, 0 unread" })).toBeInTheDocument();
    expect(fetch.mock.calls.some(([request]) => (request as Request).method === "POST")).toBe(true);
  });

  it("says plainly when the API can’t be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }));
    await renderApp("/");
    expect(await screen.findByRole("link", { name: /System status: API unreachable/ })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Inbox: couldn’t load" })).toBeInTheDocument();
  });

  it("follows the system theme and switches by hand", async () => {
    stubFetch({ "GET /api/v1/health": HEALTH, "GET /api/v1/inbox": inbox(0) });
    await renderApp("/");
    expect(document.documentElement.dataset.theme).toBe("light");
    const group = screen.getAllByRole("radiogroup", { name: "Theme" })[0];
    await userEvent.click(within(group).getByRole("radio", { name: "Night" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("fieldbook.theme")).toBe("dark");
    await userEvent.click(within(group).getByRole("radio", { name: "Auto" }));
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("shows the system page from /health and a real not-found page", async () => {
    stubFetch({ "GET /api/v1/health": HEALTH, "GET /api/v1/inbox": inbox(0) });
    const { router } = await renderApp("/settings/system");
    expect(await screen.findByRole("heading", { name: "System" })).toBeInTheDocument();
    expect(await screen.findByRole("rowheader", { name: "worker" })).toBeInTheDocument();
    expect(screen.getByText("no worker is running")).toBeInTheDocument();
    await router.navigate({ to: "/no/such/page" as "/" });
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  });
});
