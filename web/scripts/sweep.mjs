// The UI-6 verification sweep (ui-verification): for each route, at a phone or desktop size and
// in day or night, record sideways overflow, hit targets under 24 x 24 CSS px (WCAG 2.5.8) and a
// full-page screenshot. Run against a server that serves the build (e2e/serve.sh):
//   node scripts/sweep.mjs http://127.0.0.1:8765 OUT_DIR phone|desktop light|dark ROUTE...
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, devices } from "@playwright/test";

const [base, out, size = "phone", theme = "light", ...routes] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const options = size === "phone" ? devices["Pixel 7"] : { viewport: { width: 1440, height: 900 } };
const context = await browser.newContext({ ...options, colorScheme: theme, reducedMotion: "reduce" });
await context.addInitScript(() => localStorage.setItem("fieldbook.welcomed", "yes"));
const page = await context.newPage();
let problems = 0;
for (const route of routes) {
  await page.goto(base + route, { waitUntil: "load" });
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(1000);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  // Inline links in running text are exempt from 2.5.8; everything else gets 24 x 24.
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("a, button, input, select, textarea, [role=radio], [role=switch], [role=checkbox], [role=tab], [role=gridcell][tabindex]")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        if (!r.width || !r.height || style.visibility === "hidden" || el.closest("[aria-hidden=true]")) return false;
        // Visually hidden until focused (the skip link), or a hidden native input inside a
        // larger label (React Aria's radios and checkboxes): the label is the target.
        if (r.width <= 1 && r.height <= 1) return false;
        if (el.tagName === "INPUT" && (el.closest("label")?.getBoundingClientRect().height ?? 0) >= 24) return false;
        // A link stretched over its whole card (::after, inset 0) is as big as the card.
        if (getComputedStyle(el, "::after").position === "absolute" && getComputedStyle(el, "::after").content !== "none") return false;
        if (el.tagName === "A" && style.display === "inline" && el.parentElement && /^(P|LI|SPAN|TD|DD)$/.test(el.parentElement.tagName)) return false;
        return r.width < 24 || r.height < 24;
      })
      .map((el) => {
        const r = el.getBoundingClientRect();
        return `${(el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 32)} ${Math.round(r.width)}x${Math.round(r.height)}`;
      }),
  );
  const slug = route === "/" ? "home" : route.replace(/^\//, "").replace(/\W+/g, "-");
  await page.screenshot({ path: join(out, `${slug}-${size}-${theme === "dark" ? "night" : "light"}.png`), fullPage: process.env.FULL !== "0" });
  if (overflow > 0 || small.length) problems += 1;
  console.log(`${route}: overflow ${overflow}px; small targets ${small.length ? small.slice(0, 10).join(" | ") : "none"}`);
}
await browser.close();
process.exitCode = problems ? 1 : 0;
