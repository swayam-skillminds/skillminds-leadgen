// The phase report's screenshots: the welcome page, Home, the shell, the grid (the 648-tile
// map after a replay) and the style guide, desktop and phone, day and night.
//   node scripts/report-shots.mjs http://127.0.0.1:8765 ../docs/ui-1b
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, devices } from "@playwright/test";

const [base = "http://127.0.0.1:8765", out = "shots"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const VIEWPORTS = { desktop: { viewport: { width: 1440, height: 900 } }, phone: { ...devices["Pixel 7"] } };

for (const [device, options] of Object.entries(VIEWPORTS)) {
  for (const theme of ["light", "dark"]) {
    const name = (what) => join(out, `${what}-${device}-${theme === "dark" ? "night" : "day"}.png`);
    const context = await browser.newContext({ ...options, colorScheme: theme, reducedMotion: "reduce" });
    await context.addInitScript(() => localStorage.setItem("fieldbook.welcomed", "yes"));
    const page = await context.newPage();
    const settle = async () => {
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(900);
    };

    await page.goto(`${base}/welcome`);
    await settle();
    await page.screenshot({ path: name("welcome") });
    if (device === "desktop") await page.screenshot({ path: name("welcome-full"), fullPage: true });

    await page.goto(`${base}/`);
    await settle();
    await page.screenshot({ path: name("home") });
    // The shell: the header with Pip's mood, the bell, sounds and day/night.
    await page.locator("header").first().screenshot({ path: name("shell") });

    await page.goto(`${base}/new?brief=Wedding%20caterers%20in%20Pune&preset=nashik-venues.yaml`);
    await settle();
    await page.screenshot({ path: name("new-search-plan") });

    await page.goto(`${base}/specimen`);
    await settle();
    await page.screenshot({ path: name("style-guide") });
    const plan = page.getByRole("region", { name: "Mumbai event vendors plan" });
    await plan.getByRole("gridcell").first().waitFor();
    await page.getByRole("button", { name: "Replay an invented run" }).click();
    await page.getByTestId("replay-measure").filter({ hasText: "Replayed" }).waitFor({ timeout: 30_000 });
    await page.waitForTimeout(600);
    await page.locator("#mumbai").locator("..").screenshot({ path: name("grid-648") });

    await page.goto(`${base}/nowhere`);
    await settle();
    await page.screenshot({ path: name("404") });
    await context.close();
    console.log(device, theme, "done");
  }
}
await browser.close();
