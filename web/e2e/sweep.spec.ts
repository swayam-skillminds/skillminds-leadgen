// UI-6 §3: the sweep over every route. axe (WCAG 2.2 AA) in day and night with no sideways
// scroll, and every data view's error state: when the API fails, each screen says what failed
// (a role="alert"), never a blank page or a skeleton that loads forever (A.2.5, A.9).
import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectAxeClean, expectNoHorizontalScroll, setTheme } from "./helpers";

interface Seed {
  run: number;
  project: number;
  list: number;
}

async function seed(request: APIRequestContext): Promise<Seed> {
  const name = `Sweep ${Date.now()}`;
  const config = {
    schema_version: 1,
    name,
    project: name,
    geography: { country: "IN", places: ["Testville"], center: [19.0, 72.8], admin_area: "Testshire" },
    lead_types: { demo_finds: { real_seconds: 0.2, units: [{ source: "maps_demo", area: "North", category: "Bakers", new: 3, seconds: 20 }] } },
  };
  const queued = await request.post("/api/v1/runs", { data: { config } });
  expect(queued.status(), await queued.text()).toBe(201);
  const run = (await queued.json()).id as number;
  await expect.poll(async () => (await (await request.get(`/api/v1/runs/${run}`)).json()).status, { timeout: 60_000 }).toBe("completed");
  const project = (await (await request.get(`/api/v1/runs/${run}`)).json()).project_id as number;
  const list = await request.post("/api/v1/suppression-lists", { data: { name: `${name} list`, mode: "exclude", entries: [] } });
  expect(list.status(), await list.text()).toBe(201);
  return { run, project, list: (await list.json()).id as number };
}

function routes({ run, project, list }: Seed) {
  return [
    "/",
    "/welcome",
    "/new",
    `/runs/${run}`,
    `/runs/${run}?tab=units`,
    `/runs/${run}?tab=estimate`,
    `/runs/${run}/records`,
    "/projects",
    `/projects/${project}`,
    `/projects/${project}?tab=finds`,
    `/projects/${project}?tab=history`,
    `/projects/${project}?tab=searches`,
    `/projects/${project}?tab=schedules`,
    "/lists",
    `/lists/${list}`,
    "/sources",
    "/sources?tab=candidates",
    "/inbox",
    "/setup",
    "/settings",
    "/settings/keys",
    "/settings/ai",
    "/settings/notifications",
    "/settings/data",
    "/settings/bundles",
    "/settings/system",
    "/specimen",
    "/a-place-not-on-the-map",
  ];
}

// Screens whose content is the API's: each must say so when the API fails.
const DATA_ROUTES = (s: Seed) => routes(s).filter((r) => !["/welcome", "/specimen", "/a-place-not-on-the-map", "/new"].includes(r));

test.describe("every route", () => {
  let data: Seed;
  test.beforeAll(async ({ request }) => {
    data = await seed(request);
  });

  test("axe clean in day and night, no sideways scroll", async ({ page }) => {
    test.setTimeout(300_000);
    await page.addInitScript(() => localStorage.setItem("fieldbook.welcomed", "yes"));
    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      for (const route of routes(data)) {
        await page.goto(route);
        await setTheme(page, theme);
        await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15_000 });
        await expectNoHorizontalScroll(page);
        await test.step(`${theme} ${route}`, () => expectAxeClean(page));
      }
    }
  });

  test("when the API fails, every data screen says what failed", async ({ page }) => {
    test.setTimeout(300_000);
    await page.addInitScript(() => localStorage.setItem("fieldbook.welcomed", "yes"));
    // Every read fails as a server would (the event stream too); the shell still loads.
    await page.route("**/api/v1/**", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ detail: "Simulated outage for the sweep" }) })
        : route.continue(),
    );
    const silent: string[] = [];
    for (const route of DATA_ROUTES(data)) {
      await page.goto(route);
      // Bundles reads nothing until asked: its failure shows when an export is made.
      if (route === "/settings/bundles") await page.getByRole("button", { name: "Make and save the bundle" }).click();
      const alert = page.getByRole("alert").filter({ hasText: /\S/ }).first();
      try {
        await expect(alert).toBeVisible({ timeout: 15_000 });
        // Nothing keeps pretending to load once the failure is said.
        await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, { timeout: 10_000 });
      } catch {
        silent.push(route);
      }
    }
    expect(silent).toEqual([]);
  });
});
