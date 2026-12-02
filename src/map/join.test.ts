import { readFileSync } from "node:fs";
import { geoArea } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import { africa } from "../test/fixtures";
import { joinFeatures, joinTopology, type GeoFeature } from "./join";

const f = (id: string | undefined, name: string): GeoFeature => ({
  type: "Feature",
  id,
  properties: { name },
  geometry: { type: "Point", coordinates: [0, 0] },
});

describe("joinFeatures", () => {
  it("joins by ISO numeric id, falls back to name, and drops non-African features", () => {
    const { features, missingGeometry } = joinFeatures(
      [f("012", "Algeria"), f(undefined, "W. Sahara"), f("250", "France"), f("12", "Algeria dup")],
      africa(),
    );
    expect(features.map((x) => x.properties.iso3)).toEqual(["DZA", "ESH"]);
    expect(missingGeometry).toHaveLength(48);
    expect(missingGeometry).not.toContain("DZA");
  });

  it("assigns geo_merge shapes to their owning territory", () => {
    const { features } = joinFeatures([f(undefined, "Somaliland")], africa());
    expect(features.map((x) => x.properties.iso3)).toEqual(["SOM"]);
  });
});

describe("joinTopology against world-atlas 50m", () => {
  const topo = JSON.parse(
    readFileSync(new URL("../../node_modules/world-atlas/countries-50m.json", import.meta.url), "utf8"),
  ) as Topology;
  const ds = africa();
  const { features, missingGeometry } = joinTopology(topo, "countries", ds);

  it("gives every territory exactly one shape", () => {
    expect(missingGeometry).toEqual([]);
    expect(features).toHaveLength(ds.territories.length);
    expect(new Set(features.map((x) => x.properties.iso3)).size).toBe(ds.territories.length);
  });

  it("draws Somalia including Somaliland as a single territory", () => {
    const raw = feature(topo, topo.objects.countries as GeometryCollection<{ name?: string }>).features;
    const area = (name: string) => geoArea(raw.find((x) => x.properties?.name === name)!);
    const som = features.find((x) => x.properties.iso3 === "SOM")!;
    expect(geoArea(som)).toBeCloseTo(area("Somalia") + area("Somaliland"), 6);
    expect(features.some((x) => x.properties.name === "Somaliland")).toBe(false);
  });
});
