// The run page (UI-3) against the real API and worker. Every run is the demo lead type
// (tests/e2e_plugin.py: fictional units that sleep a little, offline), queued through the API.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { expectAxeClean, expectNoHorizontalScroll, setTheme } from "./helpers";

interface DemoUnit {
  source: string;
  area: string;
  category: string;
  new: number;
  seconds: number;
}

function units(sources: string[], areas: string[], categories: string[]): DemoUnit[] {
  return sources.flatMap((source) => areas.flatMap((area) => categories.map((category) => ({ source, area, category, new: 1, seconds: 20 }))));
}

function demoConfig(name: string, demoUnits: DemoUnit[], realSeconds: number) {
  return {
    schema_version: 1,
    name,
    project: name,
    geography: { country: "IN", places: ["Testville"], center: [19.0, 72.8], admin_area: "Testshire" },
    lead_types: { demo_finds: { real_seconds: realSeconds, units: demoUnits } },
  };
}

async function queueRun(request: APIRequestContext, config: object): Promise<number> {
  const response = await request.post("/api/v1/runs", { data: { config } });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).id as number;
}

async function runStatus(request: APIRequestContext, id: number): Promise<string> {
  return (await (await request.get(`/api/v1/runs/${id}`)).json()).status as string;
}

async function cancelIfActive(request: APIRequestContext, id: number) {
  const status = await runStatus(request, id);
  if (!["completed", "failed", "cancelled"].includes(status)) await request.post(`/api/v1/runs/${id}/cancel`);
}

/** Every grid cell's screen-reader summary, in order: the map as text. */
async function mapText(page: Page) {
  const map = page.getByRole("region", { name: "This search’s map" });
  await expect(map.getByRole("gridcell").first()).toBeVisible();
  return map.getByRole("gridcell").evaluateAll((cells) => cells.map((cell) => cell.getAttribute("aria-label") ?? cell.textContent ?? ""));
}

