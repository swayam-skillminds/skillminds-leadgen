// Fixtures taken from the real API (`/catalog/lead-types`, `POST /estimate` on the two
// shipped presets): plans only, no leads. Regenerate with the snippet in docs/ui-1-report.md.
import type { Schemas } from "../../api/client";
import type { GridDescriptor } from "../../grid/types";
import leadTypes from "./lead-types.json";
import mumbai from "./plan-mumbai-event-vendors.json";
import nashik from "./plan-nashik-venues.json";

export interface PlanFixture {
  place: string;
  areas: string[];
  categories: string[];
  units: Schemas["EstimateUnit"][];
}

export const LEAD_TYPES = leadTypes as Record<string, { title: string; grid: GridDescriptor }>;
export const MUMBAI = mumbai as PlanFixture;
export const NASHIK = nashik as PlanFixture;
