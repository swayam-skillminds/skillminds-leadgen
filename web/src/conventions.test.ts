// Repo-wide rules for the UI's source (UI-BUILD-PROMPT A.3, A.4).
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

  it.each([
    ["light", light],
    ["dark", dark],
  ])("%s: text 4.5:1, controls and focus 3:1", (_, t) => {
    expect(contrast(t.ink, t.paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["ink-2"], t.paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["ink-2"], t["paper-2"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["on-navy"], t.navy)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.navy, t.paper)).toBeGreaterThanOrEqual(3);
    expect(contrast(t["rule-strong"], t.paper)).toBeGreaterThanOrEqual(3);
    for (const level of ["low", "mid", "high"]) expect(contrast(t["on-score"], t[`score-${level}`])).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the agreed light tokens (A.4)", () => {
    expect(light).toMatchObject({
      ink: "#1c2430", paper: "#fafbfc", rule: "#d6dce4", navy: "#1f3864",
      "score-low": "#f8c9c4", "score-mid": "#fff0c2", "score-high": "#c6e7c8",
    });
  });
});
