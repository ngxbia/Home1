import { csvParse } from "d3-dsv";
import { CATEGORY_ORDER } from "./categories";
import type { Dataset, DatasetMeta, IndicatorValues, Iso3, Subdivision, Territory, WorldBenchmarks } from "./types";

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

/** Subdivisions CSV: code, iso3, name, type (extra columns ignored). Every iso3 must be a known territory. */
export function parseSubdivisions(csv: string, known: ReadonlySet<Iso3>): Subdivision[] {
  const rows = csvParse(csv);
  for (const col of ["code", "iso3", "name"]) {
    if (!rows.columns.includes(col)) throw new DatasetError(`subdivisions: missing column "${col}"`);
  }
  const seen = new Set<string>();
  return rows.map((r, i) => {
    const code = (r.code ?? "").trim();
    const iso3 = (r.iso3 ?? "").trim();
    if (!code) throw new DatasetError(`subdivisions row ${i + 2}: empty code`);
    if (seen.has(code) || known.has(code)) throw new DatasetError(`subdivisions: duplicate code "${code}"`);
    if (!known.has(iso3)) throw new DatasetError(`subdivisions row ${i + 2}: unknown territory "${iso3}"`);
    seen.add(code);
    return { code, iso3, name: (r.name ?? "").trim() || code, type: (r.type ?? "").trim() };
  });
}

export function buildDataset(
  territoriesCsv: string,
  indicatorsCsv: string,
  meta: DatasetMeta,
  subdivisionsCsv?: string,
): Dataset {
  const territories = parseTerritories(territoriesCsv);
  const byCode = new Map(territories.map((t) => [t.iso3, t] as const));
  const subs = subdivisionsCsv ? parseSubdivisions(subdivisionsCsv, new Set(byCode.keys())) : [];
  const subdivisions = new Map<Iso3, Subdivision[]>();
  for (const s of subs) {
    const list = subdivisions.get(s.iso3);
    if (list) list.push(s);
    else subdivisions.set(s.iso3, [s]);
  }
  for (const [k, list] of subdivisions) if (list.length < 2) subdivisions.delete(k); // nothing to split into
  const subByCode = new Map([...subdivisions.values()].flat().map((s) => [s.code, s] as const));
  // Indicator rows may describe countries or subdivisions.
  const values = parseIndicators(indicatorsCsv, new Set([...byCode.keys(), ...subByCode.keys()]));
  return { meta, territories, byCode, subdivisions, subByCode, values };
}

/** Display name of a map unit: "Nigeria", or "Lagos (Nigeria)" for a subdivision. */
export function unitName(ds: Dataset, code: Iso3, withCountry = true): string {
  const t = ds.byCode.get(code);
  if (t) return t.name;
  const s = ds.subByCode.get(code);
  if (!s) return code;
  return withCountry ? `${s.name} (${ds.byCode.get(s.iso3)?.name ?? s.iso3})` : s.name;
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
