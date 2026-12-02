#!/usr/bin/env node
/**
 * Builds province-level (admin-1) geometry for splitting countries.
 *
 *   node scripts/build-provinces.mjs [path/to/ne_10m_admin_1_states_provinces.geojson]
 *
 * Input:  Natural Earth 10m admin-1 states/provinces (public domain). Downloaded to data/raw/ if no path is given.
 * Output: data/geometry/africa-admin1.topo.json  (TopoJSON, object "provinces")
 *         data/territories/africa-admin1.csv     (code, iso3, name, type, iso_3166_2, wikidata)
 *
 * Each country's provinces are clipped to that country's outline as drawn on the map
 * (world-atlas 50m, with geo_merge shapes folded in), so a split country covers exactly
 * the same area as before and its provinces meet the neighbouring countries cleanly.
 * See docs/DATA.md §Provinces for the choices made here (Western Sahara, Somalia's northwest).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { csvFormat, csvParse } from "d3-dsv";
import { geoArea } from "d3-geo";
import mapshaper from "mapshaper";
import { feature, merge } from "topojson-client";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const NE_URL =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson";
const EARTH_KM2 = 6371 ** 2;

/** Natural Earth adm0_a3 codes that differ from our territory codes. */
const ADM0_ALIAS = { SDS: "SSD", SOL: "SOM", SAH: "ESH" };
/** Territories never offered for splitting (see docs/DATA.md §Disputed territories). */
const NO_SPLIT = new Set(["ESH"]);
/** Natural Earth shapes that need a neutral, descriptive name. */
const RENAME = {
  // Owner decision: Somaliland is part of Somalia. Natural Earth has one shape for Somalia's five
  // north-western regions, so it is named after those regions rather than given a political label.
  "SOL+00?": { code: "SO-NW", name: "Awdal, Woqooyi Galbeed, Togdheer, Sanaag & Sool", type: "Regions" },
  // Natural Earth names both of these "Maputo Province"; the 100 km² one is the capital city.
  "MOZ-1927": { code: "MZ-L", name: "Maputo", type: "Province", iso: "MZ-L" },
  "MOZ-5854": { code: "MZ-MPM", name: "Maputo City", type: "City", iso: "MZ-MPM" },
};

