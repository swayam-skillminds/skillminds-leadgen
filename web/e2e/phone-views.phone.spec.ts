// UI-6 §1 / A.10: the phone's must-work views, on a Pixel 7 against the real API and worker
// (the demo lead type, offline): run status with pause, resume and cancel; downloading the
// workbook; the inbox; running a schedule now; rerunning a search. Each is axe-checked and
// never scrolls sideways.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { expectAxeClean, expectNoHorizontalScroll, setTheme } from "./helpers";

function demoConfig(name: string, categories: string[], realSeconds: number) {
  return {
    schema_version: 1,
    name,
    project: name,
    geography: { country: "IN", places: ["Testville"], center: [19.0, 72.8], admin_area: "Testshire" },
    lead_types: {
      demo_finds: {
        real_seconds: realSeconds,
        units: ["North", "South"].flatMap((area) => categories.map((category) => ({ source: "maps_demo", area, category, new: 1, seconds: 20 }))),
      },
    },
  };
}

async function queueRun(request: APIRequestContext, config: object): Promise<number> {
  const response = await request.post("/api/v1/runs", { data: { config } });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).id as number;
}

async function status(request: APIRequestContext, id: number): Promise<string> {
  return (await (await request.get(`/api/v1/runs/${id}`)).json()).status as string;
}

async function finished(request: APIRequestContext, id: number) {
  await expect.poll(() => status(request, id), { timeout: 60_000, intervals: [300] }).toBe("completed");
}

/** The element ends inside the first screenful: no scrolling to reach it. */
async function expectAboveTheFold(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
}

