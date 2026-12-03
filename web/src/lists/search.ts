// A list page's URL state (UI-5 §4), kept apart from the screen so the router's main chunk
// stays small: ?q= (search), ?kind= (name / domain / phone) and ?page= (0-based, 0 omitted).
export type EntryKind = "name" | "domain" | "phone";
export type ListSearch = { q?: string; kind?: EntryKind; page?: number };

export function validateListSearch(search: Record<string, unknown>): ListSearch {
  const kind = ["name", "domain", "phone"].includes(search.kind as string) ? (search.kind as EntryKind) : undefined;
  const page = Number(search.page);
  return {
    q: typeof search.q === "string" && search.q ? search.q : undefined,
    kind,
    page: Number.isInteger(page) && page > 0 ? page : undefined,
  };
}
