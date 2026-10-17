// Each lead type's accent on the map (docs/ui-design-direction.md §3): its block header,
// done tiles and progress bar. Four accents for nine lead types, so they repeat; the block
// title always names the lead type, so the colour never carries meaning alone.
import type { CSSProperties } from "react";

export type Accent = "tangerine" | "mint" | "sky" | "sunflower";

export const LEAD_TYPE_ACCENT: Record<string, Accent> = {
  local_business: "tangerine",
  hiring: "mint",
  funding_news: "sky",
  decision_makers: "sunflower",
  digital_audit: "sky",
  tenders: "mint",
  registrations: "tangerine",
  tech_stack: "sunflower",
  app_store: "mint",
};

export function accentOf(leadType: string): Accent {
  return LEAD_TYPE_ACCENT[leadType] ?? "tangerine";
}

/** CSS variables that point the block's `accent` utilities at one accent. */
export function accentStyle(accent: Accent): CSSProperties {
  return {
    ["--fb-accent" as string]: `var(--fb-${accent})`,
    ["--fb-accent-soft" as string]: `var(--fb-${accent}-soft)`,
    ["--fb-accent-deep" as string]: `var(--fb-${accent}-deep)`,
  };
}
