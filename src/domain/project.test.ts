import { describe, expect, it } from "vitest";
import { africa } from "../test/fixtures";
import { shadeOf, tintToward } from "./color";
import {
  addGroup, canNest, childrenOf, deleteGroup, defaultProject, directMembersOf, membersOf, moveGroup, normalizeProject,
  polityColors, reorderGroups, setCategory, setKind, setParent, toggleMembership, treeOrder, unassigned, UNION_TINT,
} from "./project";

const ds = africa();

describe("default project", () => {
  it("only references territories that exist", () => {
    const p = defaultProject();
    for (const code of Object.keys(p.members)) expect(ds.byCode.has(code), code).toBe(true);
    expect(membersOf(p, ds, "g1")).toEqual(["MAR", "DZA", "TUN", "LBY"]);
    expect(unassigned(p, ds).length).toBe(50 - 24);
  });
});

describe("operations", () => {
  it("paint toggles membership and moves territories between groups", () => {
    let p = defaultProject();
    p = toggleMembership(p, "NGA", "g1");
    expect(p.members.NGA).toBe("g1");
    p = toggleMembership(p, "NGA", "g1");
    expect(p.members.NGA).toBeUndefined();
    p = toggleMembership(p, "MAR", "g2"); // already in g1 → moves
    expect(p.members.MAR).toBe("g2");
  });

  it("does not mutate the input", () => {
    const p = defaultProject();
    toggleMembership(p, "NGA", "g1");
    expect(p.members.NGA).toBeUndefined();
  });

  it("adds groups with fresh ids and deletes them with their members", () => {
    const { project, id } = addGroup(defaultProject());
    expect(id).toBe("g5");
    const p = deleteGroup(project, "g1");
    expect(p.groups.map((g) => g.id)).toEqual(["g2", "g3", "g4", "g5"]);
    expect(membersOf(p, ds, "g1")).toEqual([]);
    expect(p.members.MAR).toBeUndefined();
  });

  it("reorders the legend", () => {
    const p = reorderGroups(defaultProject(), 0, 3);
    expect(p.groups.map((g) => g.id)).toEqual(["g2", "g3", "g4", "g1"]);
  });

  it("refuses to sum an intensive category", () => {
    const p = setCategory(defaultProject(), "life", { agg: "sum" });
    expect(p.categories.life.agg).toBe("wavg");
  });

  it("moves the headline stat when its category is switched off", () => {
    const p = setCategory(defaultProject(), "pop", { on: false });
    expect(p.headline).toBe("growth");
  });
});

describe("normalizeProject", () => {
  it("returns the default for garbage", () => {
    expect(normalizeProject("nope", ds)).toEqual(defaultProject());
  });

  it("drops unknown territories, dangling group refs and invalid settings", () => {
    const p = normalizeProject(
      {
        groups: [{ id: "x", name: "X", color: "#000", pattern: "zigzag" }, { id: "x", name: "dup" }],
        members: { NGA: "x", ATL: "x", GHA: "missing" },
        categories: { life: { on: true, agg: "sum" } },
        headline: "nonsense",
        bench: "galaxy",
      },
      ds,
    );
    expect(p.groups).toEqual([{ id: "x", name: "X", color: "#000", pattern: "solid", kind: "polity", parentId: null }]);
    expect(p.members).toEqual({ NGA: "x" });
    expect(p.categories.life.agg).toBe("wavg");
    expect(p.headline).toBe("pop");
    expect(p.bench).toBe("both");
  });

  it("round-trips a valid project", () => {
    const p = defaultProject();
    expect(normalizeProject(JSON.parse(JSON.stringify(p)), ds)).toEqual(p);
  });
});

