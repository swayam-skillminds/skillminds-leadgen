import { expect, test } from "@playwright/test";
import { expectAxeClean, expectNoHorizontalScroll } from "./helpers";

test("the shell works on a phone: menu, inbox, status, no sideways scroll", async ({ page }) => {
  await page.goto("/");
  await expectNoHorizontalScroll(page);
  await expect(page.getByRole("button", { name: /^Inbox, \d+ unread$/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^System status/ })).toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await menu.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expectAxeClean(page);
  await page.goto("/specimen");
  await expect(page.getByRole("region", { name: "Mumbai event vendors plan" }).getByRole("gridcell")).toHaveCount(72);
  await expectNoHorizontalScroll(page);
});
