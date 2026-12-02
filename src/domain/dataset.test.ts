import { describe, expect, it } from "vitest";
import { africa, world, TEST_META } from "../test/fixtures";
import { buildDataset, DatasetError, parseWorldBenchmarks } from "./dataset";
import { CATEGORY_ORDER } from "./categories";

describe("shipped placeholder dataset", () => {
  const ds = africa();

  it("has the 51 territories from the prototype, each with every indicator", () => {
    expect(ds.territories).toHaveLength(51);
    for (const t of ds.territories) {
      for (const k of CATEGORY_ORDER) expect(ds.values.get(t.iso3)?.[k], `${t.iso3}.${k}`).toBeTypeOf("number");
    }
  });

  it("keeps ISO numeric codes as zero-padded strings", () => {
    expect(ds.byCode.get("DZA")?.isoN3).toBe("012");
    expect(ds.byCode.get("AGO")?.isoN3).toBe("024");
  });

  it("flags territories without UN membership or an ISO numeric code", () => {
    expect(ds.byCode.get("SOL")).toMatchObject({ isoN3: null, unMember: false, geoName: "Somaliland" });
    expect(ds.byCode.get("ESH")?.unMember).toBe(false);
    expect(ds.byCode.get("NGA")?.unMember).toBe(true);
  });

  it("loads world benchmarks", () => {
    expect(world()).toMatchObject({ pop: 8100, life: 73.2, countries: 196 });
  });
});

describe("parsing is strict", () => {
  const terr = "iso3,iso_n3,name,geo_name,un_member\nAAA,001,A,A,true\nBBB,,B,B,true";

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
