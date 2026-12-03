// Operations and administration (UI-5) against the real API and worker: schedules (create,
// run now), lists (import preview then import; erasure dry run then erase), keys (set in local
// mode into the e2e in-memory keychain; the server-mode instructions on the second API that
// serve.sh starts one port up), bundles (export then import with a preview) and candidate
// sources (approve). Every business is fictional (tests/e2e_plugin.py); nothing goes online.
import { expect, test, type APIRequestContext } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { expectAxeClean, expectNoHorizontalScroll, setTheme } from "./helpers";

const SERVER_MODE = process.env.E2E_SERVER_URL ?? `http://127.0.0.1:${Number(process.env.E2E_PORT ?? 8765) + 1}`;

function config(project: string, area: string) {
  return {
    schema_version: 1,
    name: project,
    project,
    geography: { country: "IN", places: ["Testville"], center: [19.0, 72.8], admin_area: "Testshire" },
    lead_types: { demo_finds: { real_seconds: 0.2, units: [{ source: "maps_demo", area, category: "Bakers", new: 1, seconds: 20 }] } },
  };
}

async function waitFinished(request: APIRequestContext, id: number) {
  await expect
    .poll(async () => (await (await request.get(`/api/v1/runs/${id}`)).json()).status, { timeout: 60_000, intervals: [300] })
    .toBe("completed");
}

async function finishedRun(request: APIRequestContext, document: object): Promise<{ id: number; project_id: number }> {
  const queued = await request.post("/api/v1/runs", { data: { config: document } });
  expect(queued.status(), await queued.text()).toBe(201);
  const id = (await queued.json()).id as number;
  await waitFinished(request, id);
  const run = await (await request.get(`/api/v1/runs/${id}`)).json();
  return { id, project_id: run.project_id as number };
}

