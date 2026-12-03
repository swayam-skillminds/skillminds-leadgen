// The builder's pure parts: the draft document's paths, the planner's changes, the versions'
// line diff, and where a validation error sits in the YAML.
import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { diagnosticsFor } from "./ConfigEditor";
import { blankDocument, canonical, diffDocuments, diffLines, getPath, setPath } from "./draft";
import { pathAt, spanOfPath, yamlProblems } from "./yamlPaths";

describe("the draft document", () => {
  it("sets a value without touching the original", () => {
    const doc = blankDocument();
    const next = setPath(doc, "lead_types.hiring.enabled", true);
    expect(getPath(next, "lead_types.hiring.enabled")).toBe(true);
    expect(getPath(doc, "lead_types.hiring")).toBeUndefined();
  });

  it("removing a value removes the parents it leaves empty", () => {
    const doc = setPath(blankDocument(), ["ai", "budget_usd"], 2);
    expect(getPath(doc, "ai")).toEqual({ budget_usd: 2 });
    const cleared = setPath(doc, ["ai", "budget_usd"], undefined);
    expect("ai" in cleared).toBe(false);
    // An empty string or list removes too: the document only says what was chosen.
    expect(getPath(setPath(doc, "ai.budget_usd", ""), "ai")).toBeUndefined();
    expect(getPath(setPath(blankDocument(), "geography.places", []), "geography")).toEqual({ country: "IN" });
  });

  it("compares documents by what they say, not key order", () => {
    expect(canonical({ b: 1, a: { d: 2, c: 3 } })).toBe(canonical({ a: { c: 3, d: 2 }, b: 1 }));
  });
});

describe("the planner's suggestions as changes", () => {
  it("names each difference at the smallest path; lists change as a whole", () => {
    const before = { name: "x", geography: { country: "IN", places: ["Pune"] }, depth: "balanced" };
    const after = { name: "x", geography: { country: "IN", places: ["Pune", "Nashik"] }, time_budget_minutes: 30 };
    expect(diffDocuments(before, after)).toEqual([
      { path: ["geography", "places"], before: ["Pune"], after: ["Pune", "Nashik"] },
      { path: ["depth"], before: "balanced", after: undefined },
      { path: ["time_budget_minutes"], before: undefined, after: 30 },
    ]);
  });

  it("accepting every change reproduces the suggestion", () => {
    const before = blankDocument();
    const after = { ...before, filters: { min_rating: 4 }, lead_types: { local_business: { categories: [{ name: "Caterers" }] } } };
    const accepted = diffDocuments(before, after).reduce((doc, change) => setPath(doc, change.path, change.after), before);
    expect(canonical(accepted)).toBe(canonical(after));
  });
});

describe("comparing versions", () => {
  it("marks added and removed lines around the common ones", () => {
    expect(diffLines("a\nb\nc", "a\nc\nd")).toEqual([
      { kind: "same", text: "a" },
      { kind: "removed", text: "b" },
      { kind: "same", text: "c" },
      { kind: "added", text: "d" },
    ]);
  });
});

const TEXT = stringify({
  schema_version: 1,
  name: "Caterers",
  geography: { country: "IN", places: ["Pune"] },
  lead_types: { local_business: { categories: [{ name: "Caterers", queries: ["caterers"] }] } },
});

describe("where errors sit in the YAML", () => {
  it("finds a key's span, a list item's first line, and the nearest part of a missing path", () => {
    const places = spanOfPath(TEXT, ["geography", "places"])!;
    expect(TEXT.slice(places.from, places.to)).toBe("places");
    expect(places.exact).toBe(true);
    const item = spanOfPath(TEXT, ["lead_types", "local_business", "categories", 0])!;
    expect(TEXT.slice(item.from, item.to)).toBe("name: Caterers");
    const missing = spanOfPath(TEXT, ["lead_types", "local_business", "surprise"])!;
    expect(TEXT.slice(missing.from, missing.to)).toBe("local_business");
    expect(missing.exact).toBe(false);
    expect(spanOfPath(TEXT, ["nowhere"])).toBeNull();
  });

  it("knows the path under the cursor, for help and completion", () => {
    // Hover asks at the end of the key's line; completion where a half-typed key starts.
    const endOf = (needle: string) => TEXT.indexOf("\n", TEXT.indexOf(needle));
    expect(pathAt(TEXT, endOf("country"))).toEqual({ parents: ["geography"], key: "country", inValue: true });
    expect(pathAt(TEXT, endOf("queries:"))).toMatchObject({ parents: ["lead_types", "local_business", "categories"], key: "queries" });
    const typing = "geography:\n  coun";
    expect(pathAt(typing, typing.length)).toEqual({ parents: ["geography"], key: null, inValue: false });
    const afterColon = "geography:\n  country: ";
    expect(pathAt(afterColon, afterColon.length)).toEqual({ parents: ["geography"], key: "country", inValue: true });
  });

  it("YAML syntax problems come first; then the API's errors on their lines", () => {
    expect(yamlProblems("name: [unclosed")).not.toEqual([]);
    const syntax = diagnosticsFor("name: [unclosed", [{ loc: ["name"], msg: "ignored while the YAML is broken" }]);
    expect(syntax).toHaveLength(1);
    expect(syntax[0].message).not.toContain("ignored");

    const [exact, nearest, nowhere] = diagnosticsFor(TEXT, [
      { loc: ["geography", "places"], msg: "Value error, Pune is not a place" },
      { loc: ["lead_types", "local_business", "surprise"], msg: "Extra inputs are not permitted" },
      { loc: ["unknown_key"], msg: "Extra inputs are not permitted" },
    ]);
    expect(TEXT.slice(exact.from, exact.to)).toBe("places");
    expect(exact.message).toBe("Pune is not a place");
    expect(TEXT.slice(nearest.from, nearest.to)).toBe("local_business");
    expect(nearest.message).toBe("lead_types.local_business.surprise: Extra inputs are not permitted");
    expect(nowhere.from).toBe(0);
    expect(nowhere.message).toContain("unknown_key");
  });
});
