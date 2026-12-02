/**
 * App-side data loading. Vite inlines the CSV text at build time (`?raw`).
 * Tests load the same files from disk via src/test/fixtures.ts.
 *
 * The app uses real data: World Bank WDI for countries, OCHA COD-PS for province populations
 * (built by scripts/fetch-data.mjs). The placeholder files remain as the test fixture.
 * To add a dataset: drop a CSV (+ .meta.json) into /data/indicators and register it here.
 */
import territoriesCsv from "../../data/territories/africa.csv?raw";
import indicatorsCsv from "../../data/indicators/africa-wb.csv?raw";
import subdivisionsCsv from "../../data/territories/africa-admin1.csv?raw";
import meta from "../../data/indicators/africa-wb.meta.json";
import worldJson from "../../data/indicators/world-benchmarks-wb.json";
import { buildDataset, parseWorldBenchmarks } from "../domain/dataset";
import type { DatasetMeta } from "../domain/types";

export const AFRICA = buildDataset(territoriesCsv, indicatorsCsv, meta as DatasetMeta, subdivisionsCsv);
export const WORLD = parseWorldBenchmarks(worldJson);
