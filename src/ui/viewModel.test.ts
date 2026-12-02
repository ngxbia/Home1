import { describe, expect, it } from "vitest";
import { defaultProject, membersOf, setCategory } from "../domain/project";
import { africa, world } from "../test/fixtures";
import {
  barPercents,
  compareChart,
  compareTable,
  groupGdpPerCapitaCard,
  groupStatCard,
  headlineValue,
  swatchCss,
  swatchStyle,
  territoryGdpPerCapitaCard,
  territoryStatCard,
} from "./viewModel";

const ds = africa();
const wb = world();
const p = defaultProject();
const eac = membersOf(p, ds, "g3");

describe("group stat cards", () => {
  it("sum of additive data compares as shares, world emphasised", () => {
    const c = groupStatCard(ds, wb, p, "pop", eac);
    expect(c.label).toBe("Population · Sum");
    expect(c.value).toBe("315.9M");
    expect(c.parts.map((x) => x.text)).toEqual(["21.5% of Africa", "3.9% of World"]);
    expect(c.parts[1]!.strong).toBe(true);
  });

  it("intensive data compares as differences", () => {
    const c = groupStatCard(ds, wb, p, "life", eac);
    expect(c.parts.every((x) => / vs (Africa|World)$/.test(x.text))).toBe(true);
  });

  it("lake sums name the member with the most lakes", () => {
    expect(groupStatCard(ds, wb, p, "lakes", eac).parts.at(-1)!.text).toBe("max: Tanzania (22)");
  });

  it("ranges name the low and high members and do not crash", () => {
    const q = setCategory(p, "life", { agg: "range" });
    const c = groupStatCard(ds, wb, q, "life", eac);
    expect(c.value).toMatch(/ – /);
    expect(c.parts[0]!.text).toMatch(/^low .+ · high .+$/);
  });

  it("an empty group shows a dash and no comparisons", () => {
    const c = groupStatCard(ds, wb, p, "pop", []);
    expect(c).toMatchObject({ value: "—", parts: [] });
  });

  it("GDP per capita card needs both population and GDP enabled", () => {
    expect(groupGdpPerCapitaCard(ds, wb, p, eac)?.value).toBe("$1,042");
    expect(groupGdpPerCapitaCard(ds, wb, setCategory(p, "gdp", { on: false }), eac)).toBeNull();
  });
});

describe("territory cards", () => {
  it("ranks within the mapped territories and compares with the group", () => {
    const c = territoryStatCard(ds, wb, p, "NGA", "pop");
    expect(c.rank).toBe(`#1/${ds.territories.length}`);
    expect(c.parts.map((x) => x.text)).toEqual([`15.5% of Africa`, "2.8% of World"]); // NGA is unassigned
    const k = territoryStatCard(ds, wb, p, "KEN", "life");
    expect(k.parts[0]!.text).toMatch(/ vs polity$/);
  });
  it("GDP per capita has a rank", () => {
    expect(territoryGdpPerCapitaCard(ds, wb, p, "ZAF")?.rank).toMatch(/^#\d+\/50$/);
  });
});

describe("legend and compare", () => {
  it("headline uses the headline category's aggregation", () => {
    expect(headlineValue(ds, p, eac)).toBe("315.9M");
    expect(headlineValue(ds, { ...p, headline: "life" }, eac)).toBe("63.7 yrs");
  });

  it("swatches use the concrete group colour", () => {
    expect(swatchCss({ color: "#123456", pattern: "solid" })).toBe("#123456");
    expect(swatchCss({ color: "#123456", pattern: "stripes" })).toContain("#123456");
    expect(swatchStyle({ color: "#123456", pattern: "solid" })).toEqual({ backgroundColor: "#123456" });
    expect(swatchStyle({ color: "#123456", pattern: "dots" })).toMatchObject({ backgroundColor: "#fff", backgroundSize: "6px 6px" });
  });

  it("bar percents scale to the largest value with a minimum sliver", () => {
    expect(barPercents([50, 100, null, 0, 0.001])).toEqual([50, 100, 0, 0, 2]);
    expect(barPercents([])).toEqual([]);
  });

  it("compare table has a row per enabled category plus GDP per capita and territory count", () => {
    const rows = compareTable(ds, wb, p);
    expect(rows.map((r) => r.label.split(" · ")[0])).toEqual([
      "Population", "Pop. growth", "GDP", "Life expectancy", "Land area", "GDP per capita", "Territories", // lakes off by default
    ]);
    const pop = rows[0]!;
    expect(pop.cells[2]).toEqual({ value: "315.9M", sub: ["21.5% of Africa", "3.9% of World"] });
    expect(pop.world).toBe("8.10B");
    expect(rows[1]!.cells[0]!.sub).toEqual([]); // intensive: no shares
    expect(rows.at(-1)).toMatchObject({ scope: "50", world: "196" });
  });

  it("no chart for ranges", () => {
    expect(compareChart(ds, setCategory(p, "pop", { agg: "range" }), "pop")).toBeNull();
    expect(compareChart(ds, p, "pop")!.bars).toHaveLength(4);
  });
});
