// Typing (UI-8): the whole line is in the text from the first paint (screen readers and
// searches read it at once), the rest is typed in, and the caret goes when it is done.
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { typing } from "./tokens";
import { TypedText, typingForTests } from "./Typed";

beforeEach(() => {
  sessionStorage.clear();
  typingForTests(true);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  typingForTests(false);
});

describe("typing", () => {
  it("keeps the whole line in the text and types it in once per session", () => {
    const text = "where to next?";
    const { unmount } = render(
      <h1>
        <TypedText text={text} once="test:greeting" delay={0.1} />
      </h1>,
    );
    const heading = screen.getByRole("heading");
    expect(heading).toHaveTextContent(text);
    expect(screen.getByTestId("caret")).toHaveAttribute("data-waiting");
    act(() => vi.advanceTimersByTime(100 + typing.char * 1000 * 4));
    expect(heading.querySelector(".fb-untyped")?.textContent).toBe(text.slice(5));
    act(() => vi.advanceTimersByTime(typing.char * 1000 * text.length));
    expect(screen.queryByTestId("caret")).toBeNull();
    expect(heading.querySelector(".fb-untyped")).toBeNull();
    unmount();
    // A second mount in the same session shows the text at once.
    render(
      <h1>
        <TypedText text={text} once="test:greeting" />
      </h1>,
    );
    expect(screen.queryByTestId("caret")).toBeNull();
  });
});
