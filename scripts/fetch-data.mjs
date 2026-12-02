#!/usr/bin/env node
/**
 * Builds the real-data indicator set the app uses.
 *
 *   node scripts/fetch-data.mjs [--year 2023]
 *
 * Countries: World Bank World Development Indicators (CC BY 4.0), via api.worldbank.org.
 *   Each value is for the reference year; where a country has no value that year, the latest
 *   earlier value (back to year-5) is used and listed in the metadata notes. No value = left empty.
 * Provinces: population only (reference year 2015 or later, totals within 25% of the national figure), from OCHA's Common Operational Datasets – Population Statistics
 *   ("Global – Subnational Population Statistics", HDX, CC BY), for countries whose admin-1
 *   units match ours one-to-one by name (spelling variants listed below, reviewed by hand).
 * Freshwater lakes: no real source chosen yet (roadmap ❓), so the column is left empty.
 *
 * Writes data/indicators/africa-wb.csv, africa-wb.meta.json and world-benchmarks-wb.json.
 * Raw responses are cached in data/raw/ (gitignored).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { csvFormat, csvParse } from "d3-dsv";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = join(ROOT, "data/raw");
const argYear = process.argv.indexOf("--year");
const YEAR = argYear > 0 ? Number(process.argv[argYear + 1]) : 2023;
const LOOKBACK = 5;

/** World Bank indicator → our category, with the unit conversion from docs/DATA.md. */
const INDICATORS = {
  pop: { code: "SP.POP.TOTL", scale: 1e-6 }, // millions
  gdp: { code: "NY.GDP.MKTP.CD", scale: 1e-9 }, // US$ billions, current
  life: { code: "SP.DYN.LE00.IN", scale: 1 }, // years
  area: { code: "AG.LND.TOTL.K2", scale: 1e-3 }, // thousand km²
  growth: { code: "SP.POP.GROW", scale: 1 }, // % per year
};

const HDX_PACKAGE = "https://data.humdata.org/api/3/action/package_show?id=cod-ps-global";

/**
 * Province names that differ only in spelling between Natural Earth (left) and OCHA COD-PS (right).
 * Reviewed by hand; only countries with the same number of units are eligible.
 */
const ALIASES = {
  BEN: { Atakora: "Atacora", Kouffo: "Couffo" },
  CAF: { "Nana-Grébizi": "Nana Gribizi" },
  CMR: { Southwest: "South-West", Northwest: "North-West" },
  DJI: { "Ali Sabieh": "Ali Sabeh", Dikhil: "Dilkhil" },
  EGY: {
    "Kafr el-Sheikh": "Kafr El-Shikh", Beheira: "Behera", Asyut: "Asyout", "Al Sharqia": "Sharkia",
    Faiyum: "Fayoum", Qalyubia: "Kalyoubia", Sohag: "Suhag", Monufia: "Menoufia", Minya: "Menia",
  },
  ERI: { "Southern Red Sea": "Debubawi Keih Bahri", "Northern Red Sea": "Semienawi Keih Bahri" },
  LBR: { "River Cess": "Rivercess" },
  MRT: { "Tiris Zemmour": "Tris-Zemmour", Guidimaka: "Guidimakha", "Hodh Ech Chargui": "Hodh El Chargi" },
  SLE: { "Western Area": "Western" },
  RWA: { Kigali: "Kigali City" },
  TGO: { Centre: "Centrale" },
  ZMB: { Northwestern: "NORTH-WESTERN" },
};
/** Countries whose Natural Earth units don't correspond to COD-PS units despite equal counts. */
const SKIP = new Set(["MDG", "MLI"]);
/** Province figures older than this are not mixed with current national figures. */
const MIN_PROVINCE_YEAR = 2015;

