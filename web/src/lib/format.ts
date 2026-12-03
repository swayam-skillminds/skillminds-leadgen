// Display formatting only. Times are shown in the viewer's timezone (A.8).
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTime.format(date);
}

const dateOnly = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** A day in the viewer's timezone ("3 Dec 2026"): first-seen dates, deadlines. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateOnly.format(date);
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

/** Run statuses after which nothing changes until someone acts (resume, rerun). */
export const ENDED_STATUSES = new Set(["completed", "failed", "cancelled"]);

const numberFormats = new Map<string, Intl.NumberFormat>();

/**
 * Counts formatted like the run's country, as the workbook does (A.8): India groups
 * 1,00,000, the US 100,000. `en-<country>` picks the grouping; unknown codes fall back
 * to the viewer's locale.
 */
export function numberFormatter(country: string | null | undefined): (value: number) => string {
  const key = (country ?? "").toUpperCase();
  let format = numberFormats.get(key);
  if (!format) {
    try {
      format = new Intl.NumberFormat(key ? `en-${key}` : undefined, { maximumFractionDigits: 1 });
    } catch {
      format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
    }
    numberFormats.set(key, format);
  }
  return (value: number) => format.format(value);
}

/** A time in the viewer's timezone, and the same moment in another zone (for a hover). */
export function formatDateTimeIn(iso: string | null | undefined, timeZone: string | null | undefined): string {
  if (!iso || !timeZone) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  try {
    // Explicit parts: Intl refuses dateStyle / timeStyle together with timeZoneName.
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone,
      timeZoneName: "short",
    }).format(date);
  } catch {
    return "";
  }
}

/** A share (0 to 1) as a whole percentage. */
export function percent(share: number | null | undefined): string {
  return share == null ? "" : `${Math.round(share * 100)}%`;
}
