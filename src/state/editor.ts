import {
  addGroup,
  assign,
  clearGroup,
  deleteGroup,
  mergeCountry,
  moveGroup,
  splitCountry,
  renameGroup,
  setKind,
  setParent,
  setBench,
  setCategory,
  toggleMembership,
  unassign,
  updateGroup,
} from "../domain/project";
import { pushRecent, toHex } from "../domain/color";
import type { Aggregation, BenchMode, CategoryKey, Dataset, Iso3, Pattern, PolityKind, Project } from "../domain/types";

/**
 * Editor state = the user's Project plus transient UI state.
 * Every function here is pure (state in → new state out) so the interaction
 * rules from docs/PRD.md can be unit-tested without a DOM. The zustand store
 * in ./store.ts only wires these to React.
 */

export type Mode = "paint" | "erase" | "inspect";

export type AnalysisView =
  | { type: "overview" }
  | { type: "group"; gid: string }
  /** `from` is the group view we came from, so Back returns there. */
  | { type: "territory"; code: Iso3; from?: string };

export type DialogId = "compare" | "export";

export interface UiState {
  activeGroupId: string | null;
  mode: Mode;
  view: AnalysisView;
  analysisOpen: boolean;
  leftOpen: boolean;
  dialog: DialogId | null;
  /** Recently used fill colours, newest first (a per-browser preference, saved separately from the project). */
  recentColors: string[];
}

export interface EditorState {
  project: Project;
  ui: UiState;
}

export function initialUi(project: Project, recentColors: string[] = []): UiState {
  return {
    recentColors,
    activeGroupId: project.groups[0]?.id ?? null,
    mode: "paint",
    view: { type: "overview" },
    analysisOpen: true,
    leftOpen: true,
    dialog: null,
  };
}

const withProject = (s: EditorState, project: Project): EditorState =>
  project === s.project ? s : { ...s, project };
const withUi = (s: EditorState, patch: Partial<UiState>): EditorState => ({ ...s, ui: { ...s.ui, ...patch } });

/** The active group, if it still exists. */
export function activeGroup(s: EditorState) {
  return s.project.groups.find((g) => g.id === s.ui.activeGroupId) ?? null;
}

/** Creates a group, makes it active, switches to paint mode and shows it in the analysis panel. */
export function newGroup(
  s: EditorState,
  init: { color?: string; pattern?: Pattern; kind?: PolityKind; parentId?: string | null } = {},
): EditorState {
  const { project, id } = addGroup(s.project, init);
  return { project, ui: { ...s.ui, activeGroupId: id, mode: "paint", view: { type: "group", gid: id } } };
}

/** Returns state with an active group, creating one if needed. */
function ensureActive(s: EditorState, init: { color?: string; pattern?: Pattern } = {}): [EditorState, string] {
  const g = activeGroup(s);
  if (g) return [s, g.id];
  const next = newGroup(s, init);
  return [next, next.ui.activeGroupId!];
}

/** A click on a territory, according to the current mode. */
export function clickTerritory(s: EditorState, code: Iso3): EditorState {
  switch (s.ui.mode) {
    case "inspect":
      return inspectTerritory(s, code);
    case "erase":
      return withProject(s, unassign(s.project, code));
    case "paint": {
      // Nothing selected: a click only looks (shows the breakdown), it never edits.
      const g = activeGroup(s);
      return g ? withProject(s, toggleMembership(s.project, code, g.id)) : inspectTerritory(s, code);
    }
  }
}

/** Click on empty map space / Escape: no polity selected, panel back to the overview. */
export function deselect(s: EditorState): EditorState {
  if (s.ui.activeGroupId === null && s.ui.view.type === "overview") return s;
  return withUi(s, { activeGroupId: null, view: { type: "overview" } });
}

export function inspectTerritory(s: EditorState, code: Iso3, from?: string): EditorState {
  return withUi(s, { view: from ? { type: "territory", code, from } : { type: "territory", code }, analysisOpen: true });
}

/** Context menu: assign to the active group (no toggle). */
export function assignToActive(s: EditorState, code: Iso3): EditorState {
  const g = activeGroup(s);
  return g ? withProject(s, assign(s.project, code, g.id)) : s;
}

export function removeTerritory(s: EditorState, code: Iso3): EditorState {
  return withProject(s, unassign(s.project, code));
}

/** Context menu "Start painting with this fill": make the territory's group active. */
export function paintWithGroupOf(s: EditorState, code: Iso3): EditorState {
  const gid = s.project.members[code];
  if (!gid) return s;
  return withUi(s, { activeGroupId: gid, mode: "paint" });
}

