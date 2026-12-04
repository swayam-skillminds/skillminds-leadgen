// Frame times of the run page (UI-3) while a real 648-unit run streams into it: the API and a
// worker on a scratch data dir (start them with `bash e2e/serve.sh`), the demo lead type
// (9 sources x 9 areas x 8 kinds of business, fictional, offline). Every unit's start and
// finish arrives over SSE and lands on the 648-tile map, with the numbers on top.
// Samples every animation frame with a rAF probe from opening the page until the report
// shows, at 1x and 4x CPU throttling (a stand-in for a mid-range laptop).
//   node scripts/measure-run.mjs http://127.0.0.1:8765
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:8765";
const SOURCES = ["maps_demo", "web_demo", "dir_a", "dir_b", "dir_c", "dir_d", "dir_e", "dir_f", "dir_g"];
const AREAS = ["North", "South", "East", "West", "Central", "Harbour", "Hills", "Lakeside", "Old Town"];
const KINDS = ["Bakers", "Florists", "Grocers", "Tailors", "Cobblers", "Potters", "Dyers", "Barbers"];

function config(name) {
  const units = SOURCES.flatMap((source) => AREAS.flatMap((area) => KINDS.map((category) => ({ source, area, category, new: 1, seconds: 20 }))));
  return {
    schema_version: 1,
    name,
    project: name,
    geography: { country: "IN", places: ["Testville"], center: [19.0, 72.8], admin_area: "Testshire" },
    lead_types: { demo_finds: { real_seconds: Number(process.env.REAL_SECONDS ?? 0.05), units } },
  };
}

const browser = await chromium.launch();
const results = [];
for (const throttle of (process.env.THROTTLES ?? "1,4").split(",").map(Number)) {
  for (let round = 0; round < Number(process.env.ROUNDS ?? 2); round += 1) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
    await page.addInitScript(() => {
      localStorage.setItem("fieldbook.welcomed", "yes");
      // UI-6: count the SSE events the page receives (every listener sees the same event, so
      // each MessageEvent is counted once), to report the update rate it keeps up with.
      const w = window;
      w.__sse = [];
      const seen = new WeakSet();
      const add = EventSource.prototype.addEventListener;
      EventSource.prototype.addEventListener = function (type, listener, options) {
        const wrapped = (event) => {
          if (!seen.has(event)) {
            seen.add(event);
            w.__sse.push([performance.now(), type]);
          }
          return typeof listener === "function" ? listener.call(this, event) : listener.handleEvent(event);
        };
        return add.call(this, type, wrapped, options);
      };
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
    const response = await page.request.post(`${base}/api/v1/runs`, { data: { config: config(`Measure ${throttle}x ${round + 1}`) } });
    if (response.status() !== 201) throw new Error(`queueing failed: ${response.status()} ${await response.text()}`);
    const id = (await response.json()).id;
    await page.goto(`${base}/runs/${id}`);
    const map = page.getByRole("region", { name: "This search’s map" });
    await map.getByRole("gridcell").first().waitFor({ timeout: 60_000 });
    await map.scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      const w = window;
      w.__frames = [];
      w.__endAt = null;
      // When the page turns into the report: frames before it are the live stream.
      new MutationObserver((_, observer) => {
        if (document.querySelector('[data-testid="run-workbook"]')) {
          w.__endAt = performance.now();
          observer.disconnect();
        }
      }).observe(document.body, { childList: true, subtree: true });
      let last = performance.now();
      const tick = (now) => {
        w.__frames.push([now, now - last]);
        last = now;
        if (!w.__stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const started = Date.now();
    await page.getByTestId("run-workbook").waitFor({ timeout: 600_000 });
    await page.waitForTimeout(1500); // the celebration and the last tile pops
    const { all, endAt, sse } = await page.evaluate(() => {
      window.__stop = true;
      return { all: window.__frames.slice(1), endAt: window.__endAt, sse: window.__sse };
    });
    // Events per second while live: the mean over the stream, and the busiest one-second window.
    const live = sse.filter(([at]) => at < endAt);
    const span = live.length > 1 ? (live.at(-1)[0] - live[0][0]) / 1000 : 0;
    let peak = 0;
    for (let i = 0, j = 0; i < live.length; i += 1) {
      while (live[i][0] - live[j][0] > 1000) j += 1;
      peak = Math.max(peak, i - j + 1);
    }
    // The live phase (stream into the map), and the switch to the report (+ celebration) after it.
    const frames = all.filter(([at]) => at < endAt - 50).map(([, d]) => d);
    const after = all.filter(([at]) => at >= endAt - 50).map(([, d]) => d);
    const run = await (await page.request.get(`${base}/api/v1/runs/${id}`)).json();
    const units = await (await page.request.get(`${base}/api/v1/runs/${id}/units?limit=1`)).json();
    const sorted = [...frames].sort((a, b) => a - b);
    const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    results.push({
      throttle: `${throttle}x`,
      round: round + 1,
      run: id,
      units: units.total,
      status: run.status,
      watched_s: ((Date.now() - started) / 1000).toFixed(1),
      frames: frames.length,
      p50: pct(0.5).toFixed(1),
      p95: pct(0.95).toFixed(1),
      p99: pct(0.99).toFixed(1),
      longest: sorted.at(-1).toFixed(1),
      over25ms: frames.filter((f) => f > 25).length,
      over33ms: frames.filter((f) => f > 33.4).length,
      sse_events: live.length,
      sse_mean_per_s: span ? (live.length / span).toFixed(1) : "",
      sse_peak_per_s: peak,
      report_longest: Math.max(...after).toFixed(1),
      report_over33: after.filter((f) => f > 33.4).length,
    });
    await page.close();
  }
}
await browser.close();
console.table(results);