test.describe("operations", () => {
  test("a schedule: built in plain words, its next firings shown, then run now", async ({ page, request }) => {
    const project = `Scheduled bakers ${Date.now()}`;
    const document = config(project, "Northfield");
    const { project_id } = await finishedRun(request, document);
    const saved = await request.post("/api/v1/configs", { data: { name: project, document } });
    expect(saved.status(), await saved.text()).toBe(201);

    await page.goto(`/projects/${project_id}?tab=schedules`);
    await page.getByRole("button", { name: "New schedule" }).first().click();
    const dialog = page.getByTestId("schedule-dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Every day" }).click();
    await dialog.getByLabel("At", { exact: true }).fill("06:30");
    await dialog.getByLabel("Timezone").selectOption("Asia/Kolkata");
    // The API says when it fires: three dates, in the schedule's own timezone.
    const preview = dialog.getByTestId("schedule-preview");
    await expect(preview.getByRole("listitem")).toHaveCount(3);
    await expect(preview).toContainText(/0?6:30/);
    await expectAxeClean(page);
    // The same schedule as a cron, behind the Config view.
    await dialog.getByRole("button", { name: "Cron" }).click();
    await expect(dialog.getByLabel("Cron")).toHaveValue("30 6 * * *");
    await dialog.getByRole("button", { name: "Set the schedule" }).click();
    await expect(dialog).toBeHidden();

    const card = page.getByTestId("schedule").first();
    await expect(card).toContainText("Every day at 06:30");
    await expect(card).toContainText("Asia/Kolkata");
    await card.getByRole("button", { name: "Run now" }).click();
    await expect(page).toHaveURL(/\/runs\/\d+/);
    const runId = Number(new URL(page.url()).pathname.split("/").pop());
    await waitFinished(request, runId);
    const run = await (await request.get(`/api/v1/runs/${runId}`)).json();
    expect(run.project_id).toBe(project_id);
  });

  test("a suppression list: import shows what the file holds, then imports it", async ({ page, request }, testInfo) => {
    const name = `Customers ${Date.now()}`;
    const created = await request.post("/api/v1/suppression-lists", { data: { name, mode: "exclude", entries: [] } });
    expect(created.status(), await created.text()).toBe(201);
    const list = await created.json();
    const csv = testInfo.outputPath("customers.csv");
    writeFileSync(
      csv,
      [
        "name,website,phone",
        "Acme Dental Fictional,acme-dental-fictional.in,+91 98200 11111",
        "Gamma Dental Fictional,gamma-dental-fictional.in,+91 98200 22222",
        "Acme Dental Fictional,acme-dental-fictional.in,+91 98200 11111",
      ].join("\n"),
    );

    await page.goto("/lists");
    await expect(page.locator(`[data-testid="list-card"][data-list="${name}"]`)).toContainText("0");
    await page.goto(`/lists/${list.id}`);
    await page.getByRole("button", { name: "Import a file" }).click();
    const dialog = page.getByTestId("import-dialog");
    await dialog.getByTestId("import-file").setInputFiles(csv);
    const preview = dialog.getByTestId("import-preview");
    await expect(preview).toContainText("3 rows");
    await expect(preview).toContainText(/website/i);
    await expectAxeClean(page);
    // Nothing is written by the preview.
    expect((await (await request.get(`/api/v1/suppression-lists/${list.id}`)).json()).entries).toBe(0);
    await dialog.getByRole("button", { name: /^Import \d+ entr/ }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(async () => (await (await request.get(`/api/v1/suppression-lists/${list.id}`)).json()).entries).toBeGreaterThan(0);
    await expect(page.getByRole("cell", { name: "acme-dental-fictional.in" }).first()).toBeVisible();
  });

  test("erasure: a dry run says who holds it, then one button erases them", async ({ page, request }) => {
    // A unique area gives the find its own phone, so no other spec's data is touched.
    const area = `Erasetown ${Date.now()}`;
    const { project_id } = await finishedRun(request, config(`Erase check ${Date.now()}`, area));
    const orgs = await (await request.get(`/api/v1/organizations?project_id=${project_id}`)).json();
    expect(orgs.items).toHaveLength(1);
    const org = await (await request.get(`/api/v1/organizations/${orgs.items[0].id}`)).json();
    const phone = (org.record?.phones ?? org.phones)[0] as string;

    await page.goto("/lists");
    const panel = page.getByTestId("erase-panel");
    await panel.getByRole("button", { name: "Phone" }).click();
    await panel.getByLabel(/Phone, with its country code/).fill(phone);
    await panel.getByRole("button", { name: "Check first" }).click();
    const result = panel.getByTestId("erase-result");
    await expect(result).toContainText("1 organisation holds");
    // The dry run erased nothing.
    expect((await (await request.get(`/api/v1/organizations?project_id=${project_id}`)).json()).items).toHaveLength(1);
    await result.getByRole("button", { name: "Erase 1 organisation" }).click();
    await expect.poll(async () => (await (await request.get(`/api/v1/organizations?project_id=${project_id}`)).json()).items.length).toBe(0);
    await expect(result).toBeHidden();
  });

  test("keys: set one in local mode (write-only); a server says where to put it instead", async ({ page, request }) => {
    const inventory = await (await request.get("/api/v1/secrets")).json();
    expect(inventory.mode).toBe("local");
    const target = inventory.items.find((item: { configured: boolean; name: string }) => !item.configured && !item.name.startsWith("ai-"));
    expect(target, "a key that isn't set").toBeTruthy();
    const value = `fictional-${Date.now()}-value`;

    await page.goto(`/settings/keys?secret=${target.name}`);
    const card = page.locator(`[data-testid="key"][data-secret="${target.name}"]`);
    // The link from a "key missing" item opens that key's field.
    const field = card.getByLabel(`Paste ${target.label}`);
    await expect(field).toBeVisible();
    await expect(field).toHaveAttribute("type", "password");
    await field.fill(value);
    await card.getByRole("button", { name: "Save key" }).click();
    await expect(card.getByText("Set", { exact: true })).toBeVisible();
    await expect(card).toContainText("keychain");
    await expect(page.locator("body")).not.toContainText(value);
    const after = await (await request.get("/api/v1/secrets")).json();
    const stored = after.items.find((item: { name: string }) => item.name === target.name);
    expect(stored.configured).toBe(true);
    expect(JSON.stringify(after)).not.toContain(value);
    await expectAxeClean(page);

    // Server mode: no field to paste into, the exact environment variable and file instead.
    await page.goto(`${SERVER_MODE}/settings/keys`);
    await expect(page.getByTestId("server-mode")).toBeVisible();
    const serverCard = page.locator(`[data-testid="key"][data-secret="${target.name}"]`);
    await expect(serverCard.getByTestId("server-instructions")).toContainText(stored.env_var);
    await expect(serverCard.getByTestId("server-instructions")).toContainText(stored.secret_file);
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await expectAxeClean(page);
  });

  test("bundles: export with its size, then import after a preview", async ({ page, request }, testInfo) => {
    const listName = `Bundle list ${Date.now()}`;
    const created = await request.post("/api/v1/suppression-lists", { data: { name: listName, mode: "exclude", entries: [{ value: "bundle-fictional.in", kind: "domain" }] } });
    expect(created.status(), await created.text()).toBe(201);
    const listId = (await created.json()).id as number;
    await page.goto("/settings/bundles");
    await expect(page.getByText("Keys are never included").first()).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Make and save the bundle" }).click();
    const file = testInfo.outputPath("bundle.zip");
    await (await download).saveAs(file);
    await expect(page.getByTestId("bundle-size")).toContainText(/Saved: \d+(\.\d)? (KB|MB|bytes)/);

    // Delete the list; the bundle brings it back, and the preview says so first.
    expect((await request.delete(`/api/v1/suppression-lists/${listId}`)).ok()).toBe(true);
    await page.getByTestId("bundle-file").setInputFiles(file);
    const preview = page.getByTestId("bundle-preview");
    await expect(preview.getByRole("region", { name: "Will be added" })).toContainText(listName);
    await expectAxeClean(page);
    const named = async () => (await (await request.get(`/api/v1/suppression-lists?q=${encodeURIComponent(listName)}`)).json()).total;
    expect(await named()).toBe(0);
    await page.getByRole("button", { name: "Import it" }).click();
    await expect.poll(named).toBe(1);
  });

  test("candidate sources: approve a suggested one", async ({ page, request }) => {
    const url = `https://directory-${Date.now()}.example/listings`;
    const created = await request.post("/api/v1/ai/candidate-sources", { data: { url, country: "IN", name: "Fictional Directory", rationale: "Lists bakers by area" } });
    expect(created.status(), await created.text()).toBe(201);
    await page.goto("/sources?tab=candidates");
    const card = page.locator(`[data-testid="candidate"][data-candidate="${url}"]`);
    await expect(card).toContainText("Waiting for you");
    await expectAxeClean(page);
    await card.getByRole("button", { name: "Approve" }).click();
    await expect(card).toBeHidden(); // it leaves "Waiting"
    const approved = await (await request.get("/api/v1/ai/candidate-sources?status=approved")).json();
    expect(approved.items.map((c: { url: string }) => c.url)).toContain(url);
    await page.getByRole("button", { name: "Approved" }).click();
    await expect(page.locator(`[data-testid="candidate"][data-candidate="${url}"]`)).toContainText("Approved");
  });

  test("every operations screen is axe clean in both themes and never scrolls sideways", async ({ page }) => {
    test.setTimeout(240_000);
    for (const theme of ["light", "dark"] as const) {
      for (const path of ["/", "/inbox", "/lists", "/sources", "/sources?tab=candidates", "/settings", "/settings/keys", "/settings/ai", "/settings/notifications", "/settings/data", "/settings/bundles", "/settings/system"]) {
        await page.goto(path);
        await setTheme(page, theme);
        await expect(page.locator("main h1").first()).toBeVisible();
        // Settled: no loading skeleton left (pages keep polling, so the network never idles).
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
        await expectAxeClean(page);
        await expectNoHorizontalScroll(page);
      }
    }
  });
});
