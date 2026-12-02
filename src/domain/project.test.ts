import { describe, expect, it } from "vitest";
import { africa } from "../test/fixtures";
import {
  addGroup, deleteGroup, defaultProject, membersOf, normalizeProject, reorderGroups, setCategory, toggleMembership, unassigned,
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
    expect(p.groups).toEqual([{ id: "x", name: "X", color: "#000", pattern: "solid" }]);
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
