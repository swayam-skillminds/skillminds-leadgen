// Repo-wide rules for the UI's source (UI-REDESIGN-PROMPT A.4 and section 2; UI-BUILD-PROMPT A.3):
// tokens only, one product name, no em-dashes, AA contrast for every token pair in both themes.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "./lib/contrast";

const ROOT = join(__dirname);
const EM_DASH = String.fromCharCode(0x2014);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "fixtures" ? [] : files(path);
    return /\.(tsx?|css|html)$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

const sources = [...files(ROOT), join(ROOT, "..", "index.html")];

describe("conventions", () => {
  it("has no em-dashes in UI copy", () => {
    const offenders = sources.filter((path) => readFileSync(path, "utf8").includes(EM_DASH));
    expect(offenders.map((path) => relative(ROOT, path))).toEqual([]);
  });

  it("names the product in one constant only", () => {
    const offenders = sources.filter(
      (path) => !path.endsWith(join("brand", "name.ts")) && !path.endsWith(".test.ts") && /Fieldbook/.test(readFileSync(path, "utf8")),
    );
    expect(offenders.map((path) => relative(ROOT, path))).toEqual([]);
  });

  it("never cancels its own focus ring (outline-none beside a focus-visible outline)", () => {
    // UI-6: in Tailwind v4, outline-none sets --tw-outline-style: none, which a later
    // focus-visible:outline-2 on the same element inherits, so the ring is never drawn.
    const ring = /(?:^|\s)(?:focus-visible|data-\[focus-visible\]):outline-\d/;
    const offenders = sources.flatMap((path) =>
      /\.tsx$/.test(path)
        ? [...readFileSync(path, "utf8").matchAll(/className=\{?[`"]([^`"]*)[`"]/g)]
            .map((m) => m[1])
            .filter((cls) => /(?:^|\s)outline-none(?:\s|$)/.test(cls) && ring.test(cls))
            .map((cls) => `${path}: ${cls.slice(0, 80)}`)
        : [],
    );
    expect(offenders).toEqual([]);
  });

  it("never lets hover repaint a selected button under its light-on-navy text", () => {
    // UI-6: data-[hovered]:bg-… is emitted after aria-pressed: / data-[selected]:bg-navy, so a
    // pressed button under the mouse kept its on-navy text on a pale fill (1.19:1). The hover
    // fill must be guarded with not-aria-pressed: / not-data-[selected]:.
    const offenders = sources.flatMap((path) =>
      /\.tsx$/.test(path)
        ? [...readFileSync(path, "utf8").matchAll(/className=\{?[`"]([^`"]*)[`"]/g)]
            .map((m) => m[1])
            .filter((cls) => /(?:^|\s)data-\[hovered\]:bg-/.test(cls) && /(?:aria-pressed|data-\[selected\]):text-on-navy/.test(cls))
            .map((cls) => `${path}: ${cls.slice(0, 80)}`)
        : [],
    );
    expect(offenders).toEqual([]);
  });

  it("uses no colour outside the tokens (no hex colours in components)", () => {
    const offenders = sources.filter((path) => /\.tsx$/.test(path) && /#[0-9a-fA-F]{3,8}\b/.test(readFileSync(path, "utf8")));
    expect(offenders.map((path) => relative(ROOT, path))).toEqual([]);
  });
});

describe("tokens meet WCAG 2.2 AA", () => {
  const css = readFileSync(join(ROOT, "styles", "index.css"), "utf8");
  const block = (selector: string) => {
    const start = css.indexOf(selector);
    const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
    return Object.fromEntries([...body.matchAll(/--fb-([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
  };
  const light = block('[data-theme="light"]');
  const dark = { ...light, ...block('[data-theme="dark"] {') };
  const ACCENTS = ["tangerine", "mint", "sky", "sunflower"];

  it("defines every light colour token for night too", () => {
    const night = block('[data-theme="dark"] {');
    expect(Object.keys(light).filter((name) => !(name in night))).toEqual([]);
  });

  it.each([
    ["day", light],
    ["night", dark],
  ])("%s: text 4.5:1, controls and focus 3:1", (_, t) => {
    // "sun" is the strongest point of the one light source (body::before): text sits on it.
    for (const ground of ["paper", "paper-2", "surface", "sun"]) {
      expect(contrast(t.ink, t[ground])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["ink-2"], t[ground])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.navy, t[ground])).toBeGreaterThanOrEqual(3);
      expect(contrast(t["rule-strong"], t[ground])).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(t["on-navy"], t.navy)).toBeGreaterThanOrEqual(4.5);
    for (const level of ["low", "mid", "high"]) expect(contrast(t["on-score"], t[`score-${level}`])).toBeGreaterThanOrEqual(4.5);
    for (const accent of ACCENTS) {
      // Bright accents are fills with ink on them; text in an accent hue uses -deep.
      expect(contrast(t["on-accent"], t[accent])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t[`${accent}-deep`], t.paper)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t[`${accent}-deep`], t[`${accent}-soft`])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.ink, t[`${accent}-soft`])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t[`${accent}-deep`], t.sun)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps one warm interaction colour and the workbook's score meaning", () => {
    // UI-8 (Amber Walnut Morning): the interaction colour was pinned to the workbook's navy
    // #1f3864. A cold navy on oat parchment fought the morning palette, so the role (still
    // the `navy` token) is now burnt amber by day and glowing amber at night. The workbook
    // keeps its own navy header: it is an export read in Excel, and its score fills (below)
    // are what the app and the book share.
    expect(light.navy).toBe("#8a4b12");
    expect(dark.navy).toBe("#f2b24c");
    for (const t of [light, dark]) {
      const [r, , b] = [1, 3, 5].map((i) => parseInt(t.navy.slice(i, i + 2), 16));
      expect(r).toBeGreaterThan(b); // amber, never the purple or indigo default
    }
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    for (const t of [light, dark]) {
      const [lr, lg] = rgb(t["score-low"]);
      const [mr, mg, mb] = rgb(t["score-mid"]);
      const [hr, hg] = rgb(t["score-high"]);
      expect(lr).toBeGreaterThan(lg); // low reads red
      expect(Math.min(mr, mg)).toBeGreaterThan(mb); // mid reads amber
      expect(hg).toBeGreaterThan(hr); // high reads green
    }
  });
});