test.describe("on a phone", () => {
  test("a running search: pause, resume, then cancel once the 5-second window ends", async ({ page, request }) => {
    test.setTimeout(150_000);
    const id = await queueRun(request, demoConfig(`Phone steering ${Date.now()}`, ["Bakers", "Florists", "Grocers", "Tailors", "Cobblers", "Potters"], 1.5));
    try {
      await page.goto(`/runs/${id}`);
      await expect(page.getByTestId("run-facts")).toContainText("out exploring", { timeout: 30_000 });
      // The controls sit in the first screenful; the map scrolls inside its own box.
      await expect(page.getByRole("button", { name: "Pause" })).toBeInViewport();
      await expectNoHorizontalScroll(page);
      await expectAxeClean(page);

      await page.getByRole("button", { name: "Pause" }).click();
      await expect(page.getByTestId("toast").filter({ hasText: "Pausing your search" })).toBeVisible();
      const resume = page.getByRole("button", { name: "Resume" });
      await expect(resume).toBeVisible({ timeout: 60_000 });
      expect(await status(request, id)).toBe("paused");
      await expectNoHorizontalScroll(page);
      await resume.click();
      await expect(page.getByTestId("run-facts")).toContainText("out exploring", { timeout: 30_000 });

      // Cancel waits 5 seconds (Undo is offered), then the request goes and the search stops.
      await page.getByRole("button", { name: "Cancel search" }).click();
      await expect(page.getByRole("button", { name: "Undo cancel" })).toBeInViewport();
      await expect.poll(() => status(request, id), { timeout: 60_000, intervals: [500] }).toBe("cancelled");
      await expect(page.getByRole("button", { name: "Run it again" })).toBeVisible({ timeout: 30_000 });
    } finally {
      if (!["completed", "failed", "cancelled"].includes(await status(request, id))) await request.post(`/api/v1/runs/${id}/cancel`);
    }
  });

  test("a finished search: the workbook downloads, and Run it again starts the same search", async ({ page, request }) => {
    test.setTimeout(120_000);
    const id = await queueRun(request, demoConfig(`Phone report ${Date.now()}`, ["Bakers"], 0.2));
    await finished(request, id);
    await page.goto(`/runs/${id}`);
    const workbook = page.getByTestId("run-workbook");
    await expect(workbook).toBeVisible({ timeout: 30_000 });
    await expectAboveTheFold(page, "run-workbook");
    await expectNoHorizontalScroll(page);
    await expectAxeClean(page);
    const [download] = await Promise.all([page.waitForEvent("download"), workbook.click()]);
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    expect((await readFile((await download.path())!)).subarray(0, 2).toString()).toBe("PK");

    await page.getByRole("button", { name: "Run it again" }).click();
    await expect(page).not.toHaveURL(new RegExp(`/runs/${id}$`), { timeout: 15_000 });
    const rerun = Number(new URL(page.url()).pathname.split("/").pop());
    expect(rerun).toBeGreaterThan(id);
    const first = await (await request.get(`/api/v1/runs/${id}`)).json();
    const second = await (await request.get(`/api/v1/runs/${rerun}`)).json();
    expect(second.project_id).toBe(first.project_id);
    await finished(request, rerun);
  });

  test("the inbox: the bell's panel and the inbox page, opening an item and marking all read", async ({ page, request }) => {
    test.setTimeout(90_000);
    const id = await queueRun(request, demoConfig(`Phone inbox ${Date.now()}`, ["Bakers"], 0.2));
    await finished(request, id);
    await expect.poll(async () => (await (await request.get("/api/v1/inbox?unread=true")).json()).unread as number, { timeout: 15_000 }).toBeGreaterThan(0);
    await page.goto("/");
    await page.getByRole("button", { name: /^Inbox, \d+ unread$/ }).click();
    const panel = page.getByRole("dialog", { name: "Inbox" });
    await expect(panel).toBeVisible();
    await expectNoHorizontalScroll(page);
    const box = await panel.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await expectAxeClean(page);
    // An item opens its search.
    await panel.locator(`a[href="/runs/${id}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`/runs/${id}$`));

    await page.goto("/inbox");
    await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectAxeClean(page);
    const readAll = page.getByRole("button", { name: "Mark all read" });
    if (await readAll.isVisible()) {
      await readAll.click();
      await expect(readAll).toBeHidden();
    }
    await expect.poll(async () => (await (await request.get("/api/v1/inbox?unread=true")).json()).unread as number).toBe(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Inbox, 0 unread" })).toBeVisible();
  });

  test("a schedule runs now from the project's Schedules tab", async ({ page, request }) => {
    test.setTimeout(120_000);
    const name = `Phone schedule ${Date.now()}`;
    const document = demoConfig(name, ["Bakers"], 0.2);
    const id = await queueRun(request, document);
    await finished(request, id);
    const project_id = (await (await request.get(`/api/v1/runs/${id}`)).json()).project_id as number;
    const saved = await request.post("/api/v1/configs", { data: { name, document } });
    expect(saved.status(), await saved.text()).toBe(201);
    const schedule = await request.post("/api/v1/schedules", {
      data: { name, saved_config_id: (await saved.json()).id, cron: "30 6 * * 1", timezone: "Asia/Kolkata", enabled: true },
    });
    expect(schedule.status(), await schedule.text()).toBe(201);

    await page.goto(`/projects/${project_id}?tab=schedules`);
    const card = page.getByTestId("schedule").first();
    await expect(card).toContainText("Monday");
    await expectNoHorizontalScroll(page);
    await expectAxeClean(page);
    await card.getByRole("button", { name: "Run now" }).click();
    await expect(page).toHaveURL(/\/runs\/\d+/);
    const runId = Number(new URL(page.url()).pathname.split("/").pop());
    expect(runId).toBeGreaterThan(id);
    await finished(request, runId);
    await expect(page.getByTestId("run-workbook")).toBeVisible({ timeout: 30_000 });
  });

  test("desktop-first screens say they are best on a larger screen, and still don't scroll sideways", async ({ page, request }) => {
    const id = await queueRun(request, demoConfig(`Phone finds note ${Date.now()}`, ["Bakers"], 0.2));
    await finished(request, id);
    // New search's builder (a blank search), the table of finds, Sources and the AI order.
    await page.goto("/new");
    await page.getByRole("button", { name: /blank/i }).first().click();
    await expect(page).toHaveURL(/\/new\/build/);
    await expect(page.getByTestId("large-screen-note")).toBeVisible();
    await expectNoHorizontalScroll(page);
    for (const route of [`/runs/${id}/records`, "/sources", "/settings/ai"]) {
      await page.goto(route);
      await expect(page.getByTestId("large-screen-note")).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  });

  test("every route on a phone: axe clean in day and night, no sideways scroll", async ({ page, request }) => {
    test.setTimeout(300_000);
    const id = await queueRun(request, demoConfig(`Phone sweep ${Date.now()}`, ["Bakers"], 0.2));
    await finished(request, id);
    const project = (await (await request.get(`/api/v1/runs/${id}`)).json()).project_id as number;
    await page.addInitScript(() => localStorage.setItem("fieldbook.welcomed", "yes"));
    const routes = [
      "/", "/welcome", "/new", `/runs/${id}`, `/runs/${id}?tab=units`, `/runs/${id}/records`, "/projects", `/projects/${project}`,
      `/projects/${project}?tab=history`, "/lists", "/sources", "/sources?tab=candidates", "/inbox", "/setup", "/settings", "/settings/keys",
      "/settings/ai", "/settings/notifications", "/settings/data", "/settings/bundles", "/settings/system", "/a-place-not-on-the-map",
    ];
    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      for (const route of routes) {
        await page.goto(route);
        await setTheme(page, theme);
        await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15_000 });
        await expectNoHorizontalScroll(page);
        await test.step(`${theme} ${route}`, () => expectAxeClean(page));
      }
    }
  });
});