async function loadAdmin1(arg) {
  if (arg) return JSON.parse(readFileSync(arg, "utf8"));
  const cached = join(ROOT, "data/raw/ne_10m_admin_1_states_provinces.geojson");
  if (!existsSync(cached)) {
    console.log("Downloading Natural Earth admin-1 …");
    mkdirSync(dirname(cached), { recursive: true });
    const res = await fetch(NE_URL);
    if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`);
    writeFileSync(cached, await res.text());
  }
  return JSON.parse(readFileSync(cached, "utf8"));
}

/** Country outlines exactly as the app draws them (world-atlas 50m + geo_merge). */
function countryShapes(territories) {
  const topo = JSON.parse(readFileSync(join(ROOT, "node_modules/world-atlas/countries-50m.json"), "utf8"));
  const geoms = topo.objects.countries.geometries;
  const out = new Map();
  for (const t of territories) {
    const names = new Set([t.geo_name, ...(t.geo_merge || "").split(";").map((s) => s.trim()).filter(Boolean)]);
    const n3 = t.iso_n3 ? t.iso_n3.padStart(3, "0") : null;
    const mine = geoms.filter((g) => (n3 && String(g.id).padStart(3, "0") === n3) || names.has(g.properties?.name));
    if (!mine.length) throw new Error(`no world-atlas geometry for ${t.iso3}`);
    const geometry = mine.length === 1 ? feature(topo, mine[0]).geometry : merge(topo, mine);
    out.set(t.iso3, { type: "Feature", properties: { iso3: t.iso3 }, geometry });
  }
  return out;
}

/** English name without a trailing type word ("Kano State" → "Kano"; "Cairo" stays "Cairo"). */
function cleanName(p) {
  const n = (p.name_en || p.name || "").trim();
  const type = (p.type_en || "").trim();
  if (type && n.toLowerCase().endsWith(" " + type.toLowerCase()) && n.length > type.length + 1) {
    return n.slice(0, -type.length - 1).trim();
  }
  return n;
}

const fc = (features) => ({ type: "FeatureCollection", features });
const km2 = (f) => geoArea(f) * EARTH_KM2;

async function clip(provinces, country) {
  const out = await mapshaper.applyCommands("-i p.json -clip c.json -o out.json format=geojson", {
    "p.json": fc(provinces),
    "c.json": fc([country]),
  });
  return JSON.parse(out["out.json"]).features.filter((f) => f.geometry);
}

async function main() {
  const territories = csvParse(readFileSync(join(ROOT, "data/territories/africa.csv"), "utf8"));
  const shapes = countryShapes(territories);
  const admin1 = await loadAdmin1(process.argv[2]);

  const byCountry = new Map();
  for (const f of admin1.features) {
    const a = f.properties.adm0_a3;
    const iso3 = ADM0_ALIAS[a] ?? a;
    if (!shapes.has(iso3) || NO_SPLIT.has(iso3)) continue;
    if (!byCountry.has(iso3)) byCountry.set(iso3, []);
    byCountry.get(iso3).push(f);
  }

  const features = [];
  const rows = [];
  const report = [];
  for (const t of territories) {
    const src = byCountry.get(t.iso3) ?? [];
    if (src.length < 2) {
      report.push(`${t.iso3}: not splittable (${src.length} subdivision${src.length === 1 ? "" : "s"})`);
      continue;
    }
    const before = new Map(src.map((f) => [f.properties.adm1_code, km2(f)]));
    // Some ISO 3166-2 codes in Natural Earth are shared by two shapes; those fall back to adm1_code.
    const isoCount = new Map();
    for (const f of src) isoCount.set(f.properties.iso_3166_2, (isoCount.get(f.properties.iso_3166_2) ?? 0) + 1);
    const clipped = await clip(src, shapes.get(t.iso3));
    const kept = [];
    for (const f of clipped) {
      const p = f.properties;
      const area = km2(f);
      const orig = before.get(p.adm1_code) ?? area;
      // Drop slivers: shapes that mostly lie outside this country (e.g. Moroccan regions inside Western Sahara).
      if (area < 0.5 * orig && area < 2000) {
        report.push(`${t.iso3}: dropped ${p.name} (${Math.round(area)} of ${Math.round(orig)} km² inside)`);
        continue;
      }
      const fix = RENAME[p.adm1_code];
      const iso2 = /^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(p.iso_3166_2 ?? "") && isoCount.get(p.iso_3166_2) === 1 ? p.iso_3166_2 : "";
      const code = fix?.code ?? (iso2 || p.adm1_code);
      const row = {
        code,
        iso3: t.iso3,
        name: fix?.name ?? cleanName(p),
        type: fix?.type ?? (p.type_en || p.type || ""),
        iso_3166_2: fix ? (fix.iso ?? "") : iso2,
        wikidata: fix && !fix.iso ? "" : (p.wikidataid ?? ""),
      };
      kept.push(row);
      features.push({ type: "Feature", id: code, properties: { code, iso3: t.iso3 }, geometry: f.geometry });
    }
    if (kept.length < 2) {
      report.push(`${t.iso3}: not splittable after clipping`);
      features.splice(features.length - kept.length, kept.length);
      continue;
    }
    rows.push(...kept);
    report.push(`${t.iso3}: ${kept.length} subdivisions`);
  }

  const codes = new Set();
  for (const r of rows) {
    if (codes.has(r.code)) throw new Error(`duplicate province code ${r.code}`);
    codes.add(r.code);
  }

  const out = await mapshaper.applyCommands(
    "-i provinces.json -simplify 20% keep-shapes -o africa-admin1.topo.json format=topojson quantization=100000 id-field=code",
    { "provinces.json": fc(features) },
  );
  const topo = JSON.parse(out["africa-admin1.topo.json"]);
  // mapshaper names the object after the input file.
  topo.objects = { provinces: Object.values(topo.objects)[0] };

  mkdirSync(join(ROOT, "data/geometry"), { recursive: true });
  writeFileSync(join(ROOT, "data/geometry/africa-admin1.topo.json"), JSON.stringify(topo));
  rows.sort((a, b) => a.iso3.localeCompare(b.iso3) || a.name.localeCompare(b.name));
  writeFileSync(
    join(ROOT, "data/territories/africa-admin1.csv"),
    csvFormat(rows, ["code", "iso3", "name", "type", "iso_3166_2", "wikidata"]) + "\n",
  );
  console.log(report.join("\n"));
  console.log(`\n${rows.length} provinces in ${new Set(rows.map((r) => r.iso3)).size} countries`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
