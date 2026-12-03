// The Sources page's tabs (UI-5 §5), shared by the router and the page.
export const SOURCE_TABS = ["sources", "candidates"] as const;
export type SourceTab = (typeof SOURCE_TABS)[number];
