// Reduced motion: typed text shows its final words at once, with no caret (UI-8).
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TypedText, typingForTests } from "./Typed";

// This file's visitor prefers reduced motion (Motion's own hook, as the app reads it).
vi.mock("motion/react", async (original) => ({ ...(await original<typeof import("motion/react")>()), useReducedMotion: () => true }));

describe("typing under reduced motion", () => {
  it("shows the final text at once, without a caret", () => {
    typingForTests(true);
    render(
      <h1>
        <TypedText text="where to next?" />
      </h1>,
    );
    expect(screen.getByRole("heading", { name: "where to next?" })).toHaveTextContent(/^where to next\?$/);
    expect(screen.queryByTestId("caret")).toBeNull();
    typingForTests(false);
  });
});
