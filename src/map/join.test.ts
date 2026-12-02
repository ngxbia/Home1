import { describe, expect, it } from "vitest";
import { africa } from "../test/fixtures";
import { joinFeatures, type GeoFeature } from "./join";

const f = (id: string | undefined, name: string): GeoFeature => ({
  type: "Feature",
  id,
  properties: { name },
  geometry: { type: "Point", coordinates: [0, 0] },
});

describe("joinFeatures", () => {
  it("joins by ISO numeric id, falls back to name, and drops non-African features", () => {
    const { features, missingGeometry } = joinFeatures(
      [f("012", "Algeria"), f(undefined, "Somaliland"), f("250", "France"), f("12", "Algeria dup")],
      africa(),
    );
    expect(features.map((x) => x.properties.iso3)).toEqual(["DZA", "SOL"]);
    expect(missingGeometry).toHaveLength(49);
    expect(missingGeometry).not.toContain("DZA");
  });
});
