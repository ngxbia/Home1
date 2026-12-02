import type { AggResult } from "./aggregate";
import type { Comparison } from "./benchmarks";
import { CATEGORIES } from "./categories";
import type { CategoryKey } from "./types";

const MINUS = "−";

/** "12.4%", or two decimals below 0.5% so small shares don't read as "0.0%". */
export function formatShare(ratio: number): string {
  const p = ratio * 100;
  return p.toFixed(p < 0.5 ? 2 : 1) + "%";
}

export function formatDelta(cat: CategoryKey, delta: number): string {
  const unit = CATEGORIES[cat].deltaUnit;
  return (delta >= 0 ? "+" : MINUS) + Math.abs(delta).toFixed(1) + unit;
}

export function formatValue(cat: CategoryKey, v: number): string {
  return CATEGORIES[cat].format(v);
}

/** "—" for no data, "a – b" for ranges. */
export function formatAgg(cat: CategoryKey, r: AggResult | null): string {
  if (!r) return "—";
  if (r.kind === "range") return `${formatValue(cat, r.min)} – ${formatValue(cat, r.max)}`;
  return formatValue(cat, r.value);
}

export function formatUsd(v: number): string {
  return "$" + Math.round(v).toLocaleString("en-US");
}

const REF_LABEL = { group: "polity", world: "World" } as const;

/** "12.4% of Africa", "+2.3 yrs vs World". `scopeLabel` names the mapped area. */
export function formatComparison(cat: CategoryKey, c: Comparison, scopeLabel: string): string {
  const where = c.ref === "scope" ? scopeLabel : REF_LABEL[c.ref];
  return c.kind === "share" ? `${formatShare(c.ratio)} of ${where}` : `${formatDelta(cat, c.delta)} vs ${where}`;
}

/** "4 of 6 with data" when coverage is partial, else "". */
export function formatCoverage(r: { n: number; of: number } | null): string {
  return r && r.n < r.of ? `${r.n} of ${r.of} with data` : "";
}
