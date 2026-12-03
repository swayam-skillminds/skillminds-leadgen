// Plain words for the records screens (UI-REDESIGN-PROMPT A.3: "finds", "kinds of business";
// the precise term stays one hover away). Display only: values come from the API untouched.
import { formatDate } from "../lib/format";

export type Change = "new" | "updated" | "unchanged" | "gone";

export const CHANGE_WORDS: Record<Change, { label: string; term: string; long: string }> = {
  new: { label: "New", term: "new", long: "new since then" },
  updated: { label: "Updated", term: "updated", long: "known, with something new" },
  unchanged: { label: "Found again", term: "unchanged", long: "found again, nothing new" },
  gone: { label: "Gone", term: "only_in_against", long: "not found this time" },
};

/** The badge fill for a change: an accent with ink on it, never the only signal (the label is). */
export const CHANGE_FILL: Record<Change, string> = {
  new: "bg-mint-soft",
  updated: "bg-sky-soft",
  unchanged: "bg-paper-2",
  gone: "bg-tangerine-soft",
};

/** "new signal: Hiring: react-dev" -> "New signal: Hiring: react-dev". */
export function sentence(text: string | null | undefined): string {
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const CHANNELS: Record<string, string> = {
  phone: "Phone",
  email: "Email",
  website: "Website",
  address: "Address",
  instagram: "Instagram",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  whatsapp: "WhatsApp",
  twitter: "X (Twitter)",
  youtube: "YouTube",
};

export function channelLabel(channel: string): string {
  return CHANNELS[channel] ?? channel.charAt(0).toUpperCase() + channel.slice(1).replace(/_/g, " ");
}

/** Social channels: shown together after phone, email and website. */
export const SOCIAL = new Set(["instagram", "facebook", "linkedin", "whatsapp", "twitter", "youtube"]);

/** A link the browser may open: http(s) only (the workbook's rule for links). */
export function safeHref(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^https?:\/\//i.test(value) ? value : null;
}

/** A website as people read it: no scheme, no www, no trailing slash. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

/** A deadline in words: "closes 12 Jan 2027", or "closed 3 Nov 2026" once past `now`. */
export function deadline(expiresAt: string | null | undefined, now: string | null | undefined): { text: string; past: boolean } | null {
  if (!expiresAt) return null;
  const past = Boolean(now) && new Date(expiresAt).getTime() < new Date(now as string).getTime();
  return { text: `${past ? "closed" : "closes"} ${formatDate(expiresAt)}`, past };
}
