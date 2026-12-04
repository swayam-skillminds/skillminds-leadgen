// UI-6 §2: the first-run setup, from a clean data directory. serve.sh starts a separate API and
// worker two ports up on an empty data folder (plus the demo preset), so this is a real first
// visit: no runs, setup never finished or skipped, no welcome seen in this browser.
import { devices, expect, test } from "@playwright/test";
import { expectAxeClean, expectNoHorizontalScroll, setTheme } from "./helpers";

const PORT = Number(process.env.E2E_PORT ?? 8765) + 2;
const CLEAN = process.env.E2E_CLEAN_URL ?? `http://127.0.0.1:${PORT}`;
const NO_CLEAN = Boolean(process.env.E2E_BASE_URL) && !process.env.E2E_CLEAN_URL;
test.use({ baseURL: CLEAN });

test.describe.configure({ mode: "serial" });

test("first run: the tour, then setup (check, keys, a preview, notifications), finished once for the installation", async ({ page, request }) => {
  test.skip(NO_CLEAN, "needs the clean instance serve.sh starts (or E2E_CLEAN_URL)");
  test.setTimeout(180_000);
  // A clean installation: nothing run, setup neither finished nor skipped.
  const before = await (await request.get("/api/v1/settings")).json();
  expect(before.setup).toEqual({ finished_at: null, skipped_at: null });
  expect((await (await request.get("/api/v1/runs")).json()).total).toBe(0);

  // The first visit is the welcome tour; moving on lands on Home, which offers the setup.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /Find your next/ })).toBeVisible();
  await page.getByRole("button", { name: "Skip to Home" }).click();
  const invite = page.getByTestId("setup-invite");
  await expect(invite).toBeVisible();
  await expectAxeClean(page);
  await invite.getByRole("link", { name: "Start setup" }).click();

  // 1. System check: every check in plain words; the worker is alive here.
  await expect(page.getByRole("heading", { name: "Step 1 of 4: System check" })).toBeVisible();
  await expect(page.getByTestId("pip-says")).toContainText("under the hood");
  await expect(page.locator('[data-check="worker"]')).toContainText("all good", { timeout: 60_000 });
  await expect(page.locator('[data-check="database"]')).toContainText("all good");
  for (const theme of ["light", "dark"] as const) {
    await setTheme(page, theme);
    await expectAxeClean(page);
  }
  await page.getByRole("button", { name: "Next" }).click();

  // 2. Keys (local mode): one pasted into a write-only field; the page never shows it back.
  await expect(page.getByRole("heading", { name: "Step 2 of 4: Keys" })).toBeVisible();
  const card = page.getByTestId("key").first();
  const name = (await card.getAttribute("data-secret"))!;
  await card.getByRole("button", { name: "Add key" }).click();
  const field = card.getByLabel(/^Paste /);
  await expect(field).toHaveAttribute("type", "password");
  await field.fill("first-run-test-value-0042");
  await card.getByRole("button", { name: "Save key" }).click();
  await expect(page.locator(`[data-secret="${name}"]`)).toContainText("Set");
  await expect(page.locator("body")).not.toContainText("first-run-test-value-0042");
  const secrets = await (await request.get("/api/v1/secrets")).json();
  expect(secrets.items.find((s: { name: string }) => s.name === name).configured).toBe(true);
  expect(JSON.stringify(secrets)).not.toContain("first-run-test-value-0042");
  await expectAxeClean(page);
  await page.getByRole("button", { name: "Next" }).click();

  // 3. Try a search: a ready-made one's two-minute preview, with its sample.
  await expect(page.getByRole("heading", { name: "Step 3 of 4: Try a search" })).toBeVisible();
  // The card is the radio's label (React Aria keeps the native input visually hidden).
  await page.locator("label").filter({ hasText: "Demo finds in Testville" }).click();
  await expect(page.getByRole("radio", { name: /Demo finds in Testville/ })).toBeChecked();
  await page.getByRole("button", { name: "Preview it" }).click();
  await expect(page.getByTestId("preview-sample").getByRole("listitem").first()).toBeVisible({ timeout: 90_000 });
  await expectAxeClean(page);
  await page.getByRole("button", { name: "Next" }).click();

  // 4. Notifications: this computer, in one press.
  await expect(page.getByRole("heading", { name: "Step 4 of 4: Notifications" })).toBeVisible();
  await page.getByRole("button", { name: "Tell me on this computer" }).click();
  await expect(page.getByRole("list", { name: "Places that will tell you" })).toContainText("This computer");
  const targets = await (await request.get("/api/v1/notifications")).json();
  expect(targets.items.map((t: { kind: string }) => t.kind)).toEqual(["desktop"]);
  await page.getByRole("button", { name: "Finish setup" }).click();

  // Done: recorded once for the installation, so Home stops offering it.
  await expect(page.getByRole("heading", { name: "All set" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start your first search" })).toBeVisible();
  await expectAxeClean(page);
  const after = await (await request.get("/api/v1/settings")).json();
  expect(after.setup.finished_at).toMatch(/^\d{4}-\d\d-\d\dT/);
  await page.getByRole("link", { name: "Go to Home" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /where to next/ })).toBeVisible();
  await expect(page.getByTestId("setup-invite")).toHaveCount(0);

  // Settings can open it again; skipping it is recorded too.
  await page.goto("/settings");
  await expect(page.getByTestId("setup-status")).toContainText("Finished");
  await page.getByRole("link", { name: "Run setup again" }).click();
  await expect(page.getByRole("heading", { name: "Step 1 of 4: System check" })).toBeVisible();
  await page.getByRole("button", { name: "Skip setup" }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Setup skipped" })).toBeVisible();
  expect((await (await request.get("/api/v1/settings")).json()).setup.skipped_at).toMatch(/^\d{4}-/);
});

test("first-run setup on a phone: every step fits and passes axe", async ({ browser }) => {
  test.skip(NO_CLEAN, "needs the clean instance serve.sh starts (or E2E_CLEAN_URL)");
  const context = await browser.newContext({ ...devices["Pixel 7"], baseURL: CLEAN });
  const page = await context.newPage();
  for (const step of ["", "?step=keys", "?step=preview", "?step=notify", "?step=done"]) {
    await page.goto(`/setup${step}`);
    await expect(page.getByTestId("setup-step")).toBeVisible();
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
    await expectNoHorizontalScroll(page);
    await expectAxeClean(page);
  }
  await context.close();
});
