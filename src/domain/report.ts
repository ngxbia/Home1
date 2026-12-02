import { aggregate, gdpPerCapita, scalar } from "./aggregate";
import { scopeGdpPerCapita, scopeReference, worldGdpPerCapita } from "./benchmarks";
import { AGG_LABELS, CATEGORIES } from "./categories";
import { formatAgg, formatShare, formatUsd, formatValue } from "./format";
import { enabledCategories, membersOf } from "./project";
import type { Dataset, Project, WorldBenchmarks } from "./types";

/**
 * Outputs derived from a project: CSV export, the deterministic commentary
 * used when AI is unavailable, and the payload/prompt sent to the AI endpoint.
 */

const csvCell = (x: string | number) => {
  let s = String(x);
  // User-typed text starting with = + - @ would run as a formula in Excel/Sheets.
  if (typeof x === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

/** One row per group; numbers are raw (unformatted) so spreadsheets can use them. */
export function groupStatsCsv(ds: Dataset, p: Project): string {
  const cats = enabledCategories(p);
  const rows: (string | number)[][] = [
    ["Group", "Territories", ...cats.map((c) => `${CATEGORIES[c].label} (${AGG_LABELS[p.categories[c].agg]})`)],
  ];
  for (const g of p.groups) {
    const codes = membersOf(p, ds, g.id);
    rows.push([
      g.name,
      codes.length,
      ...cats.map((c) => {
        const r = aggregate(ds, codes, c, p.categories[c].agg);
        if (!r) return "";
        return r.kind === "range" ? `${round2(r.min)}–${round2(r.max)}` : round2(r.value);
      }),
    ]);
  }
  rows.push([]);
  rows.push(["Disclaimer", ds.meta.disclaimer]);
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Deterministic, data-only commentary (no AI). Mirrors the prototype's preset text. */
export function presetCommentary(ds: Dataset, world: WorldBenchmarks, p: Project): string {
  const gs = p.groups.map((g) => ({ g, codes: membersOf(p, ds, g.id) })).filter((x) => x.codes.length);
  if (!gs.length) return "No populated groups yet — assign territories to legend groups to generate commentary.";
  const val = (codes: string[], cat: "pop" | "gdp" | "life", how: "sum" | "wavg") =>
    scalar(aggregate(ds, codes, cat, how)) ?? 0;
  const by = (cat: "pop" | "gdp" | "life", how: "sum" | "wavg") =>
    [...gs].sort((a, b) => val(b.codes, cat, how) - val(a.codes, cat, how));
  const scope = ds.meta.scopeLabel;
  const s: string[] = [];

  const p0 = by("pop", "sum")[0]!;
  const scopePop = scopeReference(ds, "pop", "sum");
  const popV = val(p0.codes, "pop", "sum");
  s.push(
    `${p0.g.name} is the most populous grouping at ${formatValue("pop", popV)}` +
      (scopePop ? ` (${formatShare(popV / scopePop)} of ${scope}).` : "."),
  );

  const e = by("gdp", "sum");
  const top = e[0]!;
  const bottom = e[e.length - 1]!;
  const topV = val(top.codes, "gdp", "sum");
  const bottomV = val(bottom.codes, "gdp", "sum");
  s.push(
    `${top.g.name} leads on output with ${formatValue("gdp", topV)}` +
      (e.length > 1 && bottomV > 0 ? `, roughly ${(topV / bottomV).toFixed(1)}× ${bottom.g.name}.` : "."),
  );

  const l = by("life", "wavg");
  if (l.length > 1 && world.life !== undefined) {
    const lo = l[l.length - 1]!;
    const hi = l[0]!;
    s.push(
      `Population-weighted life expectancy spans ${formatValue("life", val(lo.codes, "life", "wavg"))} (${lo.g.name}) ` +
        `to ${formatValue("life", val(hi.codes, "life", "wavg"))} (${hi.g.name}), against a world average of ${formatValue("life", world.life)}.`,
    );
  }

  const pcs = gs
    .map((x) => ({ name: x.g.name, v: gdpPerCapita(ds, x.codes)?.value }))
    .filter((x): x is { name: string; v: number } => x.v !== undefined)
    .sort((a, b) => b.v - a.v);
  const wpc = worldGdpPerCapita(world);
  if (pcs.length > 1) {
    const lo = pcs[pcs.length - 1]!;
    const hi = pcs[0]!;
    const below = wpc !== null && hi.v < wpc;
    s.push(
      `GDP per capita runs from ${formatUsd(lo.v)} (${lo.name}) to ${formatUsd(hi.v)} (${hi.name})` +
        (wpc !== null ? (below ? `, all below the world average of ${formatUsd(wpc)}.` : `; the world average is ${formatUsd(wpc)}.`) : "."),
    );
  }
  return s.join(" ");
}

/** Compact, unit-labelled summary of every group — the only data the AI endpoint receives. */
export function commentaryPayload(ds: Dataset, world: WorldBenchmarks, p: Project) {
  const cats = enabledCategories(p);
  return {
    scope: ds.meta.scopeLabel,
    referenceYear: ds.meta.referenceYear,
    placeholderData: ds.meta.placeholder,
    units: ds.meta.units,
    groups: p.groups.map((g) => {
      const codes = membersOf(p, ds, g.id);
      const stats: Record<string, string> = {};
      for (const c of cats) {
        stats[`${CATEGORIES[c].label} (${AGG_LABELS[p.categories[c].agg]})`] = formatAgg(c, aggregate(ds, codes, c, p.categories[c].agg));
      }
      const pc = gdpPerCapita(ds, codes);
      if (pc) stats["GDP per capita"] = formatUsd(pc.value);
      return { group: g.name, territories: codes.map((c) => ds.byCode.get(c)?.name ?? c), stats };
    }),
    context: {
      [ds.meta.scopeLabel]: {
        population: formatAgg("pop", aggregate(ds, ds.territories.map((t) => t.iso3), "pop", "sum")),
        gdpPerCapita: (() => {
          const v = scopeGdpPerCapita(ds);
          return v === null ? null : formatUsd(v);
        })(),
      },
      World: {
        population: world.pop !== undefined ? formatValue("pop", world.pop) : null,
        lifeExpectancy: world.life !== undefined ? formatValue("life", world.life) : null,
        gdpPerCapita: (() => {
          const v = worldGdpPerCapita(world);
          return v === null ? null : formatUsd(v);
        })(),
      },
    },
  };
}

export function commentaryPrompt(payload: ReturnType<typeof commentaryPayload>): string {
  return [
    `You are a concise, careful data analyst. Compare these user-defined groupings of territories in ${payload.scope}.`,
    "Write 4–6 plain sentences of comparative commentary: no headers, no lists, no markdown.",
    "Note contrasts in scale, prosperity and longevity. Do not speculate about causes you cannot see in the data.",
    payload.placeholderData
      ? "End by noting that the figures are placeholders and must be verified before citing."
      : `End by naming the reference year (${payload.referenceYear}).`,
    "",
    "Data (JSON):",
    JSON.stringify(payload),
  ].join("\n");
}