/** Legend row / overview row click: activate and show the group. */
export function selectGroup(s: EditorState, gid: string): EditorState {
  if (!s.project.groups.some((g) => g.id === gid)) return s;
  return withUi(s, { activeGroupId: gid, view: { type: "group", gid }, analysisOpen: true });
}

export function showGroup(s: EditorState, gid: string): EditorState {
  return withUi(s, { view: { type: "group", gid }, analysisOpen: true });
}

/**
 * Swatch click: recolour the active group, creating one in that colour if none.
 * `record: false` is for live previews (dragging in the custom picker); the final pick records it as recent.
 */
export function pickColor(s: EditorState, color: string, record = true): EditorState {
  const hex = toHex(color, color);
  const [s2, gid] = ensureActive(s, { color: hex });
  const next = withProject(s2, updateGroup(s2.project, gid, { color: hex }));
  return record ? withUi(next, { recentColors: pushRecent(next.ui.recentColors, hex) }) : next;
}

export function pickPattern(s: EditorState, pattern: Pattern): EditorState {
  const [s2, gid] = ensureActive(s, { pattern });
  return withProject(s2, updateGroup(s2.project, gid, { pattern }));
}

export function rename(s: EditorState, gid: string, name: string): EditorState {
  return withProject(s, renameGroup(s.project, gid, name));
}

export function clear(s: EditorState, gid: string): EditorState {
  return withProject(s, clearGroup(s.project, gid));
}

/** Delete a group: its territories become unassigned; the active group falls back to the first remaining one. */
export function remove(s: EditorState, gid: string): EditorState {
  const project = deleteGroup(s.project, gid);
  const activeGroupId = s.ui.activeGroupId === gid ? (project.groups[0]?.id ?? null) : s.ui.activeGroupId;
  return { project, ui: { ...s.ui, activeGroupId, view: { type: "overview" } } };
}

/** Legend drag-and-drop onto a row: move before it, as its sibling. */
export function reorder(s: EditorState, fromId: string, toId: string): EditorState {
  return withProject(s, moveGroup(s.project, fromId, toId));
}

/** Legend drag-and-drop into a confederation/union, or the panel's "Part of" select (null = top level). */
export function nest(s: EditorState, gid: string, parentId: string | null): EditorState {
  return withProject(s, setParent(s.project, gid, parentId));
}

export function changeKind(s: EditorState, gid: string, kind: PolityKind): EditorState {
  return withProject(s, setKind(s.project, gid, kind));
}

export function toggleCategory(s: EditorState, cat: CategoryKey): EditorState {
  return withProject(s, setCategory(s.project, cat, { on: !s.project.categories[cat].on }));
}

export function setAggregation(s: EditorState, cat: CategoryKey, agg: Aggregation): EditorState {
  return withProject(s, setCategory(s.project, cat, { agg }));
}

export function setHeadline(s: EditorState, cat: CategoryKey): EditorState {
  return s.project.categories[cat].on ? withProject(s, { ...s.project, headline: cat }) : s;
}

export function setBenchMode(s: EditorState, bench: BenchMode): EditorState {
  return withProject(s, setBench(s.project, bench));
}

export function setText(s: EditorState, field: "title" | "caption", value: string): EditorState {
  return withProject(s, { ...s.project, [field]: value });
}

/** Back button in the analysis panel. */
export function back(s: EditorState): EditorState {
  const v = s.ui.view;
  if (v.type === "territory" && v.from && s.project.groups.some((g) => g.id === v.from)) {
    return withUi(s, { view: { type: "group", gid: v.from } });
  }
  return withUi(s, { view: { type: "overview" } });
}

/** Resolves a view that points at something that no longer exists (e.g. a deleted group). */
export function resolvedView(s: EditorState): AnalysisView {
  const v = s.ui.view;
  if (v.type === "group" && !s.project.groups.some((g) => g.id === v.gid)) return { type: "overview" };
  return v;
}

/** Show a country as its subdivisions (provinces, states…). */
export function split(s: EditorState, ds: Dataset, iso3: Iso3): EditorState {
  return withProject(s, splitCountry(s.project, ds, iso3));
}

/** Merge a split country back into one territory; a panel showing one of its subdivisions shows the country instead. */
export function mergeBack(s: EditorState, ds: Dataset, iso3: Iso3): EditorState {
  const next = withProject(s, mergeCountry(s.project, ds, iso3));
  const v = next.ui.view;
  if (v.type === "territory" && ds.subByCode.get(v.code)?.iso3 === iso3) return withUi(next, { view: { ...v, code: iso3 } });
  return next;
}

export function setMode(s: EditorState, mode: Mode): EditorState {
  return withUi(s, { mode });
}
