import { describe, expect, it } from "vitest";
import { currentZoneName, DEFAULT_PLAN, describeCron, describePlan, fromCron, timezones, toCron, type Plan } from "./cron";

const plan = (over: Partial<Plan>): Plan => ({ ...DEFAULT_PLAN, ...over });

describe("the schedule builder's cron", () => {
  it("writes each plain-language plan as a cron (0 = Sunday)", () => {
    expect(toCron(plan({ frequency: "daily", time: "06:30" }))).toBe("30 6 * * *");
    expect(toCron(plan({ frequency: "weekdays", time: "09:05" }))).toBe("5 9 * * 1-5");
    expect(toCron(plan({ frequency: "weekly", time: "06:00", days: [4, 1, 1] }))).toBe("0 6 * * 1,4");
    expect(toCron(plan({ frequency: "monthly", time: "23:59", dayOfMonth: 28 }))).toBe("59 23 28 * *");
  });

  it("has no cron for an unfinished plan", () => {
    expect(toCron(plan({ frequency: "weekly", days: [] }))).toBeNull();
    expect(toCron(plan({ time: "25:00" }))).toBeNull();
    expect(toCron(plan({ frequency: "monthly", dayOfMonth: 31 }))).toBeNull();
  });

  it("reads back what it wrote, and the shortcuts", () => {
    for (const p of [plan({ frequency: "daily", time: "06:30" }), plan({ frequency: "weekdays" }), plan({ frequency: "weekly", days: [0, 3] }), plan({ frequency: "monthly", dayOfMonth: 15 })]) {
      const cron = toCron(p) as string;
      expect(toCron(fromCron(cron) as Plan)).toBe(cron);
    }
    expect(fromCron("@weekly")).toMatchObject({ frequency: "weekly", days: [0], time: "00:00" });
    expect(fromCron("0 6 * * 7")).toMatchObject({ frequency: "weekly", days: [0] });
  });

  it("leaves what the builder can't show to the Config view", () => {
    expect(fromCron("*/15 * * * *")).toBeNull();
    expect(fromCron("0 6,18 * * *")).toBeNull();
    expect(fromCron("0 6 * 1 *")).toBeNull();
    expect(fromCron("not a cron")).toBeNull();
    expect(describeCron("*/15 * * * *")).toBe("Cron: */15 * * * *");
  });

  it("says a plan in words", () => {
    expect(describePlan(plan({ frequency: "weekly", days: [4, 1], time: "06:30" }))).toBe("Every Monday and Thursday at 06:30");
    expect(describePlan(plan({ frequency: "monthly", dayOfMonth: 2, time: "07:00" }))).toBe("On the 2nd of every month at 07:00");
    expect(describeCron("30 6 * * 1-5")).toBe("Every weekday (Monday to Friday) at 06:30");
  });
});

describe("timezones", () => {
  it("lists zones under their current names, the viewer's own first, UTC always", () => {
    const zones = timezones();
    expect(zones[0]).toBe(currentZoneName(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"));
    expect(zones).toContain("UTC");
    expect(zones).not.toContain("Asia/Calcutta");
    expect(currentZoneName("Asia/Calcutta")).toBe("Asia/Kolkata");
    expect(currentZoneName("Europe/Paris")).toBe("Europe/Paris");
  });
});
