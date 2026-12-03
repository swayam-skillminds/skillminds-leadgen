import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeViolations } from "../test/axe";
import { stubFetch } from "../test/fakes";
import { LEAD_TYPES } from "../test/fixtures";
import { renderApp } from "../test/renderApp";
import { toasts } from "../ui/toast";

// Fictional data only, shaped as the API returns it: search 42 compared with search 41.
const HEALTH = { status: "ok", version: "1.0.0", time: "2026-12-03T10:00:00Z", mode: "local", checks: {} };
const INBOX = { items: [], total: 0, limit: 5, offset: 0, unread: 0 };
const CATALOG = Object.entries(LEAD_TYPES).map(([key, value]) => ({ key, signals: [], ...value }));
const NOW = "2026-12-03T10:00:00Z";

const RUN = {
  id: 42, project_id: 3, project: "Testville bakers", saved_config_id: 5, config_name: "Testville bakers", kind: "run", status: "completed", error: "",
  created_at: "2026-12-03T09:00:00Z", started_at: "2026-12-03T09:01:00Z", finished_at: "2026-12-03T09:06:00Z", heartbeat_at: null, worker: null, attempts: 1,
  active_seconds: 300, new: 1, updated: 1, units_done: 4, units_total: 4, estimate_p50_seconds: 600, estimate_p90_seconds: 900,
  config: { schema_version: 1, name: "Testville bakers", geography: { country: "IN", places: ["Testville"] }, lead_types: { local_business: {} }, filters: { suppression_lists: ["Do not contact"] } },
};
const EARLIER = { ...RUN, id: 41, finished_at: "2026-12-02T09:06:00Z", created_at: "2026-12-02T09:00:00Z" };

function record(id: number, name: string, score: number, change: string, extra: Record<string, unknown> = {}) {
  return {
    id, position: id - 6, score, name, category: "Bakers", area: "North", place: "Testville", phone: `+91 98000 0000${id}`, email: null, website: `https://${name.toLowerCase().replace(/\W+/g, "-")}.example/`,
    fit: 60, intent: 0, reach: 45, top_signal: null, signals: 0, lead_types: ["local_business"], change, change_reason: null, suppressed: [],
    values: { score_reasons: "a bakery, as asked; reachable by phone, website" }, ...extra,
  };
}
const RECORDS = [
  record(7, "Crumb & Co", 71.5, "new"),
  record(8, "Rise Bakehouse", 55.2, "updated", {
    change_reason: "new signal: Open call for suppliers",
    top_signal: { type: "open_call", lead_type: "local_business", type_title: "Open call", title: "Open call for suppliers", expires_at: "2026-12-20T00:00:00Z" },
    signals: 1,
  }),
  record(9, "Loaf Lane", 31.0, "unchanged"),
];

function page(items: typeof RECORDS, extra: Record<string, unknown> = {}) {
  return {
    items, total: items.length, limit: 50, offset: 0, counts: { new: 1, updated: 1, unchanged: 1 }, columns: [], scope: "run", run_id: 42, project_id: 3,
    against: 41, sorted_by: "score (highest first)", generated_at: NOW, excluded: 0, ...extra,
  };
}

function organization(id: number, name: string, extra: Record<string, unknown> = {}) {
  return {
    id, project_id: 3, name, locality: "North", category: "Bakers", country: "IN", domain: null, lead_types: ["local_business"], score: 12, fit: 0.1, intent: null, reach: 0.4,
    score_reasons: [], phones: [], emails: [], website: null, gmaps_url: null, sources: ["google_maps"], latitude: null, longitude: null,
    created_at: "2026-12-02T09:02:00Z", updated_at: "2026-12-03T09:02:00Z", record: {}, contacts: [], people: [], signals: [], evidence: [], identity_keys: [], attributes: [], runs: [],
    ...extra,
  };
}

const CRUMB = organization(7, "Crumb & Co", {
  website: "https://crumb-co.example/",
  contacts: [
    { channel: "phone", value: "+919800000007", kind: "published", source: "google_maps", confidence: 1, person: null, first_seen: "2026-12-03T09:02:00Z" },
    { channel: "email", value: "hello@crumb-co.example", kind: "published", source: "website", confidence: 1, person: null, first_seen: "2026-12-03T09:03:00Z" },
    { channel: "email", value: "asha@crumb-co.example", kind: "inferred", source: "email_pattern", confidence: 0.6, person: "Asha Rao", first_seen: "2026-12-03T09:04:00Z" },
  ],
  people: [{ name: "Asha Rao", title: "Owner", lead_type: "decision_makers", source: "team_page", source_url: "https://crumb-co.example/team", profile_url: null, email: null }],
  signals: [
    { type: "open_call", lead_type: "local_business", title: "Call for festive suppliers", payload: {}, strength: 0.6, observed_at: "2026-11-01T00:00:00Z", published_at: null, expires_at: "2026-11-20T00:00:00Z", source_url: null },
  ],
  attributes: [
    { key: "industry", value: "Food and drink", origin: "ai", estimated: false, updated_at: NOW },
    { key: "size_estimate", value: "5 to 10 people", origin: "ai", estimated: true, updated_at: NOW },
  ],
  evidence: [{ source: "google_maps", url: "https://maps.example/crumb", fields: ["business_name", "phones"], lead_type: "local_business", run_id: 42, fetched_at: "2026-12-03T09:02:00Z" }],
});

