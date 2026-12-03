// Screenshots of the UI for the phase reports: every route, desktop and phone, light and
// night. Run against a server that serves the build (e2e/serve.sh, or any running API):
//   node scripts/screenshots.mjs http://127.0.0.1:8765 ../docs/ui-1b [route ...]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, devices } from "@playwright/test";

const [base = "http://127.0.0.1:8765", out = "screenshots", ...only] = process.argv.slice(2);
const ROUTES = only.length
  ? only
  : ["/welcome", "/", "/specimen", "/somewhere-lost"];
const VIEWPORTS = [
  { name: "desktop", options: { viewport: { width: 1440, height: 900 } } },
  { name: "phone", options: { ...devices["Pixel 7"] } },
];

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const { name, options } of VIEWPORTS) {
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({ ...options, colorScheme: theme, reducedMotion: "reduce" });
    // "/" is Home for someone who has seen the tour; /welcome is the tour itself.
    await context.addInitScript(() => localStorage.setItem("fieldbook.welcomed", "yes"));
    const page = await context.newPage();
    for (const route of ROUTES) {
      // A live run keeps an event stream open, so the network never idles: wait for the
      // page's own loading skeletons (aria-busy) to go instead.
      await page.goto(base + route, { waitUntil: "load" });
      await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15_000 }).catch(() => {});
      await page.waitForTimeout(1200);
      const slug = route === "/" ? "home" : route.replace(/^\//, "").replace(/\W+/g, "-");
      const file = join(out, `${slug}-${name}-${theme === "dark" ? "night" : "light"}.png`);
      await page.screenshot({ path: file, fullPage: route !== "/specimen" || name === "desktop" });
      console.log(file);
    }
    await context.close();
  }
}
await browser.close();
