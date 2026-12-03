// Every find, the comparison and the organisation drawer (UI-4) against the real API and
// worker. Two searches of the demo lead type (tests/e2e_plugin.py: fictional, offline) in one
// project: the second finds two new businesses, re-finds three, gives one a new signal, and
// misses two the first one found.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { expectAxeClean, expectNoHorizontalScroll, setTheme } from "./helpers";

const PYTHON = existsSync(resolve("../.venv/bin/python")) ? resolve("../.venv/bin/python") : "python3";

function unit(source: string, area: string, category: string, found: number, extra: object = {}) {
  return { source, area, category, new: found, seconds: 20, ...extra };
}

const FIRST = [unit("maps_demo", "North", "Bakers", 2), unit("maps_demo", "North", "Florists", 1), unit("maps_demo", "South", "Bakers", 2), unit("web_demo", "South", "Florists", 1)];
const SECOND = [
  unit("maps_demo", "North", "Bakers", 3),
  unit("maps_demo", "North", "Florists", 1),
  unit("web_demo", "South", "Florists", 1, { fresh_call: true }),
  unit("web_demo", "North", "Bakers", 1),
];

function config(project: string, list: string, units: object[]) {
  return {
    schema_version: 1,
    name: project,
    project,
    geography: { country: "IN", places: ["Testville"], center: [19.0, 72.8], admin_area: "Testshire" },
    filters: { suppression_lists: [list] },
    lead_types: { demo_finds: { real_seconds: 0.2, units } },
  };
}

async function finished(request: APIRequestContext, config: object): Promise<number> {
  const queued = await request.post("/api/v1/runs", { data: { config } });
  expect(queued.status(), await queued.text()).toBe(201);
  const id = (await queued.json()).id as number;
  await expect
    .poll(async () => (await (await request.get(`/api/v1/runs/${id}`)).json()).status, { timeout: 60_000, intervals: [300] })
    .toBe("completed");
  return id;
}

/** Two searches in a fresh project whose searches use a fresh suppression list. */
async function twoSearches(request: APIRequestContext, label: string) {
  const stamp = `${label} ${Date.now()}`;
  const list = `Keep out ${stamp}`;
  const created = await request.post("/api/v1/suppression-lists", { data: { name: list, mode: "exclude", entries: [] } });
  expect(created.status(), await created.text()).toBe(201);
  const project = `Testville bakers ${stamp}`;
  const first = await finished(request, config(project, list, FIRST));
  const second = await finished(request, config(project, list, SECOND));
  return { list, project, first, second };
}

/** The table's rows as [name, score text], in order. */
async function tableRows(page: Page): Promise<[string, string][]> {
  const table = page.getByTestId("records-table");
  await expect(table.getByRole("rowheader").first()).toBeVisible();
  return table.locator("tbody tr").evaluateAll((rows) =>
    rows.map((row) => {
      const cells = row.querySelectorAll("td, th");
      return [cells[1]?.querySelector("span")?.textContent?.trim() ?? "", cells[0]?.textContent?.trim() ?? ""] as [string, string];
    }),
  );
}

