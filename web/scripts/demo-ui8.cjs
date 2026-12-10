"use strict";
// The UI-8 video for docs/ui-8-report.md (the logo entrance, typing, interactions) (ecc:ui-demo method: rehearse, then
// record). Run against a server that serves the build:
//   node scripts/demo-ui8.cjs http://127.0.0.1:8765 --rehearse
//   node scripts/demo-ui8.cjs http://127.0.0.1:8765 ../docs/ui-8/demo.webm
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
      bar.style.cssText = "position:fixed;bottom:0;left:0;right:0;z-index:999998;text-align:center;padding:12px 24px;background:rgba(43,29,20,.86);color:#fff;font:600 17px 'Josefin Sans Variable',system-ui,sans-serif;opacity:0;transition:opacity .3s;pointer-events:none";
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
  let el = locator.first();
  // React Aria hides a switch's or radio's real input inside its label: point at the label
  if (await el.evaluate((node) => node.tagName === "INPUT" && !!node.closest("label")).catch(() => false)) {
    el = el.locator("xpath=ancestor::label[1]");
  }
  if (!(await el.isVisible().catch(() => false))) {
    console.error(`WARNING: "${label}" not visible`);
    return null;
  }
  // the middle of the screen, never the top edge, where the sticky header would cover it
  await el.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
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
  ["/", "Home heading", page.getByRole("heading", { name: /where to next\?/i })],
  ["/projects", "Projects heading", page.getByRole("heading", { level: 1 })],
  ["/specimen#mark", "Replay the entrance", page.getByRole("button", { name: "Replay the entrance" })],
  ["/specimen#motion", "Type it again", page.getByRole("button", { name: "Type it again" })],
  ["/specimen#motion", "Save with a burst", page.getByRole("button", { name: "Save with a burst" })],
];

(async () => {
  const browser = await chromium.launch();
  if (REHEARSAL) {
    const rehearsal = await browser.newContext({ viewport: SIZE });
    await rehearsal.addInitScript(() => localStorage.setItem("fieldbook.welcomed", "yes"));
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
  const context = await browser.newContext({ viewport: SIZE, recordVideo: { dir, size: SIZE }, reducedMotion: "no-preference", colorScheme: "dark" });
  const page = await context.newPage();
  try {
    // 1. A first visit: the mark draws itself in, the headline types its last word.
    await page.goto(BASE + "/welcome", { waitUntil: "domcontentloaded" });
    await overlays(page);
    await say(page, "A first visit: the mark draws itself in, the headline types once");
    await page.waitForTimeout(2600);
    await say(page, "The brief's placeholder types example searches, then erases them");
    await moveTo(page, page.getByLabel("Describe who you’re looking for"), "brief");
    await page.mouse.move(700, 160, { steps: 10 });
    await page.waitForTimeout(5200);
    await say(page, "Hover: the needle turns, then springs back");
    await moveTo(page, page.locator(".fb-mark-link"), "mark");
    await page.waitForTimeout(1000);
    await page.mouse.move(640, 300, { steps: 8 });
    await say(page, "An empty brief shakes once and says what to do");
    await click(page, page.getByRole("button", { name: "Start exploring" }), "Start exploring", 1600);

    // 2. Home: the greeting types, cards lift towards the pointer, links draw their line.
    await page.evaluate(() => localStorage.setItem("fieldbook.welcomed", "yes"));
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await overlays(page);
    await say(page, "Home: the greeting types once a session");
    await page.waitForTimeout(1800);
    const card = page.locator(".lift").first();
    const box = await card.boundingBox().catch(() => null);
    if (box) {
      await say(page, "Cards lift and lean towards a mouse (never on touch)");
      await page.mouse.move(box.x + 20, box.y + 20, { steps: 10 });
      await page.mouse.move(box.x + box.width - 20, box.y + box.height - 20, { steps: 26 });
      await page.waitForTimeout(600);
    }
    await say(page, "Quiet links draw their underline in");
    await page.locator("footer").scrollIntoViewIfNeeded();
    await moveTo(page, page.locator("footer a.link-draw").first(), "footer link");
    await page.waitForTimeout(900);

    // 3. Tabs slide one indicator; navigation keeps the header still.
    await say(page, "Pages change under a header that stays put");
    await click(page, page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Projects" }), "Projects", 1600);
    await overlays(page);
    const project = page.locator("main a[href^='/projects/']").first();
    if (await project.isVisible().catch(() => false)) {
      await click(page, project, "a project", 1800);
      await overlays(page);
      await say(page, "Tabs slide one indicator between them");
      for (const name of ["Every find", "Search history", "Overview"]) await click(page, page.getByRole("tab", { name }), name, 900);
    }

    // 4. The style guide: the logo studies and the feedback kit.
    await page.goto(BASE + "/specimen#mark", { waitUntil: "networkidle" });
    await overlays(page);
    await page.locator("#mark").scrollIntoViewIfNeeded();
    await say(page, "The mark: a compass on one tile of the survey map");
    await click(page, page.getByRole("button", { name: "Replay the entrance" }), "Replay", 1700);
    await say(page, "While a search runs, the needle keeps searching");
    await click(page, page.getByRole("switch", { name: /search is running/ }), "running", 3400);
    await click(page, page.getByRole("switch", { name: /search is running/ }), "running", 800);
    await page.getByRole("button", { name: "Type it again" }).scrollIntoViewIfNeeded();
    await say(page, "Typing with a caret that stops");
    await click(page, page.getByRole("button", { name: "Type it again" }), "Type", 1600);
    await say(page, "A tick that draws itself, and a small burst on success");
    await click(page, page.getByRole("button", { name: "Save with a burst" }), "Save", 1500);
    await say(page, "An invalid field shakes once");
    await click(page, page.getByRole("button", { name: "Make it invalid" }), "Invalid", 1300);
    await say(page, "Segments slide, the switch springs");
    await click(page, page.getByRole("button", { name: "Updated", exact: true }), "Updated", 700);
    await click(page, page.getByRole("button", { name: "New", exact: true }), "New", 700);
    await say(page, "Day: the same room in morning sun");
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await click(page, page.getByRole("radio", { name: "Day" }), "Day", 2200);
    await say(page, "");
    await page.waitForTimeout(600);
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
