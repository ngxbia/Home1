/**
 * Core types for ATLAS/BENCH.
 *
 * Everything in src/domain is pure TypeScript: no DOM, no React, no fetch.
 * The UI and the server both import from here, and every rule about how
 * statistics are computed lives here so it can be unit-tested.
 */

/** ISO 3166-1 alpha-3 code (or a Natural Earth ADM0_A3 code for a territory without one). */
export type Iso3 = string;

export type CategoryKey = "pop" | "growth" | "gdp" | "life" | "area" | "lakes";

/**
 * - sum:   add member values (only meaningful for additive/count data)
 * - avg:   plain mean of member values
 * - wavg:  population-weighted mean (the honest default for per-capita / intensive data)
 * - range: min–max across members
 */
export type Aggregation = "sum" | "avg" | "wavg" | "range";

/**
 * - additive:  values add up across territories (population, GDP, land area)
 * - count:     additive integer counts (freshwater lakes)
 * - intensive: rates/averages that must NOT be summed (life expectancy, growth rate)
 */
export type CategoryKind = "additive" | "count" | "intensive";

export interface Territory {
  iso3: Iso3;
  /** ISO 3166-1 numeric code as a zero-padded string ("012"), or null when none exists. */
  isoN3: string | null;
  /** Display name used in the UI. */
  name: string;
  /** Name used by the geometry source (world-atlas / Natural Earth), used as a join fallback. */
  geoName: string;
  /**
   * Extra geometry-source names whose shapes are drawn as part of this territory
   * (e.g. Somalia includes Natural Earth's separate "Somaliland" polygon). See docs/DATA.md.
   */
  geoMerge: string[];
  /** False for territories that are not UN member states (e.g. Western Sahara). */
  unMember: boolean;
}

export type IndicatorValues = Partial<Record<CategoryKey, number>>;

export interface DatasetMeta {
  id: string;
  label: string;
  /** Human label for the whole mapped area, used in benchmarks ("vs Africa"). */
  scopeLabel: string;
  referenceYear: number;
  placeholder: boolean;
  units: Partial<Record<CategoryKey, string>>;
  sources: string[];
  /** Dataset-specific notes shown with the sources (e.g. how disputed territories are counted). */
  notes?: string[];
  disclaimer: string;
}

export interface Dataset {
  meta: DatasetMeta;
  /** Territories in display order. */
  territories: Territory[];
  byCode: ReadonlyMap<Iso3, Territory>;
  /** Indicator values per territory. A missing key means "no data", never zero. */
  values: ReadonlyMap<Iso3, IndicatorValues>;
}

/** Fixed world reference values. Additive categories are totals; intensive ones are averages. */
export type WorldBenchmarks = IndicatorValues & { countries: number };

export type Pattern = "solid" | "stripes" | "dots";

export interface Group {
  id: string;
  name: string;
  /** Concrete CSS color string (hex or oklch), never a CSS variable, so exports render correctly. */
  color: string;
  pattern: Pattern;
}

export type BenchMode = "scope" | "world" | "both";

export interface CategorySetting {
  on: boolean;
  agg: Aggregation;
}

/** Everything a user edits. Serializable to JSON (save/load, localStorage, share links). */
export interface Project {
  version: 1;
  mapId: string;
  datasetId: string;
  title: string;
  caption: string;
  /** Legend order. */
  groups: Group[];
  /** Territory -> group id. A territory belongs to at most one group. */
  members: Record<Iso3, string>;
  categories: Record<CategoryKey, CategorySetting>;
  /** Category shown as the one-number summary on each legend row. */
  headline: CategoryKey;
  bench: BenchMode;
}
