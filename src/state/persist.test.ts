import { describe, expect, it } from "vitest";
import { defaultProject } from "../domain/project";
import { africa } from "../test/fixtures";
import { loadProject, saveProject, STORAGE_KEY, type KeyValueStore } from "./persist";

const memory = (init: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } => {
  const data = { ...init };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
};

describe("project persistence", () => {
  const ds = africa();

  it("round-trips a project", () => {
    const store = memory();
    const p = { ...defaultProject(), title: "Saved" };
    saveProject(store, p);
    expect(loadProject(store, ds)).toEqual(p);
  });

  it("falls back to the demo project when nothing or garbage is stored", () => {
    expect(loadProject(memory(), ds)).toEqual(defaultProject());
    expect(loadProject(memory({ [STORAGE_KEY]: "{not json" }), ds)).toEqual(defaultProject());
    expect(loadProject(null, ds)).toEqual(defaultProject());
  });

  it("normalises what it loads (unknown territories and bad aggregations are dropped)", () => {
    const raw = { ...defaultProject(), members: { NGA: "g1", SOL: "g1" }, categories: { life: { on: true, agg: "sum" } } };
    const p = loadProject(memory({ [STORAGE_KEY]: JSON.stringify(raw) }), ds);
    expect(p.members).toEqual({ NGA: "g1" });
    expect(p.categories.life.agg).toBe("wavg");
  });

  it("ignores storage that throws", () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(loadProject(broken, ds)).toEqual(defaultProject());
    expect(() => saveProject(broken, defaultProject())).not.toThrow();
  });
});
