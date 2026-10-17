import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { soundEnabled } from "../lib/sound";
import { shouldCelebrate } from "./Celebration";
import { Odometer } from "./Odometer";

beforeEach(() => localStorage.clear());

describe("the celebration", () => {
  it("fires once per run, never again on reload", () => {
    expect(shouldCelebrate(42)).toBe(true);
    expect(shouldCelebrate(42)).toBe(false);
    expect(shouldCelebrate(43)).toBe(true);
  });

  it("keeps sounds off until the viewer switches them on", () => {
    expect(soundEnabled()).toBe(false);
  });
});

describe("the odometer", () => {
  it("shows the plain value and rolls only the digits that changed", () => {
    const { rerender } = render(<Odometer value={129} />);
    expect(screen.getByRole("img", { name: "129" })).toBeInTheDocument();
    expect(document.querySelectorAll(".fb-roll")).toHaveLength(0);
    rerender(<Odometer value={137} />);
    expect(screen.getByRole("img", { name: "137" })).toBeInTheDocument();
    // 1 stays; 3 and 7 roll in.
    expect([...document.querySelectorAll(".fb-roll")].map((el) => el.textContent)).toEqual(["3", "7"]);
  });
});