test.describe("the run page", () => {
  test("run → pause → undo → cancel inside the window aborts nothing → completes → workbook downloads", async ({ page, request }) => {
    test.setTimeout(150_000);
    const id = await queueRun(request, demoConfig("Run page steering", units(["maps_demo"], ["North", "South"], ["Bakers", "Florists", "Grocers", "Tailors", "Cobblers", "Potters", "Dyers", "Barbers"]), 1.2));
    const cancels: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith(`/runs/${id}/cancel`)) cancels.push(r.url());
    });
    await page.goto(`/runs/${id}`);
    await expect(page.getByTestId("run-facts")).toContainText("out exploring", { timeout: 30_000 });
    await expect(page.getByTestId("run-new")).toBeVisible();

    // Pause, then Undo from the toast: it pauses (in-flight parts finish), then carries on.
    await page.getByRole("button", { name: "Pause" }).click();
    const toast = page.getByTestId("toast").filter({ hasText: "Pausing your search" });
    await expect(toast).toBeVisible();
    await toast.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByTestId("toast").filter({ hasText: "Carrying on" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("run-facts")).toContainText("out exploring", { timeout: 30_000 });

    // Cancel, then Undo inside the 5-second window (from the keyboard): no cancel request is sent.
    await page.getByRole("button", { name: "Cancel search" }).click();
    const undo = page.getByRole("button", { name: "Undo cancel" });
    await expect(undo).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Cancel search" })).toBeVisible();
    await page.waitForTimeout(5_500);
    expect(cancels).toEqual([]);
    expect(["running", "queued", "completed"]).toContain(await runStatus(request, id)); // never stopping or cancelled

    // It completes and becomes its report; the workbook downloads.
    const workbook = page.getByTestId("run-workbook");
    await expect(workbook).toBeVisible({ timeout: 90_000 });
    expect(await runStatus(request, id)).toBe("completed");
    await expect(page.getByTestId("overview-totals")).toContainText("16");
    await expect(page.getByTestId("overview-top").getByRole("listitem").first()).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent("download"), workbook.click()]);
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    const bytes = await readFile((await download.path())!);
    expect(bytes.subarray(0, 2).toString()).toBe("PK"); // a real .xlsx (a zip)
    expect(cancels).toEqual([]);
  });

  test("reopening a finished run replays it as it ended", async ({ page, request }) => {
    test.setTimeout(90_000);
    const id = await queueRun(request, demoConfig("Run page replay", units(["maps_demo", "web_demo"], ["North", "South"], ["Bakers", "Florists"]), 0.2));
    await page.goto(`/runs/${id}`);
    await expect(page.getByTestId("run-workbook")).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(500);
    const watched = await mapText(page);
    const totals = await page.getByTestId("overview-totals").textContent();

    await page.reload();
    await expect(page.getByTestId("run-workbook")).toBeVisible();
    expect(await mapText(page)).toEqual(watched);
    await expect(page.getByTestId("overview-totals")).toHaveText(totals!);
    // The tabs read the same run: parts and estimate vs actual, linkable.
    await page.getByRole("tab", { name: /Parts/ }).click();
    await expect(page).toHaveURL(/tab=units/);
    await expect(page.getByTestId("units-table").getByRole("row")).toHaveCount(9);
    await page.goto(`/runs/${id}?tab=estimate`);
    await expect(page.getByTestId("estimate-table")).toContainText(/maps/i);
  });

  test("the line: a preview cuts in ahead of a long run", async ({ page, request }) => {
    test.setTimeout(120_000);
    const long = await queueRun(request, demoConfig("Run page long", units(["maps_demo"], ["North", "South", "East"], ["Bakers", "Florists", "Grocers", "Tailors"]), 1.5));
    try {
      await page.goto(`/runs/${long}`);
      await expect(page.getByTestId("run-facts")).toContainText("out exploring", { timeout: 30_000 });
      const preview = await request.post("/api/v1/preview", {
        data: { config: demoConfig("Run page preview", units(["web_demo"], ["North"], ["Bakers"]), 0.2), seconds: 120 },
      });
      expect(preview.status(), await preview.text()).toBe(202);
      const lane = page.getByTestId("queue");
      await expect(lane).toContainText("preview, cuts in", { timeout: 10_000 });
      await expect(lane).toContainText("A preview is cutting in");
      await expect(lane.getByRole("link", { name: /this search/ })).toHaveAttribute("aria-current", "page");
      // The run makes way, then carries on by itself.
      await expect(lane).toBeHidden({ timeout: 60_000 });
      await expect(page.getByTestId("run-facts")).toContainText("out exploring", { timeout: 30_000 });
    } finally {
      await cancelIfActive(request, long);
    }
  });

  test("accessible live and finished, day and night, keyboard through the tabs", async ({ page, request }) => {
    test.setTimeout(120_000);
    const id = await queueRun(request, demoConfig("Run page a11y", units(["maps_demo", "web_demo"], ["North", "South"], ["Bakers", "Florists"]), 1.0));
    try {
      await page.goto(`/runs/${id}`);
      await expect(page.getByTestId("run-facts")).toContainText("out exploring", { timeout: 30_000 });
      await expect(page.getByRole("region", { name: "This search’s map" }).getByRole("gridcell").first()).toBeVisible();
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await expectAxeClean(page);
        await expectNoHorizontalScroll(page);
      }
      // Tabs: arrow keys move between them; the URL follows.
      await page.getByRole("tab", { name: /Failures/ }).focus();
      await page.keyboard.press("ArrowRight");
      await expect(page.getByRole("tab", { name: /Parts/ })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/tab=units/);

      await expect(page.getByTestId("run-workbook")).toBeVisible({ timeout: 90_000 });
      await expect(page.getByTestId("overview-totals")).toBeVisible();
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await expectAxeClean(page);
        await expectNoHorizontalScroll(page);
      }
    } finally {
      await cancelIfActive(request, id);
    }
  });

  test("an unknown run says so, with the way home", async ({ page }) => {
    await page.goto("/runs/999999");
    await expect(page.getByRole("heading", { name: "Couldn’t open this search" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to Home" })).toBeVisible();
  });
});
