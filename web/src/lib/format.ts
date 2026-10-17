// Display formatting only. Times are shown in the viewer's timezone (A.8).
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTime.format(date);
}

/** snake_case source names as words until the catalog carries display labels. */
const WORDS: Record<string, string> = { serp: "search", linkedin: "LinkedIn", hn: "HN", ted: "TED", gem: "GeM", cppp: "CPPP", sam: "SAM" };

export function sourceLabel(name: string): string {
  if (name === "google_maps") return "Google Maps";
  if (name === "google_search") return "Google Search";
  return name
    .split("_")
    .map((word) => WORDS[word] ?? word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** "about 25 min", "about 13 h 20 min": an estimate's duration, as the API gives it in seconds. */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "";
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

const regions = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["en"], { type: "region" }) : null;

/** "IN" -> "India" (a country code as people say it). */
export function countryName(code: string | null | undefined): string {
  if (!code) return "";
  try {
    return regions?.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

/** The midpoint separator, with thin spaces either side (typography: punct-midpoints). */
export const MIDPOINT = "\u2009·\u2009";