function routes(overrides: Record<string, unknown> = {}) {
  return stubFetch({
    "GET /api/v1/health": HEALTH,
    "GET /api/v1/inbox": INBOX,
    "GET /api/v1/catalog/lead-types": CATALOG,
    "GET /api/v1/catalog/sources": [],
    "GET /api/v1/runs/42": RUN,
    "GET /api/v1/runs": { items: [RUN, EARLIER], total: 2, limit: 100, offset: 0 },
    "GET /api/v1/runs/42/diff": (url: URL) =>
      url.searchParams.get("change") === "only_in_against"
        ? { run_id: 42, against: 41, counts: { new: 1, updated: 1, unchanged: 1, only_in_against: 1 }, total: 1, limit: 50, offset: 0, items: [{ organization_id: 5, name: "Old Oven", locality: "South", category: "Bakers", score: 20, change: "only_in_against", reason: null }] }
        : { run_id: 42, against: 41, counts: { new: 1, updated: 1, unchanged: 1, only_in_against: 1 }, total: 4, limit: 1, offset: 0, items: [] },
    "GET /api/v1/runs/42/records": (url: URL) => {
      const change = url.searchParams.get("change");
      return page(change ? RECORDS.filter((r) => r.change === change) : RECORDS);
    },
    "GET /api/v1/organizations/7": CRUMB,
    "GET /api/v1/organizations/8": organization(8, "Rise Bakehouse"),
    "GET /api/v1/organizations/9": organization(9, "Loaf Lane"),
    "GET /api/v1/suppression-lists": { items: [{ id: 2, name: "Do not contact", mode: "exclude", entries: 4, created_at: NOW }], total: 1, limit: 500, offset: 0 },
    ...overrides,
  });
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("fieldbook.welcomed", "yes");
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  toasts.clear();
  vi.unstubAllGlobals();
});

