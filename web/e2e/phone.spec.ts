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

test("every find on a phone: the table scrolls in its own box, the drawer fills the screen", async ({ page, request }) => {
  test.setTimeout(90_000);
  const project = `Phone finds ${Date.now()}`;
  const config = {
    schema_version: 1,
    name: project,
    project,
    geography: { country: "IN", places: ["Testville"], center: [19.0, 72.8], admin_area: "Testshire" },
    lead_types: { demo_finds: { real_seconds: 0.2, units: [{ source: "maps_demo", area: "North", category: "Bakers", new: 3, seconds: 20 }] } },
  };
  const queued = await request.post("/api/v1/runs", { data: { config } });
  expect(queued.status(), await queued.text()).toBe(201);
  const id = (await queued.json()).id as number;
  await expect.poll(async () => (await (await request.get(`/api/v1/runs/${id}`)).json()).status, { timeout: 60_000 }).toBe("completed");
  await page.goto(`/runs/${id}/records`);
  await expect(page.getByTestId("records-table").getByRole("rowheader")).toHaveCount(3);
  await expectNoHorizontalScroll(page);
  await expectAxeClean(page);
  await page.getByTestId("records-table").getByRole("rowheader").first().click();
  await expect(page.getByTestId("drawer-position")).toHaveText("1 of 3");
  await page.getByTestId("org-drawer").getByRole("button", { name: /Next/ }).click();
  await expect(page.getByTestId("drawer-position")).toHaveText("2 of 3");
  await expectNoHorizontalScroll(page);
  await expectAxeClean(page);
});
