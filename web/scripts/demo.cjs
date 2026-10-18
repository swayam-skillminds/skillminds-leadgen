"use strict";
// The R-1 walkthrough video for docs/ui-1b-report.md (ecc:ui-demo method: rehearse, then
// record). Run against a server that serves the build:
//   node scripts/demo.cjs http://127.0.0.1:8765 --rehearse
//   node scripts/demo.cjs http://127.0.0.1:8765 ../docs/ui-1b/demo.webm
const { chromium } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const BASE = process.argv[2] || "http://127.0.0.1:8765";
const REHEARSAL = process.argv.includes("--rehearse");
const OUTPUT = process.argv.find((a, i) => i > 2 && !a.startsWith("--")) || "demo.webm";
const SIZE = { width: 1280, height: 720 };

async function overlays(page) {
  await page.evaluate(() => {
    if (!document.getElementById("demo-cursor")) {
      const cursor = document.createElement("div");
      cursor.id = "demo-cursor";
      cursor.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M5 3L19 12L12 13L9 20L5 3Z" fill="white" stroke="black" stroke-width="1.5" stroke-linejoin="round"/></svg>';
      cursor.style.cssText = "position:fixed;z-index:999999;pointer-events:none;width:24px;height:24px;left:640px;top:360px;transition:left .1s,top .1s;filter:drop-shadow(1px 1px 2px rgba(0,0,0,.3))";
      document.body.appendChild(cursor);
      document.addEventListener("mousemove", (e) => {
        cursor.style.left = e.clientX + "px";
        cursor.style.top = e.clientY + "px";
      });
    }
    if (!document.getElementById("demo-subtitle")) {
      const bar = document.createElement("div");
      bar.id = "demo-subtitle";
      bar.style.cssText = "position:fixed;bottom:0;left:0;right:0;z-index:999998;text-align:center;padding:12px 24px;background:rgba(15,21,38,.82);color:#fff;font:600 17px 'Atkinson Hyperlegible Next Variable',system-ui,sans-serif;opacity:0;transition:opacity .3s;pointer-events:none";
      document.body.appendChild(bar);
    }
  });
}

async function say(page, text) {
  await page.evaluate((t) => {
    const bar = document.getElementById("demo-subtitle");
    if (!bar) return;
    bar.textContent = t;
    bar.style.opacity = t ? "1" : "0";
  }, text);
  if (text) await page.waitForTimeout(900);
}

async function moveTo(page, locator, label) {
  const el = locator.first();
  if (!(await el.isVisible().catch(() => false))) {
    console.error(`WARNING: "${label}" not visible`);
    return null;
  }
  await el.scrollIntoViewIfNeeded();
  const box = await el.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 14 });
  await page.waitForTimeout(400);
  return el;
}

async function click(page, locator, label, wait = 1800) {
  const el = await moveTo(page, locator, label);
  if (!el) return false;
  await el.click();
  await page.waitForTimeout(wait);
  return true;
}

async function scrollBy(page, y, wait = 1600) {
  await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: "smooth" }), y);
  await page.waitForTimeout(wait);
}

const STEPS = (page) => [
  ["/welcome", "Brief input", page.getByLabel("Describe who you’re looking for")],
  ["/welcome", "Start exploring", page.getByRole("button", { name: "Start exploring" })],
  ["/new?brief=x", "Nashik preset card", page.getByRole("link", { name: /Nashik/ })],
  ["/", "Home heading", page.getByRole("heading", { name: /where to next\?/i })],
  ["/", "Night switch", page.getByRole("radio", { name: "Night" })],
  ["/specimen", "Replay button", page.getByRole("button", { name: "Replay an invented run" })],
];

