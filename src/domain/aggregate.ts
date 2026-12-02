import { valueOf } from "./dataset";
import type { Aggregation, CategoryKey, Dataset, Iso3 } from "./types";

/**
 * Aggregation rules (see docs/PRD.md §Aggregations):
 *  - Additive data (population, GDP, area) defaults to Sum.
 *  - Intensive data (life expectancy, growth) defaults to a POPULATION-WEIGHTED mean.
 *    A plain mean of Nigeria + Seychelles life expectancy would be misleading.
 *  - Ratios across a group (GDP per capita) are always Σnumerator ÷ Σdenominator,
 *    never an average of per-country ratios.
 *  - Missing data is skipped and reported through `n` (members with data) vs `of` (members).
 */

export type AggResult =
  | { kind: "value"; value: number; n: number; of: number }
  | { kind: "range"; min: number; max: number; minCode: Iso3; maxCode: Iso3; n: number; of: number };

/** Returns null when the set is empty or no member has data for the category. */
export function aggregate(
  ds: Dataset,
  codes: readonly Iso3[],
  cat: CategoryKey,
  how: Aggregation,
  weightBy: CategoryKey = "pop",
): AggResult | null {
  const of = codes.length;
  const pts: { code: Iso3; v: number }[] = [];
  for (const code of codes) {
    const v = valueOf(ds, code, cat);
    if (v !== undefined) pts.push({ code, v });
  }
  if (pts.length === 0) return null;

  switch (how) {
    case "sum":
      return { kind: "value", value: pts.reduce((a, p) => a + p.v, 0), n: pts.length, of };
    case "avg":
      return { kind: "value", value: pts.reduce((a, p) => a + p.v, 0) / pts.length, n: pts.length, of };
    case "wavg": {
      let num = 0;
      let den = 0;
      let n = 0;
      for (const p of pts) {
        const w = valueOf(ds, p.code, weightBy);
        if (w === undefined || w <= 0) continue; // can't weight without a weight
        num += p.v * w;
        den += w;
        n++;
      }
      if (den === 0) return null;
      return { kind: "value", value: num / den, n, of };
    }
    case "range": {
      let lo = pts[0]!;
      let hi = pts[0]!;
      for (const p of pts) {
        if (p.v < lo.v) lo = p;
        if (p.v > hi.v) hi = p;
      }
      return { kind: "range", min: lo.v, max: hi.v, minCode: lo.code, maxCode: hi.code, n: pts.length, of };
    }
  }
}

/** Convenience: the numeric value of a non-range result, or null. */
export function scalar(r: AggResult | null): number | null {
  return r && r.kind === "value" ? r.value : null;
}

/**
 * Σnumerator ÷ Σdenominator × scale, over members that have both values.
 * GDP per capita in US$ = Σgdp($B) ÷ Σpop(M) × 1000.
 */
export function ratioOfSums(
  ds: Dataset,
  codes: readonly Iso3[],
  numerator: CategoryKey,
  denominator: CategoryKey,
  scale = 1,
): { value: number; n: number; of: number } | null {
  let num = 0;
  let den = 0;
  let n = 0;
  for (const code of codes) {
    const a = valueOf(ds, code, numerator);
    const b = valueOf(ds, code, denominator);
    if (a === undefined || b === undefined) continue;
    num += a;
    den += b;
    n++;
  }
  if (n === 0 || den === 0) return null;
  return { value: (num / den) * scale, n, of: codes.length };
}

export const GDP_PER_CAPITA_SCALE = 1000; // $B / M people -> $ per person

export function gdpPerCapita(ds: Dataset, codes: readonly Iso3[]) {
  return ratioOfSums(ds, codes, "gdp", "pop", GDP_PER_CAPITA_SCALE);
}

/** Member with the largest value for a category (e.g. "max: Tanzania (22)"). */
export function maxMember(ds: Dataset, codes: readonly Iso3[], cat: CategoryKey): { code: Iso3; value: number } | null {
  let best: { code: Iso3; value: number } | null = null;
  for (const code of codes) {
    const v = valueOf(ds, code, cat);
    if (v !== undefined && (best === null || v > best.value)) best = { code, value: v };
  }
  return best;
}

/** 1-based rank, highest value first, among territories that have data. Ties share the better rank. */
export function rankOf(ds: Dataset, cat: CategoryKey, code: Iso3): { rank: number; of: number } | null {
  const v = valueOf(ds, code, cat);
  if (v === undefined) return null;
  let higher = 0;
  let of = 0;
  for (const t of ds.territories) {
    const x = valueOf(ds, t.iso3, cat);
    if (x === undefined) continue;
    of++;
    if (x > v) higher++;
  }
  return { rank: higher + 1, of };
}

/** Rank by GDP per capita (a derived ratio). */
export function gdpPerCapitaRank(ds: Dataset, code: Iso3): { rank: number; of: number } | null {
  const per = (c: Iso3) => {
    const g = valueOf(ds, c, "gdp");
    const p = valueOf(ds, c, "pop");
    return g === undefined || p === undefined || p === 0 ? undefined : g / p;
  };
  const v = per(code);
  if (v === undefined) return null;
  let higher = 0;
  let of = 0;
  for (const t of ds.territories) {
    const x = per(t.iso3);
    if (x === undefined) continue;
    of++;
    if (x > v) higher++;
  }
  return { rank: higher + 1, of };
}
