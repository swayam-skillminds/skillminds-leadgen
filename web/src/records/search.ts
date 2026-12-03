// The records table's URL (A.6: filters, the open find and the comparison are linkable).
// Kept apart from the screens so the router can validate it without loading them.
export type ChangeFilter = "new" | "updated" | "unchanged" | "gone";
export type HasFilter = "phone" | "email" | "website";

export type RecordsSearch = {
  q?: string;
  change?: ChangeFilter;
  has?: HasFilter[];
  type?: string;
  sort?: string;
  /** 1-based page in the URL; absent = the first. */
  page?: number;
  against?: number;
  org?: number;
};

const CHANGES: ChangeFilter[] = ["new", "updated", "unchanged", "gone"];
const HAS: HasFilter[] = ["phone", "email", "website"];
const SORT = /^-?(score|name|category|area|fit|intent|reach|change|top_signal_expires)$/;

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);

function whole(value: unknown, min: number): number | undefined {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isInteger(number) && number >= min ? number : undefined;
}

/** Anything unknown in the URL is dropped rather than sent to the API. */
export function validateRecordsSearch(search: Record<string, unknown>): RecordsSearch {
  const has = (Array.isArray(search.has) ? search.has : String(search.has ?? "").split(","))
    .map((value) => String(value).trim())
    .filter((value): value is HasFilter => HAS.includes(value as HasFilter));
  const sort = text(search.sort);
  const page = whole(search.page, 1);
  return {
    q: text(search.q),
    change: CHANGES.includes(search.change as ChangeFilter) ? (search.change as ChangeFilter) : undefined,
    has: has.length ? [...new Set(has)] : undefined,
    type: text(search.type),
    sort: sort && SORT.test(sort) ? sort : undefined,
    page: page && page > 1 ? page : undefined,
    against: whole(search.against, 1),
    org: whole(search.org, 1),
  };
}