(async () => {
  const browser = await chromium.launch();
  if (REHEARSAL) {
    const rehearsal = await browser.newContext({ viewport: SIZE });
    // The recording reaches Home by leaving the tour; a rehearsal reloads, so it says so up front.
    await rehearsal.addInitScript(() => location.pathname === "/" && localStorage.setItem("fieldbook.welcomed", "yes"));
    const page = await rehearsal.newPage();
    let ok = true;
    for (const [route, label, locator] of STEPS(page)) {
      await page.goto(BASE + route, { waitUntil: "networkidle" });
      const visible = await locator.first().isVisible().catch(() => false);
      console.log(`${visible ? "REHEARSAL OK" : "REHEARSAL FAIL"}: ${label} (${route})`);
      ok &&= visible;
    }
    await browser.close();
    process.exit(ok ? 0 : 1);
  }

  const dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "fieldbook-demo-"));
  const context = await browser.newContext({ viewport: SIZE, recordVideo: { dir, size: SIZE }, reducedMotion: "no-preference", colorScheme: "light" });
  const page = await context.newPage();
  try {
    // 1. The front door.
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await overlays(page);
    await say(page, "A first visit lands on the welcome tour");
    await page.waitForTimeout(2200);
    await moveTo(page, page.locator("svg[data-pip]").last(), "Pip");
    await page.waitForTimeout(1200);
    await say(page, "Describe who you’re looking for, and Pip starts thinking");
    const input = await moveTo(page, page.getByLabel("Describe who you’re looking for"), "brief");
    await input.click();
    await input.pressSequentially("Wedding caterers in Pune", { delay: 45 });
    await page.waitForTimeout(1200);

    // 2. The story: the real grid component exploring an example map.
    await say(page, "The story: the real map component, on an example map");
    await scrollBy(page, 720, 1200);
    await scrollBy(page, 560, 4200);
    await say(page, "What Pip can find: stickers that tilt towards the pointer");
    await scrollBy(page, 1050, 1200);
    const sticker = page.locator("li.sticker").nth(1);
    const box = await sticker.boundingBox();
    if (box) {
      await page.mouse.move(box.x + 30, box.y + 30, { steps: 10 });
      await page.mouse.move(box.x + box.width - 30, box.y + box.height - 30, { steps: 24 });
    }
    await page.waitForTimeout(800);

    // 3. The brief goes to New search; a ready-made search opens its real plan.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await page.waitForTimeout(1200);
    await say(page, "Start exploring keeps the brief and offers ready-made searches");
    await click(page, page.getByRole("button", { name: "Start exploring" }), "Start exploring", 1600);
    await overlays(page);
    await say(page, "Each one opens the real plan: POST /estimate, a dry run");
    await click(page, page.getByRole("link", { name: /Nashik/ }), "Nashik card", 2600);
    await scrollBy(page, 260, 1800);

    // 4. Home, the nav pill, and night.
    await say(page, "Home: a greeting, one big New search, your recent searches");
    await click(page, page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Home" }), "Home nav", 2000);
    await overlays(page);
    await say(page, "Day, night or follow the system");
    await click(page, page.getByRole("radio", { name: "Night" }), "Night", 2000);

    // 5. The live map: 648 tiles, a replayed run, the celebration.
    await page.goto(BASE + "/specimen#mumbai", { waitUntil: "networkidle" });
    await overlays(page);
    await say(page, "The Mumbai preset: 648 parts of the map (real plan, invented run)");
    await page.locator("#mumbai").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    await click(page, page.getByRole("button", { name: "Replay an invented run" }), "Replay", 600);
    await say(page, "Tiles pop, pulse while searched, counts roll, Pip explores");
    await page.getByTestId("replay-measure").filter({ hasText: "Replayed" }).waitFor({ timeout: 30000 });
    await say(page, "Done: the stamp lands once and the workbook button glows");
    await page.waitForTimeout(3500);
    await say(page, "");
    await page.waitForTimeout(800);
  } catch (error) {
    console.error("DEMO ERROR:", error.message);
  } finally {
    const video = page.video();
    await context.close();
    if (video) {
      fs.copyFileSync(await video.path(), OUTPUT);
      console.log("Video saved:", OUTPUT);
    }
    await browser.close();
  }
})();
