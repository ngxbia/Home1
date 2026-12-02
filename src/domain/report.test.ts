import { describe, expect, it } from "vitest";
import { africa, world } from "../test/fixtures";
import { formatAgg, formatComparison, formatDelta, formatShare } from "./format";
import { defaultProject, renameGroup } from "./project";
import { commentaryPayload, commentaryPrompt, groupStatsCsv, presetCommentary } from "./report";

const ds = africa();
const W = world();

describe("formatting", () => {
  it("keeps small shares visible", () => {
    expect(formatShare(0.123)).toBe("12.3%");
    expect(formatShare(0.0012)).toBe("0.12%");
  });
  it("uses a true minus sign and units for differences", () => {
    expect(formatDelta("life", -2.34)).toBe("−2.3 yrs");
    expect(formatDelta("growth", 0.5)).toBe("+0.5 pts");
  });
  it("formats ranges and missing values", () => {
    expect(formatAgg("life", null)).toBe("—");
    expect(formatAgg("life", { kind: "range", min: 55, max: 77.1, minCode: "a", maxCode: "b", n: 2, of: 2 })).toBe("55.0 yrs – 77.1 yrs");
  });
  it("names the reference", () => {
    expect(formatComparison("pop", { ref: "scope", kind: "share", ratio: 0.5 }, "Africa")).toBe("50.0% of Africa");
  });
});

describe("CSV export", () => {
  it("has a header, one row per polity and the disclaimer", () => {
    const lines = groupStatsCsv(ds, defaultProject()).trim().split("\n");
    expect(lines[0]).toMatch(/^Polity,Type,Part of,Territories,Population \(Sum\)/);
    expect(lines[1]).toMatch(/^Maghreb,Polity,,4,102\.9,/);
    expect(lines.at(-1)).toMatch(/^Disclaimer,/);
  });

  it("neutralises formulas and quotes in user-typed names", () => {
    const p = renameGroup(defaultProject(), "g1", '=HYPERLINK("x")');
    const row = groupStatsCsv(ds, p).split("\n")[1]!;
    expect(row.startsWith(`"'=HYPERLINK(""x"")"`)).toBe(true);
  });
});

describe("commentary", () => {
  it("writes deterministic commentary naming the groups", () => {
    const text = presetCommentary(ds, W, defaultProject());
    expect(text).toMatch(/East African Community is the most populous polity/);
    expect(text).toMatch(/of Africa/);
    expect(text).toMatch(/world average/);
  });

  it("handles a project with no populated groups", () => {
    expect(presetCommentary(ds, W, { ...defaultProject(), members: {} })).toMatch(/No populated polities/);
  });

  it("builds a prompt that carries the data and the placeholder warning", () => {
    const prompt = commentaryPrompt(commentaryPayload(ds, W, defaultProject()));
    expect(prompt).toMatch(/territories\) in Africa/);
    expect(prompt).toMatch(/placeholders/);
    expect(prompt).toMatch(/"polity":"Maghreb"/);
  });
});
