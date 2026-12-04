// The logo renders in both themes from tokens only, and every token it uses exists in both.
import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { Mark, Wordmark } from "./Mark";
import { PRODUCT_NAME } from "./name";

const css = readFileSync(join(__dirname, "..", "styles", "index.css"), "utf8");
const block = (selector: string) => {
  const start = css.indexOf(selector);
  return css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
};

beforeEach(() => sessionStorage.clear());

describe("the mark", () => {
  it.each(["light", "dark"])("renders in the %s theme from tokens that theme defines", (theme) => {
    const { container } = render(
      <div data-theme={theme}>
        <Wordmark size={30} />
      </div>,
    );
    const svg = container.querySelector("svg.fb-mark")!;
    expect(svg).not.toBeNull();
    expect(svg.querySelector("[data-tile='explored']")).not.toBeNull();
    expect(svg.querySelectorAll(".fb-mark-grid")).toHaveLength(4);
    const used = new Set([...container.innerHTML.matchAll(/var\(--fb-([\w-]+)\)/g)].map((m) => m[1]));
    expect(used.size).toBeGreaterThan(4);
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{6}/i);
    const defined = block(theme === "light" ? '[data-theme="light"]' : '[data-theme="dark"] {');
    for (const name of used) expect(defined, `--fb-${name} in ${theme}`).toMatch(new RegExp(`--fb-${name}:`));
    // Screen readers get the plain name; the binocular "oo" is decoration.
    expect(container.querySelector(".sr-only")?.textContent).toBe(PRODUCT_NAME);
  });

  it("drops the grid lines at favicon size and plays its entrance once per session", () => {
    const small = render(<Mark size={16} />);
    expect(small.container.querySelectorAll(".fb-mark-grid")).toHaveLength(0);
    const first = render(<Mark size={30} motion="entrance" />);
    expect(first.container.querySelector("svg")).toHaveAttribute("data-mark", "intro");
    const again = render(<Mark size={30} motion="entrance" />);
    expect(again.container.querySelector("svg")).toHaveAttribute("data-mark", "still");
    const working = render(<Mark size={30} motion="working" />);
    expect(working.container.querySelector("svg")).toHaveAttribute("data-mark", "working");
  });
});
