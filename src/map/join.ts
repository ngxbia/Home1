import type { Feature, Geometry } from "geojson";
import type { Dataset, Iso3 } from "../domain/types";

/**
 * Joins geometry features to dataset territories.
 *
 * world-atlas (Natural Earth) features carry the ISO 3166-1 numeric code as `id`
 * ("012" for Algeria). Some territories have no numeric code (Somaliland), so we
 * fall back to the Natural Earth display name kept in the territories CSV.
 */

export type GeoFeature = Feature<Geometry, { name?: string; iso3?: Iso3 }>;

export interface JoinResult {
  /** Features that matched a territory, with `properties.iso3` set. */
  features: GeoFeature[];
  /** Dataset territories with no geometry (e.g. small island states missing from 110m geometry). */
  missingGeometry: Iso3[];
}

export function joinFeatures(features: readonly GeoFeature[], ds: Dataset): JoinResult {
  const byN3 = new Map<string, Iso3>();
  const byName = new Map<string, Iso3>();
  for (const t of ds.territories) {
    if (t.isoN3) byN3.set(t.isoN3, t.iso3);
    if (t.geoName) byName.set(t.geoName, t.iso3);
  }
  const out: GeoFeature[] = [];
  const seen = new Set<Iso3>();
  for (const f of features) {
    const id = f.id === undefined || f.id === null ? null : String(f.id).padStart(3, "0");
    const iso3 = (id && byN3.get(id)) || (f.properties?.name && byName.get(f.properties.name)) || null;
    if (!iso3 || seen.has(iso3)) continue;
    seen.add(iso3);
    out.push({ ...f, properties: { ...f.properties, iso3 } });
  }
  return { features: out, missingGeometry: ds.territories.map((t) => t.iso3).filter((c) => !seen.has(c)) };
}
