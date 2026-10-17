// Display formatting only. Times are shown in the viewer's timezone (A.8).
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTime.format(date);
}

/** snake_case source names as words until the catalog carries display labels. */
const WORDS: Record<string, string> = { serp: "SERP", hn: "HN", ted: "TED", gem: "GeM", cppp: "CPPP", sam: "SAM" };

export function sourceLabel(name: string): string {
  if (name === "google_maps") return "Google Maps";
  if (name === "google_search") return "Google Search";
  return name
    .split("_")
    .map((word) => WORDS[word] ?? word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
