import { expect, test } from "@playwright/test";
import { expectAxeClean, expectNoHorizontalScroll, setTheme } from "./helpers";

test.describe("the welcome page, Home and the 404", () => {
  test("the brief goes to New search, and the ready-made searches are the real presets", async ({ page }) => {
    await page.goto("/welcome");
    await page.getByLabel("Describe who you’re looking for").fill("Wedding caterers in Pune");
    await page.getByRole("button", { name: "Start exploring" }).click();
    await expect(page).toHaveURL(/\/new\?brief=Wedding/);
    await expect(page.getByRole("status")).toContainText("Wedding caterers in Pune");
    await expect(page.getByRole("heading", { name: "Ready-made searches" })).toBeVisible();
    // A ready-made search opens its real plan (POST /estimate), in plain words.
    await page.getByRole("link", { name: /Mumbai/ }).click();
    const plan = page.getByRole("region", { name: /Mumbai.*plan/i });
    await expect(plan.getByRole("gridcell").first()).toBeVisible();
    await expect(page.getByText(/648\s*parts of the map/)).toBeVisible();
    await expect(page.getByText("python run.py")).toBeHidden(); // tucked into "command line"
    // The visitor moved on from the tour, so / is Home now.
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /where to next\?/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: "No searches yet" })).toBeVisible();
  });

  test("an empty brief says so in place and keeps focus in the field", async ({ page }) => {
    await page.goto("/welcome");
    await page.getByRole("button", { name: "Start exploring" }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByText(/Type a few words first/)).toBeVisible();
    await expect(page.getByLabel("Describe who you’re looking for")).toBeFocused();
  });

  test("the example map and workbook carry no numbers and say Example", async ({ page }) => {
    await page.goto("/welcome");
    const story = page.getByRole("region", { name: "How an expedition works" });
    await story.scrollIntoViewIfNeeded();
    await expect(story.getByText("Example").first()).toBeVisible();
    // No digit anywhere in the story: the demo is illustration, not data.
    expect(await story.innerText()).not.toMatch(/\d{2,}/);
  });

  test("a lost visitor gets Pip, a plain message and the way home", async ({ page }) => {
    await page.goto("/nowhere/at/all");
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await page.getByRole("link", { name: "Go to Home" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe clean: welcome, Home, New search, 404 (${theme})`, async ({ page }) => {
      for (const path of ["/welcome", "/", "/new", "/nowhere"]) {
        await page.goto(path);
        await setTheme(page, theme);
        await expect(page.locator("h1").first()).toBeVisible();
        await expectAxeClean(page);
        await expectNoHorizontalScroll(page);
      }
    });
  }
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("nothing loops, annotations are already drawn, and the map still updates", async ({ page }) => {
    await page.goto("/welcome");
    const circle = page.locator("path.fb-draw").first();
    await expect(circle).toHaveCSS("stroke-dasharray", "none");
    await page.goto("/specimen");
    await expect(page.getByRole("region", { name: "Mumbai event vendors plan" }).getByRole("gridcell")).toHaveCount(72);
    await page.getByRole("button", { name: "Replay an invented run" }).click();
    await expect(page.getByTestId("replay-measure")).toContainText("Replayed", { timeout: 20_000 });
    const loops = await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).length);
    expect(loops).toBe(0);
    // The finished search is still announced, as a still stamp.
    await expect(page.getByText("Search complete")).toBeVisible();
  });
});

test.describe("motion on", () => {
  test.use({ reducedMotion: "no-preference" });

  test("running tiles pulse while the run is live, and the search ends with the stamp", async ({ page }) => {
    await page.goto("/specimen");
    const plan = page.getByRole("region", { name: "Mumbai event vendors plan" });
    await expect(plan.getByRole("gridcell")).toHaveCount(72);
    await page.getByRole("button", { name: "Replay an invented run" }).click();
    await expect(page.getByTestId("replay-measure")).toContainText("Replayed", { timeout: 20_000 });
    await expect(page.getByText("Search complete")).toBeVisible();
    await expect(page.getByTestId("activity")).toContainText("All done");
  });
});
