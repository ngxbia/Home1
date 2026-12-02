import { aggregate, gdpPerCapita, scalar, GDP_PER_CAPITA_SCALE } from "./aggregate";
import { CATEGORIES } from "./categories";
import { allCodes, valueOf } from "./dataset";
import type { Aggregation, BenchMode, CategoryKey, Dataset, Iso3, WorldBenchmarks } from "./types";

/**
 * How a number is compared with a reference:
 *  - share: the value is a part of the reference total ("12.4% of Africa").
 *           Used only for Sum of additive/count data.
 *  - delta: the value is a level compared with the reference level ("+2.3 yrs vs World").
 *           Used for every mean (avg, wavg) and for all intensive data.
 * Ranges get no comparison.
 */
export type RefKey = "group" | "scope" | "world";

export type Comparison =
  | { ref: RefKey; kind: "share"; ratio: number }
  | { ref: RefKey; kind: "delta"; delta: number };

export function comparisonKind(cat: CategoryKey, how: Aggregation): "share" | "delta" | null {
  if (how === "range") return null;
  if (how === "sum" && CATEGORIES[cat].kind !== "intensive") return "share";
  return "delta";
}

/** Reference value for the whole mapped scope (e.g. all of Africa) under the same aggregation. */
export function scopeReference(ds: Dataset, cat: CategoryKey, how: Aggregation): number | null {
  return scalar(aggregate(ds, allCodes(ds), cat, how));
}

/**
 * World reference under a given aggregation.
 * Benchmarks store totals for additive data and averages for intensive data, so a
 * plain "avg" of an additive category compares with the world total ÷ number of countries
 * (the prototype compared a mean country population with the world total — fixed here).
 */
export function worldReference(world: WorldBenchmarks, cat: CategoryKey, how: Aggregation): number | null {
  const v = world[cat];
  if (v === undefined || how === "range") return null;
  if (CATEGORIES[cat].kind === "intensive") return v; // stored as an average already
  if (how === "sum") return v;
  if (how === "avg") return v / world.countries;
  return null; // wavg of additive data has no sensible world reference
}

function compareTo(ref: RefKey, kind: "share" | "delta", value: number, refValue: number | null): Comparison | null {
  if (refValue === null) return null;
  if (kind === "share") return refValue === 0 ? null : { ref, kind, ratio: value / refValue };
  return { ref, kind, delta: value - refValue };
}

const wants = (bench: BenchMode, ref: "scope" | "world") => bench === "both" || bench === ref;

/** Comparisons for a group aggregate, in display order (scope, then world). */
export function groupComparisons(
  ds: Dataset,
  world: WorldBenchmarks,
  cat: CategoryKey,
  how: Aggregation,
  value: number,
  bench: BenchMode,
): Comparison[] {
  const kind = comparisonKind(cat, how);
  if (!kind) return [];
  const out: Comparison[] = [];
  if (wants(bench, "scope")) {
    const c = compareTo("scope", kind, value, scopeReference(ds, cat, how));
    if (c) out.push(c);
  }
  if (wants(bench, "world")) {
    const c = compareTo("world", kind, value, worldReference(world, cat, how));
    if (c) out.push(c);
  }
  return out;
}

/**
 * Comparisons for a single territory's value: vs its group, vs scope, vs world.
 * Additive → share of the totals; intensive → difference from the weighted means.
 * (The prototype treated population growth as additive here — fixed.)
 */
export function territoryComparisons(
  ds: Dataset,
  world: WorldBenchmarks,
  code: Iso3,
  cat: CategoryKey,
  groupCodes: readonly Iso3[] | null,
  bench: BenchMode,
): Comparison[] {
  const v = valueOf(ds, code, cat);
  if (v === undefined) return [];
  const intensive = CATEGORIES[cat].kind === "intensive";
  const how: Aggregation = intensive ? "wavg" : "sum";
  const kind = intensive ? "delta" : "share";
  const out: Comparison[] = [];
  if (groupCodes && groupCodes.length) {
    const c = compareTo("group", kind, v, scalar(aggregate(ds, groupCodes, cat, how)));
    if (c) out.push(c);
  }
  if (wants(bench, "scope")) {
    const c = compareTo("scope", kind, v, scopeReference(ds, cat, how));
    if (c) out.push(c);
  }
  if (wants(bench, "world")) {
    const c = compareTo("world", kind, v, worldReference(world, cat, how));
    if (c) out.push(c);
  }
  return out;
}

export function worldGdpPerCapita(world: WorldBenchmarks): number | null {
  return world.gdp !== undefined && world.pop ? (world.gdp / world.pop) * GDP_PER_CAPITA_SCALE : null;
}

export function scopeGdpPerCapita(ds: Dataset): number | null {
  return gdpPerCapita(ds, allCodes(ds))?.value ?? null;
}
