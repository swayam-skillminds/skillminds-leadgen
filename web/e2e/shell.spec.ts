import { expect, test } from "@playwright/test";
import { expectAxeClean, expectNoHorizontalScroll, setTheme } from "./helpers";

test.describe("the shell, served by FastAPI", () => {
  test("serves the app at / with the navigation, inbox and system status", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("Fieldbook");
    const nav = page.getByRole("navigation", { name: "Main" }).first();
    await expect(nav.getByRole("link")).toHaveText(["Home", "Projects", "New search", "Lists", "Sources", "Settings"]);
    await expect(page.getByRole("button", { name: /^Inbox, \d+ unread$/ })).toBeVisible();
    // The pill says how things are in plain words; where it runs is in its description.
    const status = page.getByRole("link", { name: /^System status: .+\. Running on (this computer|a server)\./ });
    await expect(status).toBeVisible();
    await expect(status).not.toHaveAttribute("data-status", "down");
    // A first visit lands on the welcome tour; skipping it shows Home from then on.
    await expect(page.getByRole("heading", { name: "Find your next customers" })).toBeVisible();
    await page.getByRole("button", { name: "Skip to Home" }).click();
    await expect(page.getByRole("heading", { name: /where to next\?/i })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: /where to next\?/i })).toBeVisible();
  });

  test("deep links open the app at that route; the API keeps its own 404s", async ({ page, request }) => {
    await page.goto("/settings/system");
    await expect(page.getByRole("heading", { name: "System" })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "database" })).toBeVisible();
    expect((await request.get("/api/v1/nope")).status()).toBe(404);
    expect((await request.get("/api/v1/docs")).status()).toBe(200);
  });

  test("the status indicator leads to the System page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /^System status/ }).click();
    await expect(page).toHaveURL(/\/settings\/system$/);
  });

  test("keyboard: skip link, navigation, theme switch", async ({ page }) => {
    await page.goto("/");
    // Tab only once the shell is drawn (a Tab during load can land in the address bar).
    await expect(page.getByRole("navigation", { name: "Main" }).first()).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Fieldbook home" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Home", exact: true })).toBeFocused();
    await page.getByRole("radio", { name: "Night" }).first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe clean (${theme})`, async ({ page }) => {
      await page.goto("/");
      await setTheme(page, theme);
      await expect(page.getByRole("button", { name: /^Inbox, \d+ unread$/ })).toBeVisible();
      await expectAxeClean(page);
      await page.getByRole("button", { name: /^Inbox/ }).click();
      await expect(page.getByRole("dialog", { name: "Inbox" })).toBeVisible();
      await expectAxeClean(page);
      await page.keyboard.press("Escape");
      await page.goto("/settings/system");
      await expect(page.getByRole("rowheader", { name: "database" })).toBeVisible();
      await expectAxeClean(page);
      await expectNoHorizontalScroll(page);
    });
  }
});
