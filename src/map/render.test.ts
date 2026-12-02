import { readFileSync } from "node:fs";
import type { Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import { africa } from "../test/fixtures";
import { buildShapes, buildSubdivisionShapes, VIEW_H, VIEW_W } from "./render";

describe("buildShapes", () => {
  const topo = JSON.parse(
    readFileSync(new URL("../../node_modules/world-atlas/countries-50m.json", import.meta.url), "utf8"),
  ) as Topology;
  const shapes = buildShapes(topo, africa());

  it("produces one non-empty path per territory plus a graticule", () => {
    expect(shapes.territories).toHaveLength(50);
    expect(shapes.missingGeometry).toEqual([]);
    for (const t of shapes.territories) expect(t.d, t.code).toMatch(/^M/);
    expect(shapes.graticule).toMatch(/^M/);
  });

  it("fits the territories inside the view box", () => {
    const nums = shapes.territories.flatMap((t) => t.d.match(/-?\d+(\.\d+)?/g)!.map(Number));
    const xs = nums.filter((_, i) => i % 2 === 0);
    const ys = nums.filter((_, i) => i % 2 === 1);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThanOrEqual(VIEW_W);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(VIEW_H);
  });
});

describe("buildSubdivisionShapes", () => {
  it("draws every subdivision in the dataset with the countries' projection", () => {
    const world = JSON.parse(
      readFileSync(new URL("../../node_modules/world-atlas/countries-50m.json", import.meta.url), "utf8"),
    ) as Topology;
    const ds = africa();
    const { projection } = buildShapes(world, ds);
    const topo = JSON.parse(readFileSync(new URL("../../data/geometry/africa-admin1.topo.json", import.meta.url), "utf8")) as Topology;
    const paths = buildSubdivisionShapes(topo, projection);
    for (const code of ds.subByCode.keys()) expect(paths.get(code), code).toMatch(/^M/);
  });
});
