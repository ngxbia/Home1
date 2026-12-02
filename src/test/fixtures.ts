import { readFileSync } from "node:fs";
import { buildDataset, parseWorldBenchmarks } from "../domain/dataset";
import type { Dataset, DatasetMeta, WorldBenchmarks } from "../domain/types";

const read = (rel: string) => readFileSync(new URL(`../../data/${rel}`, import.meta.url), "utf8");

/** The real placeholder dataset shipped in /data. */
export function africa(): Dataset {
  return buildDataset(
    read("territories/africa.csv"),
    read("indicators/africa-placeholder.csv"),
    JSON.parse(read("indicators/africa-placeholder.meta.json")) as DatasetMeta,
    read("territories/africa-admin1.csv"),
  );
}

export function world(): WorldBenchmarks {
  return parseWorldBenchmarks(JSON.parse(read("indicators/world-benchmarks.json")));
}

export const TEST_META: DatasetMeta = {
  id: "test",
  label: "Test",
  scopeLabel: "Testland",
  referenceYear: 2025,
  placeholder: true,
  units: {},
  sources: [],
  disclaimer: "Test data.",
};

/** Build a small dataset from rows for hand-checkable arithmetic. */
export function tiny(rows: Record<string, Partial<Record<"pop" | "gdp" | "life" | "area" | "lakes" | "growth", number>>>): Dataset {
  const codes = Object.keys(rows);
  const terr = ["iso3,iso_n3,name,geo_name,un_member", ...codes.map((c) => `${c},,${c},${c},true`)].join("\n");
  const cols = ["pop", "gdp", "life", "area", "lakes", "growth"] as const;
  const ind = [
    "iso3," + cols.join(","),
    ...codes.map((c) => [c, ...cols.map((k) => rows[c]![k] ?? "")].join(",")),
  ].join("\n");
  return buildDataset(terr, ind, TEST_META);
}

/** The real dataset the app uses (World Bank WDI + OCHA COD-PS province populations). */
export function africaWb(): Dataset {
  return buildDataset(
    read("territories/africa.csv"),
    read("indicators/africa-wb.csv"),
    JSON.parse(read("indicators/africa-wb.meta.json")) as DatasetMeta,
    read("territories/africa-admin1.csv"),
  );
}

export function worldWb(): WorldBenchmarks {
  return parseWorldBenchmarks(JSON.parse(read("indicators/world-benchmarks-wb.json")));
}
