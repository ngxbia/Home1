import { geoGraticule10, geoMercator, geoPath } from "d3-geo";
import type { Topology } from "topojson-specification";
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
  };
}

/** Loads world-atlas 50m geometry (kept out of the main bundle; it includes small island states). */
export async function loadShapes(ds: Dataset): Promise<MapShapes> {
  const { default: url } = await import("world-atlas/countries-50m.json?url");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`geometry: HTTP ${res.status}`);
  return buildShapes((await res.json()) as Topology, ds);
}
