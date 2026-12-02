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

/** A first-level subdivision (province, state, region…) a country can be split into. */
export interface Subdivision {
  /** ISO 3166-2 code where available ("NG-LA"), otherwise a Natural Earth admin-1 code. */
  code: string;
  /** The country it belongs to. */
  iso3: Iso3;
  name: string;
  /** "State", "Province", "Region"… as published. */
  type: string;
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
  /** Subdivisions per country (only countries that can be split). */
  subdivisions: ReadonlyMap<Iso3, readonly Subdivision[]>;
  subByCode: ReadonlyMap<string, Subdivision>;
  /** Indicator values per territory or subdivision code. A missing key means "no data", never zero. */
  values: ReadonlyMap<Iso3, IndicatorValues>;
}

/** Fixed world reference values. Additive categories are totals; intensive ones are averages. */
export type WorldBenchmarks = IndicatorValues & { countries: number };

export type Pattern = "solid" | "stripes" | "dots";

/**
 * - polity:        an ordinary polity; owns territories.
 * - confederation: a large polity made of member polities; members are drawn in shades of its colour.
 * - union:         a grouping of sovereign polities; members keep their own colour, tinted toward the union's.
 * Confederations and unions may also own territories directly and may nest (e.g. a union of confederations).
 */
export type PolityKind = "polity" | "confederation" | "union";

/**
 * A legend entry ("polity" in the UI; `Group` in code). Polities form a forest:
 * each has at most one parent, which must be a confederation or union.
 */
export interface Group {
  id: string;
  name: string;
  /** Concrete CSS color string (hex or oklch), never a CSS variable, so exports render correctly. */
  color: string;
  pattern: Pattern;
  kind: PolityKind;
  /** The confederation or union this polity belongs to, or null for a top-level polity. */
  parentId: string | null;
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
  /** Legend order (siblings are shown in this order under their parent). */
  groups: Group[];
  /**
   * Map unit -> the polity that directly owns it. A unit is a country, or one of its subdivisions
   * when the country is split. Each unit belongs to at most one polity.
   */
  members: Record<Iso3, string>;
  /** Countries currently shown as their subdivisions (provinces, states…). */
  split: Iso3[];
  categories: Record<CategoryKey, CategorySetting>;
  /** Category shown as the one-number summary on each legend row. */
  headline: CategoryKey;
  bench: BenchMode;
}
