// Frame times of the 648-tile Mumbai map while a whole run replays (1,296 events through the
// real reducer and grid, with every tile animation on). Samples every animation frame with a
// rAF probe, at 1x and at 4x CPU throttling (a stand-in for a mid-range laptop).
//   node scripts/measure-grid.mjs http://127.0.0.1:8765
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:8765";
const browser = await chromium.launch();
const results = [];
for (const throttle of (process.env.THROTTLES ?? "1,4").split(",").map(Number)) {
  for (let round = 0; round < Number(process.env.ROUNDS ?? 3); round += 1) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
    await page.goto(`${base}/specimen${process.env.QUERY ?? ""}`, { waitUntil: "networkidle" });
    const plan = page.getByRole("region", { name: "Mumbai event vendors plan" });
    await plan.getByRole("gridcell").first().waitFor();
    await plan.scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      const w = window;
      w.__frames = [];
      let last = performance.now();
      const tick = (now) => {
        w.__frames.push(now - last);
        last = now;
        if (!w.__stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.getByRole("button", { name: "Replay an invented run" }).click();
    await page.getByTestId("replay-measure").filter({ hasText: "Replayed" }).waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500); // the celebration and the last tile pops
    const frames = await page.evaluate(() => {
      window.__stop = true;
      return window.__frames.slice(1);
    });
    const sorted = [...frames].sort((a, b) => a - b);
    const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    results.push({
      throttle: `${throttle}x`,
      round: round + 1,
      frames: frames.length,
      p50: pct(0.5).toFixed(1),
      p95: pct(0.95).toFixed(1),
      longest: sorted.at(-1).toFixed(1),
      over25ms: frames.filter((f) => f > 25).length,
      over33ms: frames.filter((f) => f > 33.4).length,
      replay: (await page.getByTestId("replay-measure").textContent())?.replace("Measured in this browser.", "").trim(),
    });
    await page.close();
  }
}
await browser.close();
console.table(results.map(({ replay, ...row }) => row));
for (const row of results) console.log(row.throttle, row.round, row.replay);