describe("confederations and unions", () => {
  // Demo + a union "U" holding a confederation "C" (holding Maghreb and Sahel Belt) and East African Community.
  const build = () => {
    let p = defaultProject();
    let r = addGroup(p, { kind: "union", name: "U", color: "#b03a2e" });
    p = r.project;
    const u = r.id;
    r = addGroup(p, { kind: "confederation", name: "C", color: "#2e8b57", parentId: u });
    p = r.project;
    const c = r.id;
    p = setParent(p, "g1", c);
    p = setParent(p, "g2", c);
    p = setParent(p, "g3", u);
    return { p, u, c };
  };

  it("a polity's figures cover every nested territory, with no double counting", () => {
    const { p, u, c } = build();
    expect(membersOf(p, ds, c)).toHaveLength(4 + 6);
    expect(membersOf(p, ds, u)).toHaveLength(4 + 6 + 7);
    expect(new Set(membersOf(p, ds, u)).size).toBe(17);
    expect(directMembersOf(p, ds, u)).toEqual([]);
  });

  it("only confederations and unions can contain polities, and never themselves", () => {
    const { p, u, c } = build();
    expect(setParent(p, "g4", "g1")).toBe(p); // g1 is a plain polity
    expect(setParent(p, u, c)).toBe(p); // c is inside u: would be a cycle
    expect(setParent(p, c, c)).toBe(p);
    expect(canNest(p, "g4", u)).toBe(true);
  });

  it("each polity has at most one parent", () => {
    const { p, u } = build();
    const q = setParent(p, "g1", u);
    expect(q.groups.find((g) => g.id === "g1")!.parentId).toBe(u);
    expect(childrenOf(q, u).map((g) => g.id)).toContain("g1");
  });

  it("lists polities depth-first for the legend", () => {
    const { p, u, c } = build();
    expect(treeOrder(p).map((x) => [x.group.id, x.depth])).toEqual([
      ["g4", 0],
      [u, 0],
      ["g3", 1],
      [c, 1],
      ["g1", 2],
      ["g2", 2],
    ]);
  });

  it("confederation members are drawn in distinct shades of its colour; union members keep theirs, tinted", () => {
    const { p, u, c } = build();
    const colors = polityColors(p);
    const conf = colors.get(c)!;
    expect(colors.get(c)).toBe(tintToward("#2e8b57", "#b03a2e", UNION_TINT)); // C is itself a union member
    expect(colors.get("g1")).toBe(shadeOf(conf, 0, 2));
    expect(colors.get("g2")).toBe(shadeOf(conf, 1, 2));
    expect(colors.get("g1")).not.toBe(colors.get("g2"));
    expect(colors.get("g3")).toBe(tintToward("#5980a6", "#b03a2e", UNION_TINT));
    expect(colors.get("g4")).toBe("#b5d9fd"); // top level: own colour
    expect(colors.get(u)).toBe("#b03a2e");
  });

  it("deleting a confederation moves its members up a level", () => {
    const { p, u, c } = build();
    const q = deleteGroup(p, c);
    expect(q.groups.find((g) => g.id === "g1")!.parentId).toBe(u);
    expect(q.members.MAR).toBe("g1");
  });

  it("turning a union into a plain polity moves its members up", () => {
    const { p, u } = build();
    const q = setKind(p, u, "polity");
    expect(childrenOf(q, u)).toEqual([]);
    expect(q.groups.find((g) => g.id === "g3")!.parentId).toBeNull();
  });

  it("drag-and-drop moves a polity next to the target and into the target's parent", () => {
    const { p, c } = build();
    const q = moveGroup(p, "g4", "g1");
    expect(q.groups.find((g) => g.id === "g4")!.parentId).toBe(c);
    const order = treeOrder(q).map((x) => x.group.id);
    expect(order.indexOf("g4")).toBeLessThan(order.indexOf("g1"));
    const { p: p2, u } = build();
    expect(moveGroup(p2, u, "g1")).toBe(p2); // can't drop a union inside its own confederation
  });

  it("normalizeProject keeps valid nesting and repairs invalid parents and cycles", () => {
    const raw = {
      ...defaultProject(),
      groups: [
        { id: "a", name: "A", color: "#000000", pattern: "solid", kind: "union", parentId: "b" },
        { id: "b", name: "B", color: "#000000", pattern: "solid", kind: "confederation", parentId: "a" },
        { id: "c", name: "C", color: "#000000", pattern: "solid", kind: "polity", parentId: "b" },
        { id: "d", name: "D", color: "#000000", pattern: "solid", kind: "polity", parentId: "c" },
        { id: "e", name: "E", color: "#000000", pattern: "solid", kind: "empire", parentId: "nope" },
      ],
      members: {},
    };
    const q = normalizeProject(raw, ds);
    const parent = (id: string) => q.groups.find((g) => g.id === id)!.parentId;
    expect([parent("a"), parent("b")].filter((x) => x === null).length).toBeGreaterThanOrEqual(1); // cycle broken
    expect(parent("c")).toBe("b");
    expect(parent("d")).toBeNull(); // a plain polity can't contain others
    expect(q.groups.find((g) => g.id === "e")).toMatchObject({ kind: "polity", parentId: null });
  });
});
