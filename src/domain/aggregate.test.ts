import { describe, expect, it } from "vitest";
import { africa, tiny } from "../test/fixtures";
import { aggregate, gdpPerCapita, gdpPerCapitaRank, maxMember, rankOf, scalar } from "./aggregate";

// Hand-checkable fixture: a small rich country and a large poor one.
const ds = tiny({
  AAA: { pop: 10, gdp: 20, life: 80, lakes: 1 },
  BBB: { pop: 90, gdp: 10, life: 60, lakes: 4 },
  CCC: { pop: 50, gdp: 5, lakes: 4 }, // no life-expectancy data
});

describe("aggregate", () => {
  it("sums additive data", () => {
    expect(aggregate(ds, ["AAA", "BBB"], "pop", "sum")).toEqual({ kind: "value", value: 100, n: 2, of: 2 });
  });

  it("population-weights intensive data — (80×10 + 60×90) / 100 = 62, not the plain mean of 70", () => {
    expect(scalar(aggregate(ds, ["AAA", "BBB"], "life", "wavg"))).toBeCloseTo(62, 10);
    expect(scalar(aggregate(ds, ["AAA", "BBB"], "life", "avg"))).toBeCloseTo(70, 10);
  });

  it("skips members without data and reports coverage", () => {
    expect(aggregate(ds, ["AAA", "BBB", "CCC"], "life", "wavg")).toMatchObject({ value: 62, n: 2, of: 3 });
  });

  it("returns min and max with the territories that hold them", () => {
    expect(aggregate(ds, ["AAA", "BBB"], "life", "range")).toEqual({
      kind: "range", min: 60, max: 80, minCode: "BBB", maxCode: "AAA", n: 2, of: 2,
    });
  });

  it("returns null for an empty group or a category nobody has data for", () => {
    expect(aggregate(ds, [], "pop", "sum")).toBeNull();
    expect(aggregate(ds, ["CCC"], "life", "wavg")).toBeNull();
  });
});

describe("derived ratios", () => {
  it("computes group GDP per capita as Σgdp ÷ Σpop, never an average of ratios", () => {
    // (20 + 10) $B / (10 + 90) M people × 1000 = $300 per person.
    // Averaging the per-country figures ($2,000 and ~$111) would give ~$1,056 — wrong.
    expect(gdpPerCapita(ds, ["AAA", "BBB"])).toEqual({ value: 300, n: 2, of: 2 });
  });
});

describe("ranks and maxima", () => {
  it("ranks highest first, ties share the better rank", () => {
    expect(rankOf(ds, "pop", "BBB")).toEqual({ rank: 1, of: 3 });
    expect(rankOf(ds, "lakes", "CCC")).toEqual({ rank: 1, of: 3 });
    expect(rankOf(ds, "lakes", "AAA")).toEqual({ rank: 3, of: 3 });
    expect(rankOf(ds, "life", "CCC")).toBeNull();
  });

  it("ranks GDP per capita", () => {
    expect(gdpPerCapitaRank(ds, "AAA")).toEqual({ rank: 1, of: 3 });
  });

  it("finds the member with the largest value", () => {
    expect(maxMember(ds, ["AAA", "BBB"], "lakes")).toEqual({ code: "BBB", value: 4 });
  });
});

describe("against the shipped dataset", () => {
  const af = africa();
  it("Maghreb population = 37.5 + 46.2 + 12.3 + 6.9", () => {
    expect(scalar(aggregate(af, ["MAR", "DZA", "TUN", "LBY"], "pop", "sum"))).toBeCloseTo(102.9, 6);
  });
  it("Tanzania has the most lakes", () => {
    expect(maxMember(af, af.territories.map((t) => t.iso3), "lakes")?.code).toBe("TZA");
  });
});
