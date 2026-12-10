import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** WCAG 2.2 A/AA through axe, on the whole page once it has settled: finite animations (a
 * popover fading in, a list's first-load stagger) finish first, so contrast is measured on
 * the real colours. Data that lands a moment later can start new ones (the stagger waits
 * for its list), so it waits until a short quiet window passes with none running. */
export async function expectAxeClean(page: Page) {
  await page.evaluate(async () => {
    const finite = () => document.getAnimations().filter((animation) => animation.effect?.getTiming().iterations !== Infinity);
    const deadline = performance.now() + 5000;
    for (;;) {
      await Promise.all(finite().map((animation) => animation.finished.catch(() => undefined)));
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (finite().length === 0 || performance.now() > deadline) return;
    }
  });
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const summary = result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).slice(0, 5).join(" | ")}`);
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
