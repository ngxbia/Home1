import { aggregate, gdpPerCapita, gdpPerCapitaRank, maxMember, rankOf, scalar } from "../domain/aggregate";
import {
  groupComparisons,
  scopeGdpPerCapita,
  territoryComparisons,
  worldGdpPerCapita,
  worldReference,
} from "../domain/benchmarks";
import { AGG_LABELS, CATEGORIES } from "../domain/categories";
import { allCodes, unitName, valueOf } from "../domain/dataset";
import { formatAgg, formatComparison, formatCoverage, formatUsd, formatValue } from "../domain/format";
import { enabledCategories, membersOf, treeOrder, unitsOf } from "../domain/project";
import type { BenchMode, CategoryKey, Dataset, Group, Iso3, Project, WorldBenchmarks } from "../domain/types";

/**
 * View models: turn domain results into the strings components render.
 * No maths happens here beyond picking which domain function to call; that keeps
 * components dumb and lets these be unit-tested.
 */

/** One piece of a comparison line; world comparisons are emphasised, as in the prototype. */
export interface Part {
  text: string;
  strong?: boolean;
}

export interface StatCardVM {
  cat: CategoryKey | "gdpPerCapita";
  label: string;
  /** e.g. "#3/50" in the territory view. */
  rank?: string;
  value: string;
  parts: Part[];
  /** "4 of 6 with data" when coverage is partial. */
  coverage: string;
}

/** Inline style for a swatch/bar fill (longhand properties only, so React never mixes shorthand and longhand). */
export function swatchStyle(g: Pick<Group, "color" | "pattern">): { backgroundColor: string; backgroundImage?: string; backgroundSize?: string } {
  if (g.pattern === "solid") return { backgroundColor: g.color };
  return { backgroundColor: "#fff", backgroundImage: swatchCss(g), backgroundSize: g.pattern === "dots" ? "6px 6px" : undefined };
}

/** CSS background for a legend swatch (the SVG map uses <pattern>s instead). */
export function swatchCss(g: Pick<Group, "color" | "pattern">): string {
  if (g.pattern === "stripes") return `repeating-linear-gradient(45deg,#fff 0 2px,${g.color} 2px 5px)`;
  if (g.pattern === "dots") return `radial-gradient(${g.color} 1.2px,#fff 1.3px)`;
  return g.color;
}

export function benchLabel(mode: BenchMode, scopeLabel: string): string {
  return mode === "scope" ? `vs ${scopeLabel}` : mode === "world" ? "vs World" : "Both";
}

/** The one-number summary on a legend / overview row. */
export function headlineValue(ds: Dataset, p: Project, codes: readonly Iso3[]): string {
  const cat = p.headline;
  return formatAgg(cat, aggregate(ds, codes, cat, p.categories[cat].agg));
}

const nameOf = (ds: Dataset, code: Iso3) => unitName(ds, code, false);

/** Group view: one stat card per enabled category. */
export function groupStatCard(
  ds: Dataset,
  world: WorldBenchmarks,
  p: Project,
  cat: CategoryKey,
  codes: readonly Iso3[],
): StatCardVM {
  const how = p.categories[cat].agg;
  const r = aggregate(ds, codes, cat, how);
  const parts: Part[] = [];
  if (r?.kind === "range") {
    parts.push({ text: `low ${nameOf(ds, r.minCode)} · high ${nameOf(ds, r.maxCode)}` });
  } else if (r) {
    for (const c of groupComparisons(ds, world, cat, how, r.value, p.bench)) {
      parts.push({ text: formatComparison(cat, c, ds.meta.scopeLabel), strong: c.ref === "world" });
    }
    if (how === "sum" && CATEGORIES[cat].kind === "count") {
      const m = maxMember(ds, codes, cat);
      if (m) parts.push({ text: `max: ${nameOf(ds, m.code)} (${formatValue(cat, m.value)})` });
    }
  }
  return {
    cat,
    label: `${CATEGORIES[cat].label} · ${AGG_LABELS[how]}`,
    value: formatAgg(cat, r),
    parts,
    // No member has data (e.g. only part of a split country): say so rather than show a bare dash.
    coverage: r ? formatCoverage(r) : codes.length ? `0 of ${codes.length} with data` : "",
  };
}

function gdpPcRefs(ds: Dataset, world: WorldBenchmarks, bench: BenchMode): Part[] {
  const parts: Part[] = [];
  const scope = scopeGdpPerCapita(ds);
  const wld = worldGdpPerCapita(world);
  if (bench !== "world" && scope !== null) parts.push({ text: `${ds.meta.scopeLabel} ${formatUsd(scope)}` });
  if (bench !== "scope" && wld !== null) parts.push({ text: `World ${formatUsd(wld)}`, strong: true });
  return parts;
}

/** GDP per capita (Σgdp ÷ Σpop) card, when both categories are enabled and computable. */
export function groupGdpPerCapitaCard(
  ds: Dataset,
  world: WorldBenchmarks,
  p: Project,
  codes: readonly Iso3[],
): StatCardVM | null {
  if (!p.categories.pop.on || !p.categories.gdp.on) return null;
  const pc = gdpPerCapita(ds, codes);
  if (!pc) return null;
  return {
    cat: "gdpPerCapita",
    label: "GDP per capita · Σ÷Σ",
    value: formatUsd(pc.value),
    parts: gdpPcRefs(ds, world, p.bench),
    coverage: formatCoverage(pc),
  };
}

