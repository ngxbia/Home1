import type { Aggregation, CategoryKey, CategoryKind } from "./types";

export interface CategoryDef {
  key: CategoryKey;
  label: string;
  kind: CategoryKind;
  defaultAgg: Aggregation;
  /** Aggregations the UI may offer. Intensive data is never summable. */
  allowedAggs: readonly Aggregation[];
  /** Unit suffix used when showing differences ("+2.3 yrs"). */
  deltaUnit: string;
  format: (v: number) => string;
}

const ADDITIVE_AGGS: readonly Aggregation[] = ["sum", "avg", "range"];
const INTENSIVE_AGGS: readonly Aggregation[] = ["wavg", "avg", "range"];

export const CATEGORIES: Record<CategoryKey, CategoryDef> = {
  pop: {
    key: "pop",
    label: "Population",
    kind: "additive",
    defaultAgg: "sum",
    allowedAggs: ADDITIVE_AGGS,
    deltaUnit: "M",
    format: (v) => (v >= 1000 ? (v / 1000).toFixed(2) + "B" : v.toFixed(1) + "M"),
  },
  growth: {
    key: "growth",
    label: "Pop. growth",
    kind: "intensive",
    defaultAgg: "wavg",
    allowedAggs: INTENSIVE_AGGS,
    deltaUnit: " pts",
    format: (v) => v.toFixed(1) + "%/yr",
  },
  gdp: {
    key: "gdp",
    label: "GDP",
    kind: "additive",
    defaultAgg: "sum",
    allowedAggs: ADDITIVE_AGGS,
    deltaUnit: "B",
    format: (v) => (v >= 1000 ? "$" + (v / 1000).toFixed(2) + "T" : "$" + Math.round(v) + "B"),
  },
  life: {
    key: "life",
    label: "Life expectancy",
    kind: "intensive",
    defaultAgg: "wavg",
    allowedAggs: INTENSIVE_AGGS,
    deltaUnit: " yrs",
    format: (v) => v.toFixed(1) + " yrs",
  },
  area: {
    key: "area",
    label: "Land area",
    kind: "additive",
    defaultAgg: "sum",
    allowedAggs: ADDITIVE_AGGS,
    deltaUnit: "k km²",
    format: (v) => (v >= 1000 ? (v / 1000).toFixed(2) + "M km²" : Math.round(v) + "k km²"),
  },
  lakes: {
    key: "lakes",
    label: "Freshwater lakes",
    kind: "count",
    defaultAgg: "sum",
    allowedAggs: ADDITIVE_AGGS,
    deltaUnit: "",
    format: (v) => String(Math.round(v)),
  },
};

/** Display order, matching the prototype. */
export const CATEGORY_ORDER: readonly CategoryKey[] = ["pop", "growth", "gdp", "life", "area", "lakes"];

export const AGG_LABELS: Record<Aggregation, string> = {
  sum: "Sum",
  avg: "Average",
  wavg: "Pop-weighted avg",
  range: "Min–max",
};

export function isAllowed(cat: CategoryKey, how: Aggregation): boolean {
  return CATEGORIES[cat].allowedAggs.includes(how);
}

/** Returns `how` if it is valid for the category, otherwise the category's default. */
export function sanitizeAgg(cat: CategoryKey, how: Aggregation): Aggregation {
  return isAllowed(cat, how) ? how : CATEGORIES[cat].defaultAgg;
}