async function getText(url, cacheName) {
  const cached = cacheName && join(RAW, cacheName);
  if (cached && existsSync(cached)) return readFileSync(cached, "utf8");
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (cached) {
        mkdirSync(RAW, { recursive: true });
        writeFileSync(cached, text);
      }
      return text;
    } catch (e) {
      if (attempt >= 4) throw new Error(`${url}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}

async function worldBank(code) {
  const url = `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&date=${YEAR - LOOKBACK}:${YEAR}&per_page=20000`;
  const json = JSON.parse(await getText(url, `wb-${code}-${YEAR}.json`));
  if (!Array.isArray(json) || !Array.isArray(json[1])) throw new Error(`unexpected World Bank response for ${code}`);
  /** iso3 → [{year, value}] newest first */
  const out = new Map();
  for (const r of json[1]) {
    if (r.value === null || !r.countryiso3code) continue;
    const list = out.get(r.countryiso3code) ?? [];
    list.push({ year: Number(r.date), value: r.value });
    out.set(r.countryiso3code, list);
  }
  for (const list of out.values()) list.sort((a, b) => b.year - a.year);
  return out;
}

const norm = (s) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[`'’\-_/.,()]/g, " ")
    .replace(/\b(region|state|province|governorate|district|prefecture|county|department|departement|wilaya|municipality|of|the|and|et|de|du|des|la|le|al|el|ar|as|ash|ad|an|at|az)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Province populations must add up to within this ratio of the national World Bank figure. */
const MAX_DRIFT = 0.25;

async function provincePopulations(subdivisions, nationalPop) {
  const pkg = JSON.parse(await getText(HDX_PACKAGE, "hdx-cod-ps-global.json"));
  const res = pkg.result.resources.find((r) => r.name === "cod_population_admin1.csv");
  if (!res) throw new Error("HDX: cod_population_admin1.csv not found");
  const rows = csvParse((await getText(res.url, "hdx-cod_population_admin1.csv")).replace(/^﻿/, ""));
  /** iso3 → pcode → {name, pop, year, source} (totals only: all genders, all ages) */
  const totals = new Map();
  for (const r of rows) {
    if (!/^t/i.test(r.Population_group ?? "") || r.Age_range !== "all" || !["all", "t"].includes(r.Gender)) continue;
    const m = totals.get(r.ISO3) ?? new Map();
    m.set(r.ADM1_PCODE, { name: r.ADM1_NAME, pop: Number(r.Population), year: r.Reference_year, source: r.Source });
    totals.set(r.ISO3, m);
  }
  const byCountry = new Map();
  for (const s of subdivisions) byCountry.set(s.iso3, [...(byCountry.get(s.iso3) ?? []), s]);

  const values = new Map(); // code → pop (millions)
  const used = [];
  const report = [];
  for (const [iso3, subs] of byCountry) {
    const theirs = totals.get(iso3);
    if (SKIP.has(iso3) || !theirs) {
      report.push(`${iso3}: ${SKIP.has(iso3) ? "skipped (units don't correspond)" : "no COD-PS admin-1 data"}`);
      continue;
    }
    if (theirs.size !== subs.length) {
      report.push(`${iso3}: ${subs.length} units here vs ${theirs.size} in COD-PS (different boundaries) — skipped`);
      continue;
    }
    const byName = new Map([...theirs.values()].map((v) => [norm(v.name), v]));
    const alias = ALIASES[iso3] ?? {};
    const pairs = subs.map((s) => [s, byName.get(norm(alias[s.name] ?? s.name))]);
    const taken = new Set(pairs.map(([, v]) => v).filter(Boolean));
    if (pairs.some(([, v]) => !v) || taken.size !== subs.length) {
      report.push(`${iso3}: names don't match one-to-one — skipped (${pairs.filter(([, v]) => !v).map(([s]) => s.name).join(", ")})`);
      continue;
    }
    const years = [...new Set(pairs.map(([, v]) => v.year))].join("/");
    const oldest = Math.min(...pairs.map(([, v]) => Number(v.year)));
    if (!(oldest >= MIN_PROVINCE_YEAR)) {
      report.push(`${iso3}: province figures from ${years}, older than ${MIN_PROVINCE_YEAR} — skipped`);
      continue;
    }
    const sum = pairs.reduce((a, [, v]) => a + v.pop / 1e6, 0);
    const national = nationalPop(iso3);
    if (!national || Math.abs(sum / national - 1) > MAX_DRIFT) {
      report.push(`${iso3}: province total ${sum.toFixed(1)}M vs national ${national?.toFixed(1)}M — inconsistent, skipped`);
      continue;
    }
    for (const [s, v] of pairs) {
      if (!Number.isFinite(v.pop) || v.pop <= 0) throw new Error(`${s.code}: bad population ${v.pop}`);
      values.set(s.code, v.pop / 1e6);
    }
    const sources = [...new Set(pairs.map(([, v]) => v.source))].join("; ");
    used.push({ iso3, years, sources });
    report.push(`${iso3}: ${subs.length} province populations (${years})`);
  }
  return { values, used, report };
}

async function main() {
  const territories = csvParse(readFileSync(join(ROOT, "data/territories/africa.csv"), "utf8"));
  const subdivisions = csvParse(readFileSync(join(ROOT, "data/territories/africa-admin1.csv"), "utf8"));

  const rows = new Map(territories.map((t) => [t.iso3, { iso3: t.iso3 }]));
  const world = { countries: 196 };
  const fallbacks = [];
  const missing = [];
  for (const [cat, { code, scale }] of Object.entries(INDICATORS)) {
    const series = await worldBank(code);
    for (const t of territories) {
      const pick = series.get(t.iso3)?.[0];
      if (!pick) {
        missing.push(`${t.iso3} ${cat}`);
        continue;
      }
      if (pick.year !== YEAR) fallbacks.push(`${t.name} ${cat} ${pick.year}`);
      rows.get(t.iso3)[cat] = +(pick.value * scale).toPrecision(6);
    }
    const w = series.get("WLD")?.[0];
    if (!w) throw new Error(`no World value for ${code}`);
    if (w.year !== YEAR) fallbacks.push(`World ${cat} ${w.year}`);
    world[cat] = +(w.value * scale).toPrecision(6);
    if (![...series.keys()].some((k) => rows.has(k))) throw new Error(`indicator ${code} is empty for every territory`);
  }

  const prov = await provincePopulations(subdivisions, (iso3) => rows.get(iso3)?.pop);
  const cats = ["pop", "gdp", "life", "area", "lakes", "growth"];
  const out = [...rows.values()];
  for (const s of subdivisions) if (prov.values.has(s.code)) out.push({ iso3: s.code, pop: +prov.values.get(s.code).toPrecision(6) });

  writeFileSync(join(ROOT, "data/indicators/africa-wb.csv"), csvFormat(out, ["iso3", ...cats]) + "\n");
  writeFileSync(join(ROOT, "data/indicators/world-benchmarks-wb.json"), JSON.stringify(world, null, 2) + "\n");

  const retrieved = new Date().toISOString().slice(0, 10);
  const meta = {
    id: "africa-wb",
    label: `Africa — World Bank ${YEAR}`,
    scopeLabel: "Africa",
    referenceYear: YEAR,
    placeholder: false,
    units: {
      pop: "millions of people (SP.POP.TOTL)",
      gdp: "billions of current US$ (NY.GDP.MKTP.CD)",
      life: "years at birth (SP.DYN.LE00.IN)",
      area: "thousand km² of land (AG.LND.TOTL.K2)",
      lakes: "no data: lake source not yet chosen",
      growth: "% per year (SP.POP.GROW)",
    },
    sources: [
      `World Bank, World Development Indicators (CC BY 4.0), retrieved ${retrieved}`,
      "OCHA Common Operational Datasets – Population Statistics, via HDX (CC BY): province populations",
    ],
    notes: [
      "Somalia includes Somaliland (one territory, one data row).",
      ...(missing.length ? [`No World Bank value: ${missing.join(", ")}.`] : []),
      ...(fallbacks.length ? [`Latest earlier year used where ${YEAR} is missing: ${fallbacks.join(", ")}.`] : []),
      `Province populations (population only; other figures are national): ${prov.used
        .map((u) => `${u.iso3} ${u.years}`)
        .join(", ")}.`,
    ],
    disclaimer: `Country figures: World Bank World Development Indicators, ${YEAR} (or latest earlier year where noted), CC BY 4.0. Province populations: OCHA COD-PS via HDX, CC BY, reference years vary by country. Freshwater lake counts: not yet available. Totals for "Africa" cover the mapped territories only.`,
  };
  writeFileSync(join(ROOT, "data/indicators/africa-wb.meta.json"), JSON.stringify(meta, null, 2) + "\n");

  console.log(`Countries: ${rows.size}; missing values: ${missing.length ? missing.join(", ") : "none"}`);
  console.log(`Fallback years: ${fallbacks.length ? fallbacks.join(", ") : "none"}`);
  console.log(prov.report.join("\n"));
  console.log(`World: ${JSON.stringify(world)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
