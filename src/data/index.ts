/**
 * App-side data loading. Vite inlines the CSV text at build time (`?raw`).
 * Tests load the same files from disk via src/test/fixtures.ts.
 *
 * To add a dataset: drop a CSV (+ .meta.json) into /data/indicators and register it here.
 */
import territoriesCsv from "../../data/territories/africa.csv?raw";
import indicatorsCsv from "../../data/indicators/africa-placeholder.csv?raw";
import subdivisionsCsv from "../../data/territories/africa-admin1.csv?raw";
import meta from "../../data/indicators/africa-placeholder.meta.json";
import worldJson from "../../data/indicators/world-benchmarks.json";
import { buildDataset, parseWorldBenchmarks } from "../domain/dataset";
import type { DatasetMeta } from "../domain/types";

export const AFRICA = buildDataset(territoriesCsv, indicatorsCsv, meta as DatasetMeta, subdivisionsCsv);
export const WORLD = parseWorldBenchmarks(worldJson);
