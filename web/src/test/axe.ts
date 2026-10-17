import axe from "axe-core";

/** axe on a rendered DOM (jsdom: no layout, so colour contrast is checked in Playwright). */
export async function axeViolations(root: Element = document.body) {
  const result = await axe.run(root, { rules: { "color-contrast": { enabled: false } } });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}
