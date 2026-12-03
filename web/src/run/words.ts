// The run's states and failure reasons in plain words (UI-REDESIGN-PROMPT A.3 voice). The
// precise term (the API's status or reason code) stays one hover away.
import type { Schemas } from "../api/client";
import type { PipState } from "../brand/Pip";
import type { CellState } from "../grid/states";

export type RunStatus = Schemas["Run"]["status"];

export const RUN_STATUS: Record<RunStatus, { label: string; lead: string; pip: PipState; glyph: CellState }> = {
  queued: { label: "waiting", lead: "Waiting for its turn. One search runs at a time.", pip: "thinking", glyph: "queued" },
  running: { label: "exploring", lead: "Pip is out exploring the map.", pip: "exploring", glyph: "running" },
  pausing: { label: "pausing", lead: "Pausing once the parts in progress finish. Nothing found is lost.", pip: "thinking", glyph: "running" },
  paused: { label: "paused", lead: "Paused. It carries on from here when you resume it.", pip: "idle", glyph: "partial" },
  stopping: { label: "stopping", lead: "Stopping once the parts in progress finish.", pip: "thinking", glyph: "running" },
  completed: { label: "done", lead: "Done. Your workbook is ready.", pip: "celebrating", glyph: "done" },
  failed: { label: "stopped with a problem", lead: "This search stopped with a problem. What it found is kept.", pip: "oops", glyph: "failed" },
  cancelled: { label: "cancelled", lead: "Cancelled. What it found so far is kept.", pip: "idle", glyph: "skipped" },
};

/** Statuses in which the worker holds the run (it is doing or finishing work). */
export const ACTIVE_STATUSES = new Set<RunStatus>(["running", "pausing", "stopping"]);

const REASONS: Record<string, string> = {
  blocked: "The site blocked us",
  rate_limited: "Asked to slow down",
  login_wall: "Behind a login",
  phone_hidden: "Phone number hidden",
  fetch_failed: "Couldn’t load a page",
  site_unreachable: "Site unreachable",
  no_results: "No results",
  no_listings: "No listings",
  nothing_found: "Nothing found",
  no_businesses_parsed: "Page read, no businesses on it",
  robots_disallowed: "The site’s robots.txt says no",
  private_address: "Private address, not fetched",
  search_failed: "Search failed",
  serp_failed: "Search page failed",
  serp_fallback_failed: "Search fallback failed",
  sitemap_failed: "Sitemap couldn’t be read",
  unit_failed: "A part crashed",
  post_discovery_failed: "A follow-up step crashed",
  enricher_crashed: "An enrichment step crashed",
  enrich_failed: "Enrichment failed",
  key_rejected: "Key rejected",
  pagespeed_failed: "PageSpeed check failed",
  app_not_found: "App not found",
  company_rejected: "Company left out",
  target_rejected: "List row left out",
  targets_unreadable: "List couldn’t be read",
  out_of_region: "Outside the area",
  no_name: "No name on the listing",
  invalid_lead: "Not a usable record",
  budget_spent: "Budget spent",
  ai_ungrounded_dropped: "AI detail not on the page, dropped",
  ai_unsourced: "AI detail without a source",
  ai_call_failed: "AI call failed",
  ai_provider_dropped: "AI provider dropped",
  ai_disabled: "AI off",
  ai_excluded_host: "AI skipped this site",
};

/** "fetch_failed" -> "Couldn’t load a page"; an unknown code -> "Some new reason". */
export function reasonWords(code: string): string {
  if (REASONS[code]) return REASONS[code];
  const words = code.replaceAll("_", " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Unknown";
}

export const SKIP_CLASS_WORDS: Record<string, string> = {
  budget: "didn’t fit the time limit",
  key: "a key is missing",
  stop: "the search was stopped first",
};
