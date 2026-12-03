import { expect, test } from "@playwright/test";
import { expectAxeClean, expectNoHorizontalScroll, setTheme } from "./helpers";

test.describe("the specimen", () => {
  test("shows the real 648-unit Mumbai plan and replays a run on it", async ({ page }, testInfo) => {
    await page.goto("/specimen");
    const plan = page.getByRole("region", { name: "Mumbai event vendors plan" });
    await expect(plan.getByRole("gridcell")).toHaveCount(72);
    await expect(plan.getByText(/648 parts\s·\s648 waiting/)).toBeVisible();
    await page.getByRole("button", { name: "Replay an invented run" }).click();
    const measure = page.getByTestId("replay-measure");
    await expect(measure).toContainText("Replayed 1296 events", { timeout: 20_000 });
    await expect(plan.getByRole("gridcell").and(page.locator('[data-state="queued"]'))).toHaveCount(0);
    testInfo.annotations.push({ type: "replay", description: (await measure.textContent()) ?? "" });
    console.log(`[specimen replay] ${await measure.textContent()}`);
  });

  test("rows and columns select by keyboard, and arrow keys move between cells", async ({ page }) => {
    await page.goto("/specimen");
    const plan = page.getByRole("region", { name: "Mumbai event vendors plan" });
    await expect(plan.getByRole("gridcell")).toHaveCount(72);
    const powai = plan.getByRole("rowheader", { name: /Powai/ });
    await powai.focus();
    await page.keyboard.press("Space");
    await expect(powai).toHaveAttribute("aria-selected", "false");
    await expect(page.getByText(/options\.areas = \["Andheri","Andheri West","Marine Lines & Fort"/)).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(plan.getByRole("gridcell", { name: /^Powai, Venues: waiting, excluded$/ })).toBeFocused();
  });

  test("every lead type's block comes from the catalog", async ({ page, request }) => {
    await page.goto("/specimen");
    const region = page.getByRole("region", { name: "Every lead type" });
    for (const title of ["Local businesses", "Tenders", "Hiring"]) {
      await expect(region.getByRole("heading", { name: new RegExp(title, "i") }).first()).toBeVisible();
    }
    // One block per catalog entry (the nine lead types, plus the suite's demo one).
    const catalog = (await (await request.get("/api/v1/catalog/lead-types")).json()) as unknown[];
    await expect(region.locator("section[data-lead-type]")).toHaveCount(catalog.length);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe clean (${theme})`, async ({ page }) => {
      await page.goto("/specimen");
      await setTheme(page, theme);
      await expect(page.getByRole("region", { name: "Mumbai event vendors plan" }).getByRole("gridcell")).toHaveCount(72);
      await expectAxeClean(page);
      await expectNoHorizontalScroll(page);
    });
  }
});
