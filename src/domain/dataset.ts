import { csvParse } from "d3-dsv";
import { CATEGORY_ORDER } from "./categories";
import type { Dataset, DatasetMeta, IndicatorValues, Iso3, Territory, WorldBenchmarks } from "./types";

/**
 * Geometry and data are separate files joined by ISO codes at runtime.
 * Adding a dataset = adding one CSV; adding a map never touches data.
 *
 * Parsing is deliberately strict: a malformed file should fail loudly at load
 * time rather than silently produce wrong statistics.
 */

export class DatasetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatasetError";
  }
}

export function parseTerritories(csv: string): Territory[] {
  const rows = csvParse(csv);
  for (const col of ["iso3", "iso_n3", "name", "geo_name", "un_member"]) {
    if (!rows.columns.includes(col)) throw new DatasetError(`territories: missing column "${col}"`);
  }
  const seen = new Set<string>();
  return rows.map((r, i) => {
    const iso3 = (r.iso3 ?? "").trim();
    if (!iso3) throw new DatasetError(`territories row ${i + 2}: empty iso3`);
    if (seen.has(iso3)) throw new DatasetError(`territories: duplicate iso3 "${iso3}"`);
    seen.add(iso3);
    const n3 = (r.iso_n3 ?? "").trim();
    return {
      iso3,
      // Keep as a string: numeric parsing would turn "012" into 12 and break the geometry join.
      isoN3: n3 === "" ? null : n3.padStart(3, "0"),
      name: (r.name ?? "").trim() || iso3,
      geoName: (r.geo_name ?? "").trim(),
      unMember: (r.un_member ?? "").trim().toLowerCase() !== "false",
      // Optional column: semicolon-separated geometry names merged into this territory's shape.
      geoMerge: (r.geo_merge ?? "")
        .split(";")
        .map((x) => x.trim())
        .filter(Boolean),
    };
  });
}

export function parseIndicators(csv: string, known: ReadonlySet<Iso3>): Map<Iso3, IndicatorValues> {
  const rows = csvParse(csv);
  if (!rows.columns.includes("iso3")) throw new DatasetError(`indicators: missing column "iso3"`);
  const out = new Map<Iso3, IndicatorValues>();
  rows.forEach((r, i) => {
    const iso3 = (r.iso3 ?? "").trim();
    if (!known.has(iso3)) throw new DatasetError(`indicators row ${i + 2}: unknown territory "${iso3}"`);
    const vals: IndicatorValues = {};
    for (const key of CATEGORY_ORDER) {
      const raw = (r[key] ?? "").trim();
      if (raw === "") continue; // missing data stays missing — never coerced to 0
      const v = Number(raw);
      if (!Number.isFinite(v)) throw new DatasetError(`indicators row ${i + 2}: ${key}="${raw}" is not a number`);
      vals[key] = v;
    }
    out.set(iso3, vals);
  });
  return out;
}

export function buildDataset(territoriesCsv: string, indicatorsCsv: string, meta: DatasetMeta): Dataset {
  const territories = parseTerritories(territoriesCsv);
  const byCode = new Map(territories.map((t) => [t.iso3, t] as const));
  const values = parseIndicators(indicatorsCsv, new Set(byCode.keys()));
  return { meta, territories, byCode, values };
}

export function parseWorldBenchmarks(json: unknown): WorldBenchmarks {
  if (typeof json !== "object" || json === null) throw new DatasetError("world benchmarks: not an object");
  const o = json as Record<string, unknown>;
  const out: WorldBenchmarks = { countries: Number(o.countries) };
  if (!Number.isFinite(out.countries) || out.countries <= 0) throw new DatasetError("world benchmarks: bad countries");
  for (const key of CATEGORY_ORDER) {
    const v = o[key];
    if (typeof v === "number" && Number.isFinite(v)) out[key] = v;
  }
  return out;
}

/** All territory codes in display order. */
export const allCodes = (ds: Dataset): Iso3[] => ds.territories.map((t) => t.iso3);

export const valueOf = (ds: Dataset, code: Iso3, key: keyof IndicatorValues): number | undefined =>
  ds.values.get(code)?.[key];
