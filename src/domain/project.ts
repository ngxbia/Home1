import { CATEGORIES, CATEGORY_ORDER, sanitizeAgg } from "./categories";
import type { BenchMode, CategoryKey, CategorySetting, Dataset, Group, Iso3, Pattern, Project } from "./types";

/**
 * The editable project model and pure operations on it.
 * Every operation returns a new Project (no mutation), so the UI store can
 * keep undo history by holding previous values.
 */

/** Swatch palette: the Industry accent ramp, then muted OKLCH hues, then greys. Concrete values only. */
export const SWATCHES: readonly string[] = [
  "#d6ebff", "#b5d9fd", "#5980a6", "#416180", "#2c455d", "#1d2d3d",
  ...[0.78, 0.62, 0.46].flatMap((l) => [255, 215, 175, 135, 85, 45, 315].map((h) => `oklch(${l} 0.055 ${h})`)),
  ...[0.85, 0.7, 0.55, 0.4, 0.25].map((l) => `oklch(${l} 0.012 250)`),
];

export const DEFAULT_COLOR = "#5980a6";

export function defaultCategories(): Record<CategoryKey, CategorySetting> {
  const out = {} as Record<CategoryKey, CategorySetting>;
  for (const k of CATEGORY_ORDER) out[k] = { on: true, agg: CATEGORIES[k].defaultAgg };
  return out;
}

/** The demo project the prototype opens with (regional groupings are illustrative). */
export function defaultProject(): Project {
  const members: Record<Iso3, string> = {};
  const put = (gid: string, codes: Iso3[]) => codes.forEach((c) => (members[c] = gid));
  put("g1", ["MAR", "DZA", "TUN", "LBY"]);
  put("g2", ["MRT", "MLI", "NER", "TCD", "SDN", "BFA"]);
  put("g3", ["KEN", "TZA", "UGA", "RWA", "BDI", "SSD", "COD"]);
  put("g4", ["ZAF", "NAM", "BWA", "ZWE", "MOZ", "LSO", "SWZ"]);
  return {
    version: 1,
    mapId: "africa-countries",
    datasetId: "africa-placeholder",
    title: "African regional groupings",
    caption: "Groupings are illustrative, not political designations.",
    groups: [
      { id: "g1", name: "Maghreb", color: "#416180", pattern: "solid" },
      { id: "g2", name: "Sahel Belt", color: "#5980a6", pattern: "stripes" },
      { id: "g3", name: "East African Community", color: "#5980a6", pattern: "solid" },
      { id: "g4", name: "Southern Africa", color: "#b5d9fd", pattern: "solid" },
    ],
    members,
    categories: defaultCategories(),
    headline: "pop",
    bench: "both",
  };
}

/** Members of a group, in dataset display order. */
export function membersOf(p: Project, ds: Dataset, gid: string): Iso3[] {
  return ds.territories.filter((t) => p.members[t.iso3] === gid).map((t) => t.iso3);
}

export function unassigned(p: Project, ds: Dataset): Iso3[] {
  return ds.territories.filter((t) => !p.members[t.iso3]).map((t) => t.iso3);
}

export const enabledCategories = (p: Project): CategoryKey[] => CATEGORY_ORDER.filter((k) => p.categories[k].on);

