import { geoGraticule10, geoMercator, geoPath, type GeoProjection } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { Dataset, Iso3 } from "../domain/types";
import { joinTopology } from "./join";

/** The map's SVG coordinate space (the element scales it with preserveAspectRatio="xMidYMid meet"). */
export const VIEW_W = 1200;
export const VIEW_H = 900;
const PAD = 40;

export interface MapShapes {
  territories: { code: Iso3; d: string }[];
  graticule: string;
  missingGeometry: Iso3[];
  /** The projection the paths were drawn with; subdivisions must use the same one. */
  projection: GeoProjection;
}

/** Joins the topology to the dataset and projects it (Mercator fitted to the territories) to SVG path strings. */
export function buildShapes(topo: Topology, ds: Dataset): MapShapes {
  const { features, missingGeometry } = joinTopology(topo, "countries", ds);
  const projection = geoMercator().fitExtent(
    [
      [PAD, PAD],
      [VIEW_W - PAD, VIEW_H - PAD],
    ],
    { type: "FeatureCollection", features },
  );
  const path = geoPath(projection);
  return {
    territories: features.map((f) => ({ code: f.properties.iso3!, d: path(f) ?? "" })),
    graticule: path(geoGraticule10()) ?? "",
    missingGeometry,
    projection,
  };
}

/** Subdivision paths keyed by code, drawn with the countries' projection. */
export function buildSubdivisionShapes(topo: Topology, projection: GeoProjection): Map<string, string> {
  const obj = topo.objects.provinces as GeometryCollection<{ code?: string }> | undefined;
  if (!obj) throw new Error('subdivision topology has no "provinces" object');
  const path = geoPath(projection);
  const out = new Map<string, string>();
  for (const f of feature(topo, obj).features) {
    const code = f.properties?.code ?? (f.id === undefined ? undefined : String(f.id));
    if (code) out.set(code, path(f) ?? "");
  }
  return out;
}

/** Loads subdivision geometry (built by scripts/build-provinces.mjs) on first use. */
export async function loadSubdivisionShapes(projection: GeoProjection): Promise<Map<string, string>> {
  const { default: url } = await import("../../data/geometry/africa-admin1.topo.json?url");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`subdivision geometry: HTTP ${res.status}`);
  return buildSubdivisionShapes((await res.json()) as Topology, projection);
}

/** Loads world-atlas 50m geometry (kept out of the main bundle; it includes small island states). */
export async function loadShapes(ds: Dataset): Promise<MapShapes> {
  const { default: url } = await import("world-atlas/countries-50m.json?url");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`geometry: HTTP ${res.status}`);
  return buildShapes((await res.json()) as Topology, ds);
}
