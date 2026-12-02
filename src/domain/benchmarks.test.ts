import { describe, expect, it } from "vitest";
import { africa, tiny, world } from "../test/fixtures";
import { comparisonKind, groupComparisons, territoryComparisons, worldReference } from "./benchmarks";
import type { WorldBenchmarks } from "./types";

const W: WorldBenchmarks = { pop: 1000, gdp: 500, life: 70, growth: 1, countries: 100 };
const ds = tiny({
  AAA: { pop: 10, gdp: 20, life: 80, growth: 3 },
  BBB: { pop: 90, gdp: 10, life: 60, growth: 1 },
  CCC: { pop: 100, gdp: 70, life: 70, growth: 2 },
});

describe("comparison kind", () => {
  it("shows shares only for sums of additive data", () => {
    expect(comparisonKind("pop", "sum")).toBe("share");
    expect(comparisonKind("lakes", "sum")).toBe("share");
    expect(comparisonKind("pop", "avg")).toBe("delta");
    expect(comparisonKind("life", "wavg")).toBe("delta");
    expect(comparisonKind("life", "range")).toBeNull();
  });
});

describe("world reference", () => {
  it("uses totals for sums and per-country means for plain averages of additive data", () => {
    expect(worldReference(W, "pop", "sum")).toBe(1000);
    expect(worldReference(W, "pop", "avg")).toBe(10); // 1000 / 100 countries — the prototype used 1000
  });
  it("uses the stored average for intensive data", () => {
    expect(worldReference(W, "life", "wavg")).toBe(70);
    expect(worldReference(W, "life", "avg")).toBe(70);
  });
});

describe("group comparisons", () => {
  it("expresses a population sum as a share of scope and world", () => {
    const cs = groupComparisons(ds, W, "pop", "sum", 100, "both");
    expect(cs).toEqual([
      { ref: "scope", kind: "share", ratio: 0.5 },
      { ref: "world", kind: "share", ratio: 0.1 },
    ]);
  });
  it("respects the benchmark toggle", () => {
    expect(groupComparisons(ds, W, "pop", "sum", 100, "world")).toEqual([{ ref: "world", kind: "share", ratio: 0.1 }]);
  });
  it("expresses a weighted mean as a difference", () => {
    const [scope] = groupComparisons(ds, W, "life", "wavg", 62, "scope");
    // scope wavg = (80×10 + 60×90 + 70×100) / 200 = 66
    expect(scope).toMatchObject({ ref: "scope", kind: "delta" });
    expect(scope && scope.kind === "delta" ? scope.delta : NaN).toBeCloseTo(-4, 10);
  });
});

describe("territory comparisons", () => {
  it("treats population growth as a rate (difference), not a share — prototype bug regression", () => {
    const cs = territoryComparisons(ds, W, "AAA", "growth", ["AAA", "BBB"], "both");
    expect(cs.map((c) => c.kind)).toEqual(["delta", "delta", "delta"]);
    // group wavg = (3×10 + 1×90)/100 = 1.2 → AAA is +1.8
    expect(cs[0]).toMatchObject({ ref: "group" });
    expect(cs[0] && cs[0].kind === "delta" ? cs[0].delta : NaN).toBeCloseTo(1.8, 10);
  });
  it("treats population as a share of the group", () => {
    const [g] = territoryComparisons(ds, W, "AAA", "pop", ["AAA", "BBB"], "scope");
    expect(g).toEqual({ ref: "group", kind: "share", ratio: 0.1 });
  });
  it("works on the shipped data", () => {
    const cs = territoryComparisons(africa(), world(), "NGA", "pop", null, "both");
    expect(cs.map((c) => c.ref)).toEqual(["scope", "world"]);
  });
});
