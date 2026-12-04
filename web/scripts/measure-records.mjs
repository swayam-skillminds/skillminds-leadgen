// UI-6 §4: a 10,000-record table. Seeds one search of the demo lead type that writes about
// 10,000 fictional finds (or reuses RUN=id), then measures the API's pages (GET
// /runs/{id}/records: cold, warm, sorted, deep page, filtered) and the page in the browser:
// time to the first rows, to a re-sort, to the next page and to a deep page from the URL, with
// a rAF probe for frame times throughout. Run against e2e/serve.sh:
//   node scripts/measure-records.mjs http://127.0.0.1:8765
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:8765";
const SOURCES = ["maps_demo", "web_demo", "dir_a", "dir_b"];
const AREAS = ["North", "South", "East", "West", "Central", "Harbour", "Hills", "Lakeside", "Old Town"];
const KINDS = ["Bakers", "Florists", "Grocers", "Tailors", "Cobblers", "Potters", "Dyers", "Barbers"];
// 4 x 9 x 8 = 288 units x 48 = 13,824 written; the identity rules merge some of the fictional
// names (as they would real ones), which leaves just over 10,000 finds.
const PER_UNIT = Number(process.env.PER_UNIT ?? 48);

const api = (path) => fetch(`${base}/api/v1${path}`);
const timed = async (path) => {
  const t0 = performance.now();
  const response = await api(path);
  const body = await response.json();
  return { ms: performance.now() - t0, body, status: response.status };
};

let id = Number(process.env.RUN ?? 0);
if (!id) {
  const name = `Ten thousand finds ${Date.now()}`;
  const units = SOURCES.flatMap((source) => AREAS.flatMap((area) => KINDS.map((category) => ({ source, area, category, new: PER_UNIT, seconds: 20 }))));
  const config = {
    schema_version: 1, name, project: name,
    geography: { country: "IN", places: ["Testville"], center: [19.0, 72.8], admin_area: "Testshire" },
    lead_types: { demo_finds: { real_seconds: 0.001, units } },
  };
  const queued = await fetch(`${base}/api/v1/runs`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ config }) });
  if (queued.status !== 201) throw new Error(`queueing failed: ${queued.status} ${await queued.text()}`);
  id = (await queued.json()).id;
  const t0 = Date.now();
  for (;;) {
    const run = await (await api(`/runs/${id}`)).json();
    if (["completed", "failed", "cancelled"].includes(run.status)) {
      console.log(`seed run ${id} ${run.status} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      break;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
}

const total = (await (await api(`/runs/${id}/records?limit=1`)).json()).total;
const lastPage = Math.ceil(total / 50);
console.log(`run ${id}: ${total} records`);
const apiRows = [];
for (const [label, path] of [
  ["first page, cold", `/runs/${id}/records?limit=50`],
  ["first page, warm", `/runs/${id}/records?limit=50`],
  ["sorted by name", `/runs/${id}/records?limit=50&sort=name`],
  ["sorted by score, descending", `/runs/${id}/records?limit=50&sort=-score`],
  ["last page", `/runs/${id}/records?limit=50&offset=${Math.floor((total - 1) / 50) * 50}`],
  ["search q=bakers", `/runs/${id}/records?limit=50&q=bakers`],
  ["overview", `/runs/${id}/overview`],
]) {
  const { ms, body, status } = await timed(path);
  apiRows.push({ request: label, status, ms: ms.toFixed(0), total: body.total ?? body.totals?.records ?? "", items: body.items?.length ?? "" });
}
console.table(apiRows);

const browser = await chromium.launch();
const uiRows = [];
for (const throttle of [1, 4]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(() => {
    localStorage.setItem("fieldbook.welcomed", "yes");
    const w = window;
    w.__frames = [];
    let last = performance.now();
    const tick = (now) => {
      w.__frames.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
  const rows = page.getByTestId("records-table").getByRole("rowheader");
  const step = async (label, action, until) => {
    const t0 = Date.now();
    await action();
    await until();
    uiRows.push({ cpu: `${throttle}x`, step: label, ms: Date.now() - t0 });
  };
  await step("open, first rows", () => page.goto(`${base}/runs/${id}/records`), () => rows.first().waitFor());
  const firstName = await rows.first().textContent();
  await step("sort by name", () => page.getByRole("columnheader", { name: /^Name/ }).click(), async () => {
    await page.waitForFunction((before) => document.querySelector('[data-testid="records-table"] [role="rowheader"]')?.textContent !== before, firstName);
  });
  const sorted = await rows.first().textContent();
  await step("next page", () => page.getByRole("button", { name: "Next" }).first().click(), async () => {
    await page.waitForFunction((before) => document.querySelector('[data-testid="records-table"] [role="rowheader"]')?.textContent !== before, sorted);
  });
  await step(`last page (${lastPage}) from the URL`, () => page.goto(`${base}/runs/${id}/records?page=${lastPage}`), () => rows.first().waitFor());
  await step("scroll the page", () => page.mouse.wheel(0, 4000), () => page.waitForTimeout(800));
  const frames = await page.evaluate(() => window.__frames.slice(2));
  const sortedFrames = [...frames].sort((a, b) => a - b);
  const pct = (p) => sortedFrames[Math.min(sortedFrames.length - 1, Math.floor(sortedFrames.length * p))].toFixed(1);
  uiRows.push({ cpu: `${throttle}x`, step: `frames: ${frames.length}, p50 ${pct(0.5)} ms, p95 ${pct(0.95)} ms, longest ${sortedFrames.at(-1).toFixed(0)} ms`, ms: "" });
  await page.close();
}
await browser.close();
console.table(uiRows);
