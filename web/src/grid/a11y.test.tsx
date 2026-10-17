import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { everyStateUnits } from "../specimen/samples";
import { axeViolations } from "../test/axe";
import { LEAD_TYPES } from "../test/fixtures";
import { TerritoryGrid } from "./TerritoryGrid";

describe("the territory grid is axe-clean", () => {
  it("with every state, selection on, and a post band", async () => {
    const lb = LEAD_TYPES.local_business;
    render(
      <TerritoryGrid
        blocks={[{ leadType: "local_business", title: lb.title, descriptor: lb.grid, units: everyStateUnits() }]}
        place="Pune"
        selection={{ areas: ["Kothrud"] }}
        onSelectionChange={() => {}}
        keyHref={(source) => `/settings/keys?secret=${source}`}
        post={{ local_business: { lead_type: "local_business", done: 4, total: 9, status: "running", step: "website enrichment" } }}
      />,
    );
    expect(await axeViolations()).toEqual([]);
  });
});
