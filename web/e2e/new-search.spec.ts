// New search (UI-2) against the real API and worker. Every run here is the demo lead type
// (tests/e2e_plugin.py: fictional units, offline) or a list of .invalid sites, so nothing
// reaches the internet.
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stringify } from "yaml";
import { expectAxeClean, expectNoHorizontalScroll, setTheme } from "./helpers";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DRAFT_KEY = "fieldbook.draft.v1";

const DEMO_UNITS = [
  { source: "maps_demo", area: "North", category: "Bakers", new: 2, seconds: 30 },
  { source: "maps_demo", area: "South", category: "Florists", new: 1, seconds: 30 },
  { source: "web_demo", area: "North", category: "Bakers", new: 1, seconds: 20 },
];

const demoPreset = (page: Page) => page.getByRole("region", { name: "Ready-made searches" }).getByRole("button", { name: /Demo finds in Testville/ });

async function openDemoPreset(page: Page) {
  await page.goto("/new");
  await demoPreset(page).click();
  await expect(page).toHaveURL(/\/new\/build\?/);
  await expect(page.getByTestId("rail-parts")).toHaveText("6");
}

const stepLink = (page: Page, name: RegExp) => page.getByRole("navigation", { name: "Steps" }).getByRole("link", { name });

/** The run page: wait for the finished search and its workbook. */
async function expectRunCompletes(page: Page) {
  await expect(page).toHaveURL(/\/runs\/\d+$/);
  await expect(page.getByTestId("run-workbook")).toBeVisible({ timeout: 90_000 });
}

