import { CATEGORIES, CATEGORY_ORDER, sanitizeAgg } from "./categories";
import { shadeOf, tintToward } from "./color";
import type { BenchMode, CategoryKey, CategorySetting, Dataset, Group, Iso3, Pattern, PolityKind, Project } from "./types";

/**
 * The editable project model and pure operations on it.
 * Every operation returns a new Project (no mutation), so the UI store can
 * keep undo history by holding previous values.
 */

/* The fill palette (colour families) lives in ./color.ts. */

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
      { id: "g1", name: "Maghreb", color: "#416180", pattern: "solid", kind: "polity", parentId: null },
      { id: "g2", name: "Sahel Belt", color: "#5980a6", pattern: "stripes", kind: "polity", parentId: null },
      { id: "g3", name: "East African Community", color: "#5980a6", pattern: "solid", kind: "polity", parentId: null },
      { id: "g4", name: "Southern Africa", color: "#b5d9fd", pattern: "solid", kind: "polity", parentId: null },
    ],
    members,
    categories: defaultCategories(),
    headline: "pop",
    bench: "both",
  };
}

/* ---------- polity tree ---------- */

export const POLITY_KINDS: readonly PolityKind[] = ["polity", "confederation", "union"];
export const KIND_LABELS: Record<PolityKind, string> = { polity: "Polity", confederation: "Confederation", union: "Union" };

/** Confederations and unions can contain other polities. */
export const isContainer = (g: Pick<Group, "kind">) => g.kind !== "polity";

/** Direct children of a polity (or the top-level polities for `null`), in legend order. */
export function childrenOf(p: Pick<Project, "groups">, gid: string | null): Group[] {
  return p.groups.filter((g) => g.parentId === gid);
}

/** The polity and every polity nested under it. */
export function subtreeIds(p: Project, gid: string): Set<string> {
  const out = new Set<string>([gid]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const g of p.groups) {
      if (g.parentId !== null && out.has(g.parentId) && !out.has(g.id)) {
        out.add(g.id);
        grew = true;
      }
    }
  }
  return out;
}

/** 0 for top-level polities, 1 for their members, … */
export function depthOf(p: Project, gid: string): number {
  let d = 0;
  let cur = p.groups.find((g) => g.id === gid);
  const seen = new Set<string>();
  while (cur?.parentId && !seen.has(cur.id)) {
    seen.add(cur.id);
    cur = p.groups.find((g) => g.id === cur!.parentId);
    d++;
  }
  return d;
}

