// The schedule builder's plain-language choices, written as a cron and read back (UI-5 §3).
// This only turns a form into the document's text and back, like Form and Config in New
// search: the API checks the cron and says when it fires (POST /schedules/preview).
export type Frequency = "daily" | "weekdays" | "weekly" | "monthly";

export interface Plan {
  frequency: Frequency;
  /** "HH:MM", 24-hour, in the schedule's timezone. */
  time: string;
  /** Weekly: days of the week, 0 = Sunday (cron's numbering). */
  days: number[];
  /** Monthly: the day of the month, 1 to 28 (every month has it). */
  dayOfMonth: number;
}

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const DEFAULT_PLAN: Plan = {
  frequency: "weekly",
  time: "06:00",
  days: [1],
  dayOfMonth: 1,
};

const pad = (n: number) => String(n).padStart(2, "0");

function clock(time: string): [number, number] | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const [hour, minute] = [Number(match[1]), Number(match[2])];
  return hour <= 23 && minute <= 59 ? [hour, minute] : null;
}

/** The cron for a plan, or null when the plan isn't complete (no time, no day). */
export function toCron(plan: Plan): string | null {
  const at = clock(plan.time);
  if (!at) return null;
  const [hour, minute] = at;
  switch (plan.frequency) {
    case "daily":
      return `${minute} ${hour} * * *`;
    case "weekdays":
      return `${minute} ${hour} * * 1-5`;
    case "weekly": {
      const days = [...new Set(plan.days)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
      return days.length ? `${minute} ${hour} * * ${days.join(",")}` : null;
    }
    case "monthly":
      return plan.dayOfMonth >= 1 && plan.dayOfMonth <= 28 ? `${minute} ${hour} ${plan.dayOfMonth} * *` : null;
  }
}

const SHORTCUTS: Record<string, string> = {
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@weekly": "0 0 * * 0",
  "@monthly": "0 0 1 * *",
};

/** The plan a cron says, when it is one the builder can show; null for anything else
 * (steps, ranges, several hours): those stay in the Config view. */
export function fromCron(cron: string): Plan | null {
  const text = SHORTCUTS[cron.trim().toLowerCase()] ?? cron.trim();
  const parts = text.split(/\s+/);
  if (parts.length !== 5) return null;
  const [minute, hour, dom, month, dow] = parts;
  if (!/^\d{1,2}$/.test(minute) || !/^\d{1,2}$/.test(hour) || month !== "*") return null;
  const time = `${pad(Number(hour))}:${pad(Number(minute))}`;
  if (!clock(time)) return null;
  const base = { ...DEFAULT_PLAN, time };
  if (dom === "*" && dow === "*") return { ...base, frequency: "daily" };
  if (dom === "*" && dow === "1-5") return { ...base, frequency: "weekdays" };
  if (dom === "*" && /^[0-7](,[0-7])*$/.test(dow)) {
    const days = [...new Set(dow.split(",").map((d) => Number(d) % 7))].sort((a, b) => a - b);
    return { ...base, frequency: "weekly", days };
  }
  if (dow === "*" && /^\d{1,2}$/.test(dom) && Number(dom) >= 1 && Number(dom) <= 28) {
    return { ...base, frequency: "monthly", dayOfMonth: Number(dom) };
  }
  return null;
}

function listWords(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function ordinal(n: number): string {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${tail}`;
}

/** The plan in words: "Every Monday and Thursday at 06:30". */
export function describePlan(plan: Plan): string {
  const at = ` at ${plan.time}`;
  switch (plan.frequency) {
    case "daily":
      return `Every day${at}`;
    case "weekdays":
      return `Every weekday (Monday to Friday)${at}`;
    case "weekly":
      return `Every ${listWords([...plan.days].sort((a, b) => a - b).map((d) => DAY_NAMES[d]))}${at}`;
    case "monthly":
      return `On the ${ordinal(plan.dayOfMonth)} of every month${at}`;
  }
}

/** A stored cron in words where the builder can read it, else the cron itself. */
export function describeCron(cron: string): string {
  const plan = fromCron(cron);
  return plan ? describePlan(plan) : `Cron: ${cron}`;
}

// Browsers still list some zones by their old names (Chromium: Asia/Calcutta); people and the
// IANA database now use the new ones, and the API takes either.
const RENAMED: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Europe/Kiev": "Europe/Kyiv",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "Atlantic/Faeroe": "Atlantic/Faroe",
};

/** A timezone under its current IANA name. */
export function currentZoneName(zone: string): string {
  return RENAMED[zone] ?? zone;
}

/** Every IANA timezone the browser knows, under current names, the viewer's own first. */
export function timezones(): string[] {
  const own = currentZoneName(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  let all: string[];
  try {
    all = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  } catch {
    all = [];
  }
  return [...new Set([own, "UTC", ...all.map(currentZoneName)])];
}