test.describe("every find", () => {
  test("compare two searches, filter new, step through the drawer, leave one out: the export skips it", async ({ page, request }) => {
    test.setTimeout(120_000);
    const { list, first, second } = await twoSearches(request, "acceptance");
    await page.goto(`/runs/${second}/records`);

    // The counts compare with the search before, and act as filters.
    const compare = page.getByTestId("compare");
    await expect(compare.getByRole("heading", { name: "What changed" })).toBeVisible();
    await expect(page.getByTestId("against-picker")).toContainText(`Search ${first}`);
    const show = compare.getByRole("group", { name: "Show" });
    await expect(show.getByRole("button", { name: "Everything 6" })).toHaveAttribute("aria-pressed", "true");
    await expect(show.getByRole("button", { name: "New 2" })).toBeVisible();
    await expect(show.getByRole("button", { name: "Updated 1" })).toBeVisible();
    await expect(show.getByRole("button", { name: "Found again 3" })).toBeVisible();
    await expect(show.getByRole("button", { name: "Gone 2" })).toBeVisible();
    // A new signal counts as updated, and says so.
    await expect(page.getByTestId("records-table")).toContainText("New signal: New call for suppliers");

    await show.getByRole("button", { name: "New 2" }).click();
    await expect(page).toHaveURL(/change=new/);
    await expect(page.getByTestId("records-count")).toContainText("2 finds");
    const names = (await tableRows(page)).map(([name]) => name);
    expect(names).toHaveLength(2);

    // Open the first; ↓ and ↑ step through the filtered finds, and the URL follows.
    await page.getByTestId("records-table").getByRole("rowheader").first().click();
    const drawer = page.getByTestId("org-drawer");
    await expect(drawer.getByRole("heading", { level: 2, name: names[0] })).toBeVisible();
    await expect(page.getByTestId("drawer-position")).toHaveText("1 of 2");
    const firstUrl = page.url();
    expect(firstUrl).toMatch(/org=\d+/);
    await page.keyboard.press("ArrowDown");
    await expect(page.getByTestId("drawer-position")).toHaveText("2 of 2");
    await expect(drawer.getByRole("heading", { level: 2, name: names[1] })).toBeVisible();
    expect(page.url()).not.toBe(firstUrl);
    await page.keyboard.press("ArrowUp");
    await expect(page.getByTestId("drawer-position")).toHaveText("1 of 2");
    await expect(page).toHaveURL(firstUrl);

    // The URL is linkable: a fresh load opens the same find.
    await page.reload();
    await expect(page.getByTestId("org-drawer").getByRole("heading", { level: 2, name: names[0] })).toBeVisible();
    await expect(page.getByTestId("drawer-position")).toHaveText("1 of 2");

    // Leave it out, on the list this search uses.
    await page.getByTestId("org-drawer").getByRole("button", { name: "Leave out of exports" }).click();
    const dialog = page.getByTestId("leave-out-dialog");
    await expect(dialog.getByRole("heading", { name: `Leave ${names[0]} out of exports` })).toBeVisible();
    await dialog.getByRole("radio", { name: new RegExp(list) }).check();
    await expect(dialog).toContainText("used by this search");
    await dialog.getByRole("button", { name: "Leave it out" }).click();
    await expect(page.getByTestId("toast").filter({ hasText: "Left out of exports" })).toBeVisible();

    // The search's own export leaves it out at once; so does the table.
    const csv = await (await request.get(`/api/v1/runs/${second}/export.csv`)).text();
    expect(csv).not.toContain(names[0]);
    expect(csv).toContain(names[1]);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("records-count")).toContainText("1 find");
    await expect(page.getByTestId("records-count")).toContainText("1 left out by suppression lists");
  });

  test("the scores on screen are the workbook's, row for row", async ({ page, request }) => {
    test.setTimeout(120_000);
    const { second } = await twoSearches(request, "scores");
    await page.goto(`/runs/${second}/records`);
    const rows = await tableRows(page);
    expect(rows.length).toBe(6);
    expect(new Set(rows.map(([, score]) => score)).size).toBeGreaterThan(2); // the demo spreads scores

    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("records-workbook").click()]);
    const file = test.info().outputPath("records.xlsx");
    await download.saveAs(file);
    const script = `
import json, sys
from openpyxl import load_workbook
sheet = load_workbook(sys.argv[1], read_only=True)["Records"]
rows = list(sheet.iter_rows(values_only=True))
head = next(i for i, row in enumerate(rows) if "Score" in row and "Name" in row)
score, name = rows[head].index("Score"), rows[head].index("Name")
print(json.dumps([[row[name], f"{row[score]:.1f}"] for row in rows[head + 1:] if row[name]]))
`;
    const workbook = JSON.parse(execFileSync(PYTHON, ["-I", "-c", script, file], { encoding: "utf8" })) as [string, string][];
    expect(rows).toEqual(workbook);
  });

  test("projects, a project's page and the drawer pass axe in both themes", async ({ page, request }) => {
    test.setTimeout(150_000);
    const { project, second } = await twoSearches(request, "axe");
    for (const theme of ["light", "dark"] as const) {
      await page.goto("/projects");
      await setTheme(page, theme);
      const card = page.getByTestId("projects").getByRole("link", { name: project });
      await expect(card).toBeVisible();
      // The cards stagger in (Motion, not Web Animations): measure contrast once they've landed.
      await expect(page.locator("li[data-project]").last()).toHaveCSS("opacity", "1");
      await expectAxeClean(page);
      await card.click();
      await expect(page.getByRole("heading", { level: 1, name: project })).toBeVisible();
      await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
      await expect(page.getByTestId("project-export")).toBeVisible();
      await expectAxeClean(page);
      await page.getByRole("tab", { name: "Search history" }).click();
      await expect(page.getByTestId("project-history").getByRole("listitem")).toHaveCount(2);
      await expectAxeClean(page);

      await page.goto(`/runs/${second}/records`);
      await expect(page.getByTestId("records-table").getByRole("rowheader").first()).toBeVisible();
      await expectNoHorizontalScroll(page);
      await expectAxeClean(page);
      await page.getByTestId("records-table").getByRole("rowheader").first().click();
      await expect(page.getByTestId("drawer-position")).toHaveText("1 of 6");
      await expect(page.getByTestId("org-drawer").getByTestId("drawer-score-value")).toBeVisible();
      await expectAxeClean(page);
    }
  });
});
