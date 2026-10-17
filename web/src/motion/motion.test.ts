// The CSS custom properties (per-tile animations) and the TS tokens (Motion) are one system.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { duration, ease, stagger } from "./tokens";

const css = readFileSync(join(__dirname, "..", "styles", "index.css"), "utf8");
const prop = (name: string) => css.match(new RegExp(`--fb-${name}:\\s*([^;]+);`))?.[1].trim();

describe("motion tokens", () => {
  it.each(Object.entries(duration))("duration %s matches the CSS", (name, seconds) => {
    expect(prop(`dur-${name}`)).toBe(`${Math.round(seconds * 1000)}ms`);
  });

  it.each(Object.entries(ease))("ease %s matches the CSS", (name, curve) => {
    expect(prop(`ease-${name}`)).toBe(`cubic-bezier(${curve.join(", ")})`);
  });

  it("keeps UI transitions between 150 and 400 ms (story beats aside)", () => {
    expect(duration.fast).toBeGreaterThanOrEqual(0.15);
    expect(duration.slow).toBeLessThanOrEqual(0.4);
  });

  it("caps a stagger at 300 ms in all", () => {
    expect(stagger(5)).toBe(0.04);
    expect(stagger(30) * 30).toBeLessThanOrEqual(0.3 + 1e-9);
  });
});