/** Legend order as a depth-first walk of the tree. */
export function treeOrder(p: Project): { group: Group; depth: number }[] {
  const out: { group: Group; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const g of childrenOf(p, parent)) {
      out.push({ group: g, depth });
      walk(g.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** Can `gid` be placed under `parentId`? (Parent must be a confederation/union and not inside `gid`.) */
export function canNest(p: Project, gid: string, parentId: string | null): boolean {
  if (parentId === null) return true;
  const parent = p.groups.find((g) => g.id === parentId);
  if (!parent || !isContainer(parent)) return false;
  return !subtreeIds(p, gid).has(parentId);
}

/**
 * Every territory a polity stands for: its own plus those of all nested polities,
 * in dataset display order. This is what statistics aggregate, so nothing is double-counted.
 */
export function membersOf(p: Project, ds: Dataset, gid: string): Iso3[] {
  const ids = subtreeIds(p, gid);
  return ds.territories.filter((t) => ids.has(p.members[t.iso3] ?? "")).map((t) => t.iso3);
}

/** Territories a polity owns directly (not through nested polities). */
export function directMembersOf(p: Project, ds: Dataset, gid: string): Iso3[] {
  return ds.territories.filter((t) => p.members[t.iso3] === gid).map((t) => t.iso3);
}

/** How strongly a union tints its members toward its own colour. */
export const UNION_TINT = 0.3;

/**
 * The colour each polity is drawn in. Top-level polities use their own colour;
 * confederation members take evenly spaced shades of the confederation's (drawn) colour;
 * union members keep their own colour, tinted toward the union's. Applied recursively.
 */
export function polityColors(p: Pick<Project, "groups">): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (parent: Group | null) => {
    const kids = childrenOf(p, parent?.id ?? null);
    kids.forEach((g, i) => {
      let c = g.color;
      if (parent) {
        const pc = out.get(parent.id) ?? parent.color;
        if (parent.kind === "confederation") c = shadeOf(pc, i, kids.length);
        else if (parent.kind === "union") c = tintToward(g.color, pc, UNION_TINT);
      }
      out.set(g.id, c);
      walk(g);
    });
  };
  walk(null);
  return out;
}

/** Why a polity's drawn colour differs from its own, for the paint panel. */
export function colorSource(p: Project, gid: string): { kind: "confederation" | "union"; parent: Group } | null {
  const g = p.groups.find((x) => x.id === gid);
  const parent = g?.parentId ? p.groups.find((x) => x.id === g.parentId) : undefined;
  if (!parent || !isContainer(parent)) return null;
  return { kind: parent.kind as "confederation" | "union", parent };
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
  const kind = init.kind ?? "polity";
  const parentId = init.parentId && canNest(p, id, init.parentId) ? init.parentId : null;
  const g: Group = {
    id,
    name: init.name ?? `${KIND_LABELS[kind]} ${p.groups.filter((x) => x.kind === kind).length + 1}`,
    color: init.color ?? DEFAULT_COLOR,
    pattern: init.pattern ?? "solid",
    kind,
    parentId,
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

/** Deletes a polity. Its own territories become unassigned; nested polities move up to its parent. */
export function deleteGroup(p: Project, gid: string): Project {
  const gone = p.groups.find((g) => g.id === gid);
  if (!gone) return p;
  const members = { ...p.members };
  for (const [code, g] of Object.entries(members)) if (g === gid) delete members[code];
  const groups = p.groups
    .filter((g) => g.id !== gid)
    .map((g) => (g.parentId === gid ? { ...g, parentId: gone.parentId } : g));
  return { ...p, groups, members };
}

/** Places a polity under a confederation/union (or at the top level with null). Invalid moves are ignored. */
export function setParent(p: Project, gid: string, parentId: string | null): Project {
  const g = p.groups.find((x) => x.id === gid);
  if (!g || g.parentId === parentId || !canNest(p, gid, parentId)) return p;
  return updateGroup(p, gid, { parentId });
}

/** Changes a polity's kind. Turning a confederation/union into a plain polity moves its members up a level. */
export function setKind(p: Project, gid: string, kind: PolityKind): Project {
  const g = p.groups.find((x) => x.id === gid);
  if (!g || g.kind === kind) return p;
  let groups = p.groups.map((x) => (x.id === gid ? { ...x, kind } : x));
  if (kind === "polity") groups = groups.map((x) => (x.parentId === gid ? { ...x, parentId: g.parentId } : x));
  return { ...p, groups };
}

/**
 * Legend drag-and-drop: move `fromId` to `toId`'s position and into `toId`'s parent.
 * Ignored if that would nest a polity inside itself.
 */
export function moveGroup(p: Project, fromId: string, toId: string): Project {
  const to = p.groups.find((g) => g.id === toId);
  if (!to || fromId === toId) return p;
  if (!canNest(p, fromId, to.parentId)) return p;
  const nested = setParent(p, fromId, to.parentId);
  const from = nested.groups.findIndex((g) => g.id === fromId);
  const at = nested.groups.findIndex((g) => g.id === toId);
  return reorderGroups(nested, from, at);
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
const isKind = (v: unknown): v is PolityKind => POLITY_KINDS.includes(v as PolityKind);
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
        kind: isKind(g.kind) ? g.kind : "polity",
        parentId: typeof g.parentId === "string" ? g.parentId : null,
      });
    }
  }
  // Parents must exist, be confederations/unions, and never form a cycle (older projects have no parents).
  const byId = new Map(groups.map((g) => [g.id, g]));
  for (const g of groups) {
    const parent = g.parentId === null ? undefined : byId.get(g.parentId);
    if (!parent || parent.kind === "polity") g.parentId = null;
  }
  for (const g of groups) {
    const seen = new Set<string>([g.id]);
    let cur = g.parentId === null ? undefined : byId.get(g.parentId);
    while (cur) {
      if (seen.has(cur.id)) {
        g.parentId = null;
        break;
      }
      seen.add(cur.id);
      cur = cur.parentId === null ? undefined : byId.get(cur.parentId);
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
