import { describe, expect, it } from "vitest";
import { defaultProject } from "../domain/project";
import { africa } from "../test/fixtures";
import type { EditorState } from "./editor";
import {
  activeGroup,
  assignToActive,
  back,
  changeKind,
  clickTerritory,
  deselect,
  initialUi,
  inspectTerritory,
  mergeBack,
  split,
  nest,
  newGroup,
  paintWithGroupOf,
  pickColor,
  pickPattern,
  remove,
  rename,
  reorder,
  resolvedView,
  selectGroup,
  setHeadline,
  toggleCategory,
} from "./editor";

const demo = (): EditorState => {
  const project = defaultProject();
  return { project, ui: initialUi(project) };
};
const empty = (): EditorState => {
  const project = { ...defaultProject(), groups: [], members: {} };
  return { project, ui: initialUi(project) };
};

describe("paint mode", () => {
  it("assigns to the active group, and a second click unassigns", () => {
    let s = selectGroup(demo(), "g1");
    s = clickTerritory(s, "NGA");
    expect(s.project.members.NGA).toBe("g1");
    s = clickTerritory(s, "NGA");
    expect(s.project.members.NGA).toBeUndefined();
  });

  it("moves a territory from another group (a territory is in at most one group)", () => {
    const s = clickTerritory(selectGroup(demo(), "g1"), "KEN");
    expect(s.project.members.KEN).toBe("g1");
  });

  it("with nothing selected, a click shows the breakdown and changes nothing", () => {
    const base = deselect(demo());
    const s = clickTerritory(base, "NGA");
    expect(s.project).toBe(base.project);
    expect(s.ui.view).toEqual({ type: "territory", code: "NGA" });
    expect(clickTerritory(empty(), "NGA").project.groups).toHaveLength(0);
  });
});

describe("deselect", () => {
  it("clears the active polity and returns the panel to the overview", () => {
    const s = deselect(selectGroup(demo(), "g2"));
    expect(s.ui.activeGroupId).toBeNull();
    expect(s.ui.view).toEqual({ type: "overview" });
  });
  it("is a no-op when nothing is selected", () => {
    const s = deselect(demo());
    expect(deselect(s)).toBe(s);
  });
});

describe("erase and inspect modes", () => {
  it("erase unassigns and never assigns", () => {
    const base = { ...demo(), ui: { ...demo().ui, mode: "erase" as const } };
    expect(clickTerritory(base, "KEN").project.members.KEN).toBeUndefined();
    expect(clickTerritory(base, "NGA").project).toBe(base.project);
  });

  it("inspect opens the territory view without changing the project", () => {
    const base = { ...demo(), ui: { ...demo().ui, mode: "inspect" as const, analysisOpen: false } };
    const s = clickTerritory(base, "KEN");
    expect(s.project).toBe(base.project);
    expect(s.ui.view).toEqual({ type: "territory", code: "KEN" });
    expect(s.ui.analysisOpen).toBe(true);
  });
});

describe("context menu actions", () => {
  it("assigns to the active group", () => {
    expect(assignToActive(selectGroup(demo(), "g2"), "NGA").project.members.NGA).toBe("g2");
  });
  it("starts painting with a territory's group", () => {
    const s = paintWithGroupOf({ ...demo(), ui: { ...demo().ui, mode: "erase" } }, "KEN");
    expect(s.ui).toMatchObject({ activeGroupId: "g3", mode: "paint" });
  });
});

describe("groups", () => {
  it("new group becomes active, in paint mode, shown in the panel", () => {
    const s = newGroup({ ...demo(), ui: { ...demo().ui, mode: "erase" } });
    const g = activeGroup(s)!;
    expect(g.name).toBe("Polity 5");
    expect(s.ui).toMatchObject({ mode: "paint", view: { type: "group", gid: g.id } });
  });

  it("picking a colour stores it as hex and records it as recent (unless it is a live preview)", () => {
    const s = pickColor(selectGroup(demo(), "g1"), "#ABCDEF");
    expect(activeGroup(s)!.color).toBe("#abcdef");
    expect(s.ui.recentColors).toEqual(["#abcdef"]);
    expect(pickColor(s, "#123456", false).ui.recentColors).toEqual(["#abcdef"]);
  });

  it("swatch and pattern recolour the active group, or create one", () => {
    expect(activeGroup(pickColor(selectGroup(demo(), "g1"), "#2c455d"))!.color).toBe("#2c455d");
    const s = pickPattern(empty(), "dots");
    expect(s.project.groups[0]).toMatchObject({ pattern: "dots" });
  });

  it("ignores empty renames", () => {
    const s = demo();
    expect(rename(s, "g1", "   ").project).toBe(s.project);
    expect(rename(s, "g1", " North ").project.groups[0]!.name).toBe("North");
  });

  it("delete unassigns members, picks a new active group and returns to the overview", () => {
    const s = remove(selectGroup(demo(), "g1"), "g1");
    expect(s.project.groups.map((g) => g.id)).toEqual(["g2", "g3", "g4"]);
    expect(s.project.members.MAR).toBeUndefined();
    expect(s.ui.activeGroupId).toBe("g2");
    expect(s.ui.view).toEqual({ type: "overview" });
  });

  it("reorders by id", () => {
    expect(reorder(demo(), "g4", "g1").project.groups.map((g) => g.id)).toEqual(["g4", "g1", "g2", "g3"]);
  });

  it("creates confederations and unions and nests polities in them", () => {
    let s = newGroup(demo(), { kind: "confederation" });
    const c = s.ui.activeGroupId!;
    expect(activeGroup(s)).toMatchObject({ kind: "confederation", name: "Confederation 1" });
    s = nest(s, "g1", c);
    expect(s.project.groups.find((g) => g.id === "g1")!.parentId).toBe(c);
    s = changeKind(s, c, "union");
    expect(activeGroup(s)!.kind).toBe("union");
    s = nest(s, "g1", null);
    expect(s.project.groups.find((g) => g.id === "g1")!.parentId).toBeNull();
  });
});

describe("categories and headline", () => {
  it("switching off the headline category moves the headline to the first enabled one", () => {
    const s = toggleCategory(demo(), "pop");
    expect(s.project.headline).toBe("growth");
  });
  it("cannot pick a disabled category as headline", () => {
    const s = toggleCategory(demo(), "gdp");
    expect(setHeadline(s, "gdp").project.headline).toBe("pop");
  });
});

describe("split and merge", () => {
  it("splits a country and merges it back, moving an open subdivision view to the country", () => {
    const ds = africa();
    let s = split(demo(), ds, "KEN");
    expect(s.project.split).toEqual(["KEN"]);
    const code = ds.subdivisions.get("KEN")![0]!.code;
    expect(s.project.members[code]).toBe("g3");
    s = inspectTerritory(s, code);
    s = mergeBack(s, ds, "KEN");
    expect(s.project.split).toEqual([]);
    expect(s.project.members.KEN).toBe("g3");
    expect(s.ui.view).toEqual({ type: "territory", code: "KEN" });
  });
});

describe("analysis navigation", () => {
  it("back from a territory opened from a group returns to that group", () => {
    const s = inspectTerritory(demo(), "KEN", "g3");
    expect(back(s).ui.view).toEqual({ type: "group", gid: "g3" });
    expect(back(inspectTerritory(demo(), "KEN")).ui.view).toEqual({ type: "overview" });
  });
  it("a view of a deleted group resolves to the overview", () => {
    const s = demo();
    expect(resolvedView({ ...s, ui: { ...s.ui, view: { type: "group", gid: "nope" } } })).toEqual({ type: "overview" });
  });
});
