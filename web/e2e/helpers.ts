import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Waits until the page is still: finite animations (a popover fading in, a list's first-load
 * stagger) finish, and a short quiet window passes with none running, because data that
 * lands a moment later can start new ones (the stagger waits for its list). */
const settle = (page: Page) =>
  page.evaluate(async () => {
    const finite = () => document.getAnimations().filter((animation) => animation.effect?.getTiming().iterations !== Infinity);
    const deadline = performance.now() + 5000;
    for (;;) {
      await Promise.all(finite().map((animation) => animation.finished.catch(() => undefined)));
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (finite().length === 0 || performance.now() > deadline) return;
    }
  });

async function axeSummary(page: Page) {
  await settle(page);
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).slice(0, 5).join(" | ")}`);
}

/** WCAG 2.2 A/AA through axe, on the whole page as it settles: finite animations (a
 * popover fading in) finish first, so contrast is measured on the real colours. A live
 * demo (the specimen's map) can start a new crossfade while axe runs, so when contrast is
 * all axe found, a finding counts only if a second look, after it settles again, finds it
 * too. Any other rule fails on the first look. */
export async function expectAxeClean(page: Page) {
  let summary = await axeSummary(page);
  if (summary.length && summary.every((line) => line.startsWith("color-contrast "))) {
    await page.waitForTimeout(400);
    const again = new Set(await axeSummary(page));
    summary = summary.filter((line) => again.has(line));
  }
  expect(summary).toEqual([]);
}

export async function setTheme(page: Page, theme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: theme });
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

/** The page never scrolls sideways (wide grids scroll inside their own box). */
export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}
