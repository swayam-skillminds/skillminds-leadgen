// UI-6 acceptance: a keyboard pass over every route. From the top of each page, Tab forwards
// until focus comes back round (or 120 stops), recording every stop: what it is, whether a
// focus indicator is drawn (outline or ring), whether it is on screen, and Shift+Tab steps
// back to the previous stop (no traps). Run against e2e/serve.sh with some data in it:
//   node scripts/keyboard-pass.mjs http://127.0.0.1:8765 ROUTE...
import { chromium } from "@playwright/test";

const [base, ...routes] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
await page.addInitScript(() => localStorage.setItem("fieldbook.welcomed", "yes"));
const rows = [];
let failures = 0;
for (const route of routes) {
  await page.goto(base + route);
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(500);
  const stops = [];
  const unmarked = [];
  for (let i = 0; i < 120; i += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const style = getComputedStyle(el);
      // A drawn outline on the element or on a ::after stretched over its card. (Box shadows
      // don't count: Tailwind leaves transparent ones on most elements.)
      const after = getComputedStyle(el, "::after");
      const drawn = (s) => s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0;
      const ring = drawn(style) || (after.content !== "none" && drawn(after));
      // React Aria draws some rings on a wrapper (data-focus-visible on the parent group).
      const wrapped = el.closest("[data-focus-visible]") !== null;
      const r = el.getBoundingClientRect();
      const label = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("name") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
      return { key: `${el.tagName}:${label}:${Math.round(r.x)}:${Math.round(r.y + scrollY)}`, label, marked: ring || wrapped, visible: r.width > 0 && r.height > 0 };
    });
    if (!stop) break;
    if (stops.length && stop.key === stops[0].key) break; // back round to the start
    stops.push(stop);
    if (!stop.marked && stop.visible) unmarked.push(stop.label);
  }
  // No trap: from the top, Tab three times then Shift+Tab once lands on the second stop.
  let backOk = true;
  if (stops.length > 3) {
    await page.goto(base + route);
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(500);
    for (let i = 0; i < 3; i += 1) await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    const back = await page.evaluate(() => (document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent || document.activeElement?.getAttribute("name") || document.activeElement?.tagName || "").trim().replace(/\s+/g, " ").slice(0, 40));
    backOk = back === stops[1].label;
  }
  if (unmarked.length || !backOk) failures += 1;
  rows.push({ route, stops: stops.length, unmarked: unmarked.slice(0, 4).join(" | ") || "none", shift_tab_back: backOk ? "ok" : "NO" });
}
await browser.close();
console.table(rows);
process.exitCode = failures ? 1 : 0;
