import type { Feature, Geometry } from "geojson";
import type { GeometryCollection, GeometryObject, Topology } from "topojson-specification";
import { feature, merge } from "topojson-client";
import type { Dataset, Iso3 } from "../domain/types";

/**
 * Joins geometry to dataset territories.
 *
 * world-atlas (Natural Earth) features carry the ISO 3166-1 numeric code as `id`
 * ("012" for Algeria). Features without a numeric code fall back to the Natural
 * Earth display name kept in the territories CSV (`geo_name`), and a territory can
 * claim extra shapes by name (`geo_merge`): Somalia's outline includes Natural
 * Earth's separate "Somaliland" polygon (see docs/DATA.md §Disputed territories).
 */

export type GeoFeature = Feature<Geometry, { name?: string; iso3?: Iso3 }>;

export interface JoinResult {
  /** One feature per territory that has geometry, in dataset order, with `properties.iso3` set. */
  features: GeoFeature[];
  /** Dataset territories with no geometry. */
  missingGeometry: Iso3[];
}

/** Returns a function mapping a geometry's (id, name) to the territory that owns it, or null. */
export function ownerResolver(ds: Dataset): (id: unknown, name: string | undefined) => Iso3 | null {
  const byN3 = new Map<string, Iso3>();
  const byName = new Map<string, Iso3>();
  for (const t of ds.territories) {
    if (t.isoN3) byN3.set(t.isoN3, t.iso3);
    if (t.geoName) byName.set(t.geoName, t.iso3);
    for (const extra of t.geoMerge) byName.set(extra, t.iso3);
  }
  return (id, name) => {
    const n3 = id === undefined || id === null ? null : String(id).padStart(3, "0");
    return (n3 && byN3.get(n3)) || (name && byName.get(name)) || null;
  };
}

/**
 * Joins already-converted GeoJSON features. Keeps the first feature per territory;
 * use `joinTopology` when a territory merges several shapes.
 */
export function joinFeatures(features: readonly GeoFeature[], ds: Dataset): JoinResult {
  const owner = ownerResolver(ds);
  const out: GeoFeature[] = [];
  const seen = new Set<Iso3>();
  for (const f of features) {
    const iso3 = owner(f.id, f.properties?.name);
    if (!iso3 || seen.has(iso3)) continue;
    seen.add(iso3);
    out.push({ ...f, properties: { ...f.properties, iso3 } });
  }
  return { features: out, missingGeometry: ds.territories.map((t) => t.iso3).filter((c) => !seen.has(c)) };
}

type NamedGeometry = GeometryObject<{ name?: string }>;

/**
 * Joins a TopoJSON object (e.g. world-atlas `objects.countries`) to the dataset.
 * Territories that own several shapes get them merged along shared arcs, so the
 * internal border disappears.
 */
export function joinTopology(topo: Topology, objectName: string, ds: Dataset): JoinResult {
  const obj = topo.objects[objectName] as GeometryCollection<{ name?: string }> | undefined;
  if (!obj || obj.type !== "GeometryCollection") throw new Error(`topology has no collection "${objectName}"`);
  const owner = ownerResolver(ds);
  const byOwner = new Map<Iso3, NamedGeometry[]>();
  for (const g of obj.geometries as NamedGeometry[]) {
    const iso3 = owner(g.id, (g.properties as { name?: string } | undefined)?.name);
    if (!iso3) continue;
    const list = byOwner.get(iso3);
    if (list) list.push(g);
    else byOwner.set(iso3, [g]);
  }
  const features: GeoFeature[] = [];
  const missingGeometry: Iso3[] = [];
  for (const t of ds.territories) {
    const geoms = byOwner.get(t.iso3);
    if (!geoms) {
      missingGeometry.push(t.iso3);
      continue;
    }
    const geometry: Geometry =
      geoms.length === 1
        ? (feature(topo, geoms[0]!) as Feature<Geometry>).geometry
        : merge(topo, geoms as Parameters<typeof merge>[1]);
    features.push({
      type: "Feature",
      id: t.isoN3 ?? t.iso3,
      properties: { name: t.geoName || t.name, iso3: t.iso3 },
      geometry,
    });
  }
  return { features, missingGeometry };
}