export function nextGroupId(p: Project): string {
  let max = 0;
  for (const g of p.groups) {
    const n = Number(g.id.replace(/^g/, ""));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return "g" + (max + 1);
}

/* ---------- operations ---------- */

export function addGroup(p: Project, init: Partial<Omit<Group, "id">> = {}): { project: Project; id: string } {
  const id = nextGroupId(p);
  const g: Group = {
    id,
    name: init.name ?? `Group ${p.groups.length + 1}`,
    color: init.color ?? DEFAULT_COLOR,
    pattern: init.pattern ?? "solid",
  };
  return { project: { ...p, groups: [...p.groups, g] }, id };
}

export function updateGroup(p: Project, gid: string, patch: Partial<Omit<Group, "id">>): Project {
  return { ...p, groups: p.groups.map((g) => (g.id === gid ? { ...g, ...patch } : g)) };
}

export function renameGroup(p: Project, gid: string, name: string): Project {
  const trimmed = name.trim();
  return trimmed ? updateGroup(p, gid, { name: trimmed }) : p;
}

export function deleteGroup(p: Project, gid: string): Project {
  const members = { ...p.members };
  for (const [code, g] of Object.entries(members)) if (g === gid) delete members[code];
  return { ...p, groups: p.groups.filter((g) => g.id !== gid), members };
}

export function clearGroup(p: Project, gid: string): Project {
  const members = { ...p.members };
  for (const [code, g] of Object.entries(members)) if (g === gid) delete members[code];
  return { ...p, members };
}

/** Move the group at index `from` to index `to` (legend drag-and-drop). */
export function reorderGroups(p: Project, from: number, to: number): Project {
  if (from === to || from < 0 || to < 0 || from >= p.groups.length || to >= p.groups.length) return p;
  const groups = [...p.groups];
  const [moved] = groups.splice(from, 1);
  groups.splice(to, 0, moved!);
  return { ...p, groups };
}

export function assign(p: Project, code: Iso3, gid: string): Project {
  return { ...p, members: { ...p.members, [code]: gid } };
}

export function unassign(p: Project, code: Iso3): Project {
  if (!(code in p.members)) return p;
  const members = { ...p.members };
  delete members[code];
  return { ...p, members };
}

/** Paint-mode click: assign to the active group, or unassign if already in it. */
export function toggleMembership(p: Project, code: Iso3, gid: string): Project {
  return p.members[code] === gid ? unassign(p, code) : assign(p, code, gid);
}

export function setCategory(p: Project, cat: CategoryKey, patch: Partial<CategorySetting>): Project {
  const cur = p.categories[cat];
  const next = { ...cur, ...patch };
  next.agg = sanitizeAgg(cat, next.agg);
  const categories = { ...p.categories, [cat]: next };
  let headline = p.headline;
  if (!categories[headline].on) headline = CATEGORY_ORDER.find((k) => categories[k].on) ?? headline;
  return { ...p, categories, headline };
}

export function setBench(p: Project, bench: BenchMode): Project {
  return { ...p, bench };
}

/* ---------- loading ---------- */

const PATTERNS: readonly Pattern[] = ["solid", "stripes", "dots"];
const BENCHES: readonly BenchMode[] = ["scope", "world", "both"];

/**
 * Accepts untrusted JSON (localStorage, an uploaded project file, a share link)
 * and returns a valid Project, dropping anything that doesn't fit.
 */
export function normalizeProject(raw: unknown, ds: Dataset): Project {
  const base = defaultProject();
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);

  const groups: Group[] = [];
  const ids = new Set<string>();
  if (Array.isArray(o.groups)) {
    for (const g of o.groups as Record<string, unknown>[]) {
      if (!g || typeof g.id !== "string" || ids.has(g.id)) continue;
      ids.add(g.id);
      groups.push({
        id: g.id,
        name: str(g.name, "Group").slice(0, 120) || "Group",
        color: str(g.color, DEFAULT_COLOR),
        pattern: PATTERNS.includes(g.pattern as Pattern) ? (g.pattern as Pattern) : "solid",
      });
    }
  }

  const members: Record<Iso3, string> = {};
  if (o.members && typeof o.members === "object") {
    for (const [code, gid] of Object.entries(o.members as Record<string, unknown>)) {
      if (ds.byCode.has(code) && typeof gid === "string" && ids.has(gid)) members[code] = gid;
    }
  }

  const categories = defaultCategories();
  if (o.categories && typeof o.categories === "object") {
    const c = o.categories as Record<string, Partial<CategorySetting>>;
    for (const k of CATEGORY_ORDER) {
      const s = c[k];
      if (!s) continue;
      categories[k] = {
        on: typeof s.on === "boolean" ? s.on : true,
        agg: sanitizeAgg(k, (s.agg ?? CATEGORIES[k].defaultAgg) as CategorySetting["agg"]),
      };
    }
  }

  let headline = CATEGORY_ORDER.includes(o.headline as CategoryKey) ? (o.headline as CategoryKey) : base.headline;
  if (!categories[headline].on) headline = CATEGORY_ORDER.find((k) => categories[k].on) ?? headline;

  return {
    version: 1,
    mapId: str(o.mapId, base.mapId),
    datasetId: str(o.datasetId, base.datasetId),
    title: str(o.title, base.title),
    caption: str(o.caption, base.caption),
    groups: Array.isArray(o.groups) ? groups : base.groups,
    members: Array.isArray(o.groups) ? members : base.members,
    categories,
    headline,
    bench: BENCHES.includes(o.bench as BenchMode) ? (o.bench as BenchMode) : "both",
  };
}
