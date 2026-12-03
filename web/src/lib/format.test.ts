import { describe, expect, it } from "vitest";
import { formatDateTimeIn } from "./format";

describe("formatDateTimeIn", () => {
  it("says the moment in the given timezone, with the zone named", () => {
    // 01:00 UTC is 06:30 in India (UTC+5:30): a schedule's own time, not the viewer's.
    const text = formatDateTimeIn("2026-12-04T01:00:00Z", "Asia/Kolkata");
    expect(text).not.toBe("");
    expect(text).toMatch(/6:30/);
    expect(text).toMatch(/2026/);
    expect(text).toMatch(/GMT\+5:30|IST/);
  });

  it("is empty for a missing or unknown zone, never an exception", () => {
    expect(formatDateTimeIn("2026-12-04T01:00:00Z", null)).toBe("");
    expect(formatDateTimeIn("2026-12-04T01:00:00Z", "Not/AZone")).toBe("");
    expect(formatDateTimeIn("not a date", "UTC")).toBe("");
  });
});
