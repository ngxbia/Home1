import { describe, expect, it } from "vitest";
import { africa, africaWb, world, worldWb, TEST_META } from "../test/fixtures";
import { buildDataset, DatasetError, parseWorldBenchmarks } from "./dataset";
import { CATEGORY_ORDER } from "./categories";

describe("shipped placeholder dataset", () => {
  const ds = africa();

  it("has the 50 territories (prototype's 51 with Somaliland counted in Somalia), each with every indicator", () => {
    expect(ds.territories).toHaveLength(50);
    for (const t of ds.territories) {
      for (const k of CATEGORY_ORDER) expect(ds.values.get(t.iso3)?.[k], `${t.iso3}.${k}`).toBeTypeOf("number");
    }
  });

  it("keeps ISO numeric codes as zero-padded strings", () => {
    expect(ds.byCode.get("DZA")?.isoN3).toBe("012");
    expect(ds.byCode.get("AGO")?.isoN3).toBe("024");
  });

  it("flags territories without UN membership", () => {
    expect(ds.byCode.get("ESH")?.unMember).toBe(false);
    expect(ds.byCode.get("NGA")?.unMember).toBe(true);
  });

  it("treats Somaliland as part of Somalia, not a separate territory", () => {
    expect(ds.byCode.has("SOL")).toBe(false);
    expect(ds.territories.some((t) => t.name === "Somaliland")).toBe(false);
    expect(ds.byCode.get("SOM")?.geoMerge).toEqual(["Somaliland"]);
  });

  it("loads world benchmarks", () => {
    expect(world()).toMatchObject({ pop: 8100, life: 73.2, countries: 196 });
  });
});

describe("parsing is strict", () => {
  const terr = "iso3,iso_n3,name,geo_name,un_member\nAAA,001,A,A,true\nBBB,,B,B,true";

  it("reads the optional geo_merge column as a list of geometry names", () => {
    const ds = buildDataset(
      "iso3,iso_n3,name,geo_name,un_member,geo_merge\nAAA,001,A,A,true, X ; Y\nBBB,,B,B,true,",
      "iso3,pop\nAAA,1\nBBB,2",
      TEST_META,
    );
    expect(ds.byCode.get("AAA")?.geoMerge).toEqual(["X", "Y"]);
    expect(ds.byCode.get("BBB")?.geoMerge).toEqual([]);
    expect(buildDataset(terr, "iso3,pop\nAAA,1", TEST_META).byCode.get("AAA")?.geoMerge).toEqual([]);
  });

  it("treats an empty cell as missing data, not zero", () => {
    const ds = buildDataset(terr, "iso3,pop,life\nAAA,10,\nBBB,5,70", TEST_META);
    expect(ds.values.get("AAA")).toEqual({ pop: 10 });
  });

  it("rejects unknown territories, non-numbers and missing columns", () => {
    expect(() => buildDataset(terr, "iso3,pop\nZZZ,1", TEST_META)).toThrow(DatasetError);
    expect(() => buildDataset(terr, "iso3,pop\nAAA,lots", TEST_META)).toThrow(/not a number/);
    expect(() => buildDataset("iso3,name\nAAA,A", "iso3,pop", TEST_META)).toThrow(/missing column/);
    expect(() => buildDataset(terr + "\nAAA,,A2,A2,true", "iso3,pop", TEST_META)).toThrow(/duplicate/);
  });

  it("rejects bad world benchmarks", () => {
    expect(() => parseWorldBenchmarks({ pop: 1 })).toThrow(DatasetError);
    expect(() => parseWorldBenchmarks(null)).toThrow(DatasetError);
  });
});

describe("real dataset (World Bank + OCHA COD-PS)", () => {
  const ds = africaWb();
  const countries = ds.territories.map((t) => t.iso3);

  it("is real data and says where it comes from", () => {
    expect(ds.meta.placeholder).toBe(false);
    expect(ds.meta.sources.join(" ")).toMatch(/World Bank/);
    expect(ds.meta.disclaimer).toMatch(/CC BY/);
  });

  it("has national figures for nearly every country, and leaves gaps empty rather than zero", () => {
    for (const k of ["pop", "life", "area", "growth"] as const) {
      const n = countries.filter((c) => ds.values.get(c)?.[k] !== undefined).length;
      expect(n, k).toBeGreaterThanOrEqual(countries.length - 1); // Western Sahara has no World Bank series
    }
    expect(ds.values.get("ESH")).toEqual({});
    for (const v of ds.values.values()) for (const x of Object.values(v)) expect(x).toBeGreaterThan(-10);
    expect(countries.some((c) => ds.values.get(c)?.lakes !== undefined)).toBe(false); // no lake source yet
  });

  it("is in the app's units (Nigeria ≈ 200+ million people, ≈ 900k km²)", () => {
    expect(ds.values.get("NGA")!.pop!).toBeGreaterThan(200);
    expect(ds.values.get("NGA")!.pop!).toBeLessThan(260);
    expect(ds.values.get("NGA")!.area!).toBeCloseTo(910, -2);
  });

  it("has province populations only, and they add up to roughly the national figure", () => {
    const withProvinces = [...ds.subdivisions.entries()].filter(([, subs]) => subs.every((s) => ds.values.has(s.code)));
    expect(withProvinces.length).toBeGreaterThanOrEqual(15);
    for (const [iso3, subs] of withProvinces) {
      for (const s of subs) expect(Object.keys(ds.values.get(s.code)!), s.code).toEqual(["pop"]);
      const sum = subs.reduce((a, s) => a + ds.values.get(s.code)!.pop!, 0);
      const national = ds.values.get(iso3)!.pop!;
      // Different sources and years (census-based vs World Bank), so only a loose consistency check.
      expect(sum / national, iso3).toBeGreaterThan(0.75);
      expect(sum / national, iso3).toBeLessThan(1.25);
    }
  });

  it("loads world benchmarks", () => {
    expect(worldWb().pop!).toBeGreaterThan(7500);
    expect(worldWb().countries).toBe(196);
  });
});