describe("every find of a search", () => {
  it("compares with the search before, and the counts filter the table through the URL", async () => {
    const { calls } = routes();
    const { router } = await renderApp("/runs/42/records");
    const show = await screen.findByRole("group", { name: "Show" });
    await waitFor(() => expect(within(show).getByRole("button", { name: "New 1" })).toBeInTheDocument());
    expect(within(show).getByRole("button", { name: "Everything 3" })).toHaveAttribute("aria-pressed", "true");
    expect(within(show).getByRole("button", { name: "Gone 1" })).toBeInTheDocument();
    expect(await screen.findByText("Crumb & Co")).toBeInTheDocument();
    // A new signal counts as updated, and says why.
    expect(screen.getByText("New signal: Open call for suppliers")).toBeInTheDocument();

    fireEvent.click(within(show).getByRole("button", { name: "New 1" }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ change: "new" }));
    await waitFor(() => expect(screen.queryByText("Loaf Lane")).not.toBeInTheDocument());
    expect(calls.some((call) => call.startsWith("GET /api/v1/runs/42/records") && call.includes("change=new"))).toBe(true);

    fireEvent.click(within(show).getByRole("button", { name: "Gone 1" }));
    expect(await screen.findByTestId("gone-list")).toHaveTextContent("Old Oven");
    expect(await axeViolations()).toEqual([]);
  });

  it("opens a find in the drawer: reach first, inferred apart, expired signals and AI labelled; arrows step and the URL follows", async () => {
    routes();
    const { router } = await renderApp("/runs/42/records?org=7");
    const drawer = await screen.findByTestId("org-drawer");
    expect(await within(drawer).findByRole("heading", { name: "Crumb & Co" })).toBeInTheDocument();
    expect(await within(drawer).findByTestId("drawer-position")).toHaveTextContent("1 of 3");
    expect(await within(drawer).findByTestId("drawer-score-value")).toHaveTextContent("71.5");
    // Published and inferred addresses never mix.
    const inferred = within(drawer).getByTestId("drawer-inferred");
    expect(inferred).toHaveTextContent("Inferred, unverified");
    expect(inferred).toHaveTextContent("asha@crumb-co.example");
    expect(inferred).not.toHaveTextContent("hello@crumb-co.example");
    expect(within(drawer).getByText("hello@crumb-co.example")).toBeInTheDocument();
    expect(within(drawer).getByText(/Expired, closed/)).toBeInTheDocument();
    expect(within(drawer).getByText(/\(AI\)/)).toBeInTheDocument();
    expect(within(drawer).getByText(/\(AI estimate\)/)).toBeInTheDocument();
    // No outreach: no mail or phone links.
    expect(drawer.querySelector("a[href^='mailto:'], a[href^='tel:']")).toBeNull();

    fireEvent.keyDown(within(drawer).getByRole("heading", { name: "Crumb & Co" }), { key: "ArrowDown" });
    await waitFor(() => expect(router.state.location.search).toMatchObject({ org: 8 }));
    expect(await within(drawer).findByRole("heading", { name: "Rise Bakehouse" })).toBeInTheDocument();
    expect(within(drawer).getByTestId("drawer-position")).toHaveTextContent("2 of 3");
    fireEvent.keyDown(within(drawer).getByRole("heading", { name: "Rise Bakehouse" }), { key: "ArrowUp" });
    await waitFor(() => expect(router.state.location.search).toMatchObject({ org: 7 }));
    expect(await axeViolations()).toEqual([]);
  });

  it("leaves a find out on a list the search uses, with an Undo that takes it back", async () => {
    const deleted: string[] = [];
    const { calls } = routes({
      "POST /api/v1/suppression-lists/2/entries": { added: 1, skipped: 0, read: 1, entries: [{ id: 31, kind: "domain", value: "crumb-co.example", created_at: NOW }] },
      "DELETE /api/v1/suppression-lists/2/entries/31": (url: URL) => {
        deleted.push(url.pathname);
        return new Response(null, { status: 204 });
      },
    });
    await renderApp("/runs/42/records?org=7");
    const drawer = await screen.findByTestId("org-drawer");
    fireEvent.click(await within(drawer).findByRole("button", { name: "Leave out of exports" }));
    const dialog = await screen.findByTestId("leave-out-dialog");
    expect(await within(dialog).findByText(/used by this search/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Leave it out" }));
    await waitFor(() => expect(calls).toContain("POST /api/v1/suppression-lists/2/entries"));
    const toast = (await screen.findAllByTestId("toast")).find((t) => t.textContent?.includes("Left out of exports"));
    expect(toast).toBeDefined();
    await act(async () => fireEvent.click(within(toast as HTMLElement).getByRole("button", { name: "Undo" })));
    await waitFor(() => expect(deleted).toEqual(["/api/v1/suppression-lists/2/entries/31"]));
  });
});

describe("projects", () => {
  const PROJECT = { id: 3, name: "Testville bakers", slug: "testville-bakers", description: "", retention_days: null, organizations: 1234, runs: 2, last_run_at: "2026-12-03T09:06:00Z", created_at: NOW, updated_at: NOW };
  const OVERVIEW = {
    scope: "project", run_id: null, project_id: 3, project: "Testville bakers", against: null, generated_at: NOW, timezone: "Asia/Kolkata", currency: "INR", country: "IN",
    sorted_by: "score (highest first)", run_summary: [],
    totals: { records: 1234, new: 0, updated: 0, unchanged: 0, excluded_by_suppression: 0, left_out_by_filters: 0, avg_score: 41.5, with_phone: 8, with_email: 1, with_website: 4, with_signal: 0 },
    breakdowns: [], coverage: [], top: [], legend: [], empty_reasons: [],
  };

  it("lists projects with counts and the last search, and a project opens on its overview with tabs in the URL", async () => {
    routes({
      "GET /api/v1/projects": { items: [PROJECT], total: 1, limit: 200, offset: 0 },
      "GET /api/v1/projects/3": PROJECT,
      "GET /api/v1/projects/3/overview": OVERVIEW,
    });
    const { router } = await renderApp("/projects");
    const list = await screen.findByTestId("projects");
    expect(within(list).getByRole("link", { name: "Testville bakers" })).toBeInTheDocument();
    expect(list).toHaveTextContent("1234 finds");
    expect(list).toHaveTextContent("2 searches");
    expect(await axeViolations()).toEqual([]);

    fireEvent.click(within(list).getByRole("link", { name: "Testville bakers" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Testville bakers" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    expect(within(screen.getByTestId("project-export")).getByRole("link", { name: /workbook/i })).toHaveAttribute("href", "/api/v1/projects/3/export.xlsx");
    fireEvent.click(screen.getByRole("tab", { name: "Search history" }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: "history" }));
    expect(await screen.findByTestId("project-history")).toBeInTheDocument();
  });
});