/** Territory view: value, rank and comparisons vs group / scope / world. */
export function territoryStatCard(
  ds: Dataset,
  world: WorldBenchmarks,
  p: Project,
  code: Iso3,
  cat: CategoryKey,
): StatCardVM {
  const v = valueOf(ds, code, cat);
  const gid = p.members[code];
  const groupCodes = gid ? membersOf(p, ds, gid) : null;
  // Ranks compare countries; a subdivision is never ranked against whole countries.
  const rank = ds.subByCode.has(code) ? null : rankOf(ds, cat, code);
  return {
    cat,
    label: CATEGORIES[cat].label,
    rank: rank ? `#${rank.rank}/${rank.of}` : undefined,
    value: v === undefined ? "—" : formatValue(cat, v),
    parts: territoryComparisons(ds, world, code, cat, groupCodes, p.bench).map((c) => ({
      text: formatComparison(cat, c, ds.meta.scopeLabel),
      strong: c.ref === "world",
    })),
    coverage: "",
  };
}

export function territoryGdpPerCapitaCard(
  ds: Dataset,
  world: WorldBenchmarks,
  p: Project,
  code: Iso3,
): StatCardVM | null {
  if (!p.categories.pop.on || !p.categories.gdp.on) return null;
  const pc = gdpPerCapita(ds, [code]);
  if (!pc) return null;
  const rank = ds.subByCode.has(code) ? null : gdpPerCapitaRank(ds, code);
  return {
    cat: "gdpPerCapita",
    label: "GDP per capita",
    rank: rank ? `#${rank.rank}/${rank.of}` : undefined,
    value: formatUsd(pc.value),
    parts: gdpPcRefs(ds, world, p.bench),
    coverage: "",
  };
}

/** Bar lengths (0–100%) for the compare charts; null values get no bar, tiny values a visible sliver. */
export function barPercents(values: readonly (number | null)[]): number[] {
  const max = Math.max(0, ...values.map((v) => v ?? 0));
  return values.map((v) => (v === null || v <= 0 || max === 0 ? 0 : Math.max(2, (v / max) * 100)));
}

export interface CompareCell {
  value: string;
  sub: string[];
}

export interface CompareRow {
  label: string;
  cells: CompareCell[];
  scope: string;
  world: string;
}

/** Rows of the compare table (columns = polities in legend tree order): one per enabled category, GDP per capita, territory count. */
export function compareTable(ds: Dataset, wb: WorldBenchmarks, p: Project): CompareRow[] {
  const groupsCodes = treeOrder(p).map(({ group: g }) => membersOf(p, ds, g.id));
  const rows: CompareRow[] = [];
  for (const cat of enabledCategories(p)) {
    const how = p.categories[cat].agg;
    const scopeR = aggregate(ds, allCodes(ds), cat, how);
    const worldV = worldReference(wb, cat, how);
    rows.push({
      label: `${CATEGORIES[cat].label} · ${AGG_LABELS[how]}`,
      cells: groupsCodes.map((codes) => {
        const r = aggregate(ds, codes, cat, how);
        const v = scalar(r);
        // Shares only (sums of additive/count data); the engine decides which comparisons are shares.
        const sub =
          v === null
            ? []
            : groupComparisons(ds, wb, cat, how, v, "both")
                .filter((c) => c.kind === "share")
                .map((c) => formatComparison(cat, c, ds.meta.scopeLabel));
        const cov = formatCoverage(r);
        return { value: formatAgg(cat, r), sub: cov ? [...sub, cov] : sub };
      }),
      scope: formatAgg(cat, scopeR),
      world: worldV === null ? "—" : formatValue(cat, worldV),
    });
  }
  if (p.categories.pop.on && p.categories.gdp.on) {
    const scope = scopeGdpPerCapita(ds);
    const wld = worldGdpPerCapita(wb);
    rows.push({
      label: "GDP per capita · Σ÷Σ",
      cells: groupsCodes.map((codes) => {
        const pc = gdpPerCapita(ds, codes);
        return { value: pc ? formatUsd(pc.value) : "—", sub: [] };
      }),
      scope: scope === null ? "—" : formatUsd(scope),
      world: wld === null ? "—" : formatUsd(wld),
    });
  }
  rows.push({
    label: "Territories",
    cells: treeOrder(p).map(({ group: g }) => ({ value: String(unitsOf(p, ds, g.id).length), sub: [] })),
    scope: String(ds.territories.length),
    world: String(wb.countries),
  });
  return rows;
}

/** Bars for one category in the compare dialog (ranges have no single value, so no chart). */
export function compareChart(ds: Dataset, p: Project, cat: CategoryKey) {
  const how = p.categories[cat].agg;
  if (how === "range") return null;
  const order = treeOrder(p);
  const results = order.map(({ group: g }) => aggregate(ds, membersOf(p, ds, g.id), cat, how));
  const pct = barPercents(results.map(scalar));
  return {
    label: `${CATEGORIES[cat].label} · ${AGG_LABELS[how]}`,
    bars: order.map(({ group: g, depth }, i) => ({ group: g, depth, percent: pct[i]!, value: formatAgg(cat, results[i] ?? null) })),
  };
}