test.describe("new search", () => {
  test("a ready-made search: preview in the page, then run", async ({ page }) => {
    await openDemoPreset(page);
    // The rail draws the plan from the estimate: 6 parts on the demo's grid.
    await expect(page.getByRole("region", { name: "The search plan" }).getByRole("gridcell").first()).toBeVisible();
    await page.getByRole("button", { name: "Preview this search" }).click();
    await expect(page.getByTestId("preview-result")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId("preview-sample").getByRole("listitem").first()).toBeVisible();
    // A change makes the preview stale; it can be taken again.
    await stepLink(page, /Time/).click();
    await page.getByRole("button", { name: "30 min" }).click();
    await expect(page.getByRole("button", { name: "Preview again" })).toBeVisible();

    await page.getByRole("button", { name: "Run this search" }).first().click();
    await expectRunCompletes(page);
  });

  test("describe → draft → edit in Config mode → run", async ({ page }) => {
    await page.goto("/new?brief=" + encodeURIComponent("Websites for bakeries in Testville"));
    await expect(page.getByLabel("Your description")).toHaveValue("Websites for bakeries in Testville");
    // No AI provider in this suite: an offering drafts the search without one.
    const offering = page.getByLabel("What you offer");
    const first = await offering.locator("option").nth(1).getAttribute("value");
    await offering.selectOption(first!);
    await page.getByRole("button", { name: "Draft my search" }).click();
    await expect(page).toHaveURL(/\/new\/build\?/, { timeout: 30_000 });
    await expect(page.getByText(/Drafted from your offering/)).toBeVisible();

    await page.getByRole("button", { name: "Config", exact: true }).click();
    const editor = page.getByTestId("config-editor");
    const content = editor.locator(".cm-content");
    await expect(content).toBeVisible();

    // An unknown setting is marked in place and blocks the way back to the form.
    await content.click();
    await page.keyboard.press("ControlOrMeta+Home");
    await page.keyboard.insertText("surprise_setting: 1\n");
    await expect(page.getByTestId("config-status")).toContainText("marked in the editor", { timeout: 5_000 });
    await expect(editor.locator(".cm-lintRange-error").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Form", exact: true })).toBeDisabled();

    // Rewrite it: the drafted search, pointed at the demo lead type in Testville.
    const drafted = await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key) ?? "{}").document, DRAFT_KEY);
    delete drafted.surprise_setting;
    const edited = {
      ...drafted,
      geography: { country: "IN", places: ["Testville"], center: [19.0, 72.8], admin_area: "Testshire" },
      lead_types: { demo_finds: { real_seconds: 0.2, units: DEMO_UNITS } },
    };
    await content.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(stringify(edited));
    await expect(page.getByTestId("config-status")).toContainText("Valid", { timeout: 5_000 });
    await expect(page.getByTestId("rail-parts")).toHaveText("3");

    await page.getByRole("button", { name: "Form", exact: true }).click();
    await expect(page.locator("#step-title")).toBeVisible();
    await page.getByRole("button", { name: "Run this search" }).first().click();
    await expectRunCompletes(page);
  });

  test("a list upload → a list-only run (no places needed)", async ({ page }) => {
    await page.goto("/new");
    await page.getByRole("button", { name: "Start blank" }).click();
    await stepLink(page, /What/).click();
    await page.getByRole("switch", { name: /Local businesses/ }).uncheck();
    await page.getByRole("switch", { name: /Websites that need help/ }).check();
    const list = page.getByRole("region", { name: /List for/ });
    await list.getByLabel("Upload a list").setInputFiles(path.join(HERE, "fixtures", "targets.csv"));
    await expect(list.getByRole("table")).toBeVisible();
    await expect(list).toContainText("3 rows read");
    await list.getByRole("button", { name: /Use these \d+ businesses/ }).click();
    await expect(list).toContainText(/businesses on the list/);

    await stepLink(page, /Where/).click();
    await expect(page.getByText(/not needed for a list-only search/i)).toBeVisible();
    await expect(page.getByTestId("rail-state")).toHaveText("Up to date", { timeout: 5_000 });
    await expect(page.getByTestId("rail-problems")).toBeHidden();
    await page.getByRole("button", { name: "Run this search" }).first().click();
    await expectRunCompletes(page);
  });

  test("the rail follows a change within a second", async ({ page }) => {
    await openDemoPreset(page);
    await stepLink(page, /Time/).click();
    await expect(page.getByTestId("rail-state")).toHaveText("Up to date");
    await expect(page.getByTestId("rail-budget")).toBeHidden();
    const started = Date.now();
    await page.getByRole("button", { name: "15 min" }).click();
    await expect(page.getByTestId("rail-budget")).toContainText("15", { timeout: 1_000 });
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  test("keyboard: the steps, the mode switch and the editor never trap focus", async ({ page }) => {
    await openDemoPreset(page);
    // Next moves on and puts focus on the new step's heading.
    await page.getByRole("link", { name: /^Next: / }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/step=where/);
    await expect(page.locator("#step-title")).toBeFocused();
    await expect(page.getByRole("navigation", { name: "Steps" }).locator('[aria-current="page"]')).toContainText("Where");
    // Into Config mode by keyboard, into the editor, and out again with Tab.
    await page.getByRole("button", { name: "Config", exact: true }).focus();
    await page.keyboard.press("Enter");
    await page.locator(".cm-content").focus();
    await page.keyboard.press("Tab");
    await expect(page.locator(".cm-content")).not.toBeFocused();
    await page.getByRole("button", { name: "Form", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#step-title")).toBeVisible();
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe clean: the Start page and every step (${theme})`, async ({ page }) => {
      await page.goto("/new");
      await setTheme(page, theme);
      await expect(page.getByRole("heading", { name: "Ready-made searches" })).toBeVisible();
      await expectAxeClean(page);
      await expectNoHorizontalScroll(page);
      await demoPreset(page).click();
      for (const step of ["Basics", "Where", "What", "Filters", "Time", "AI", "Output"]) {
        await stepLink(page, new RegExp(step)).click();
        await expect(page.getByTestId("rail-parts")).toHaveText("6");
        await expectAxeClean(page);
        await expectNoHorizontalScroll(page);
      }
      await page.getByRole("button", { name: "Config", exact: true }).click();
      await expect(page.getByTestId("config-editor")).toBeVisible();
      await expectAxeClean(page);
    });
  }
});
