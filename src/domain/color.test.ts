import { describe, expect, it } from "vitest";
import {
  COLOR_FAMILIES,
  familyOf,
  MAX_RECENT,
  oklchToHex,
  parseColor,
  pushRecent,
  SHADES_PER_FAMILY,
  shadeOf,
  tintToward,
  toHex,
} from "./color";

const HEX = /^#[0-9a-f]{6}$/;

describe("conversion", () => {
  it("round-trips sRGB hex through OKLCH", () => {
    for (const hex of ["#000000", "#ffffff", "#5980a6", "#ff0000", "#00ff00", "#0000ff", "#c0ffee", "#123456"]) {
      expect(oklchToHex(parseColor(hex)!)).toBe(hex);
    }
  });

  it("reads #rgb and oklch() strings", () => {
    expect(toHex("#fff")).toBe("#ffffff");
    expect(toHex("oklch(0.62 0.055 255)")).toMatch(HEX);
    expect(toHex("oklch(62% 0.055 255)")).toBe(toHex("oklch(0.62 0.055 255)"));
  });

  it("falls back for unparseable input", () => {
    expect(parseColor("var(--color-accent)")).toBeNull();
    expect(toHex("not a colour", "#111111")).toBe("#111111");
  });

  it("maps out-of-gamut colours into sRGB instead of clipping channels", () => {
    const hex = oklchToHex({ l: 0.7, c: 0.4, h: 150 });
    expect(hex).toMatch(HEX);
    expect(parseColor(hex)!.h).toBeCloseTo(150, -1);
  });
});

describe("palette", () => {
  it("has many families, each a light-to-dark run of distinct concrete colours", () => {
    expect(COLOR_FAMILIES.length).toBeGreaterThanOrEqual(12);
    for (const f of COLOR_FAMILIES) {
      expect(f.shades, f.id).toHaveLength(SHADES_PER_FAMILY);
      expect(new Set(f.shades).size, f.id).toBe(SHADES_PER_FAMILY);
      const ls = f.shades.map((s) => parseColor(s)!.l);
      for (let i = 1; i < ls.length; i++) expect(ls[i]!, `${f.id}[${i}]`).toBeLessThan(ls[i - 1]!);
      for (const s of f.shades) expect(s).toMatch(HEX);
    }
  });

  it("families are unique by id and every shade belongs to exactly one family", () => {
    expect(new Set(COLOR_FAMILIES.map((f) => f.id)).size).toBe(COLOR_FAMILIES.length);
    expect(familyOf("#5980A6")?.id).toBe("steel");
    expect(familyOf(COLOR_FAMILIES[1]!.shades[4]!)?.id).toBe(COLOR_FAMILIES[1]!.id);
    expect(familyOf("#010203")).toBeNull();
  });

  it("reds are red and greens are green", () => {
    const hue = (id: string) => parseColor(COLOR_FAMILIES.find((f) => f.id === id)!.shades[4]!)!.h;
    expect(hue("red")).toBeCloseTo(25, -1);
    expect(hue("green")).toBeCloseTo(150, -1);
  });
});

describe("recent colours", () => {
  it("puts the newest first, removes duplicates and caps the list", () => {
    let r: string[] = [];
    r = pushRecent(r, "#AAAAAA");
    r = pushRecent(r, "#bbbbbb");
    r = pushRecent(r, "#aaaaaa");
    expect(r).toEqual(["#aaaaaa", "#bbbbbb"]);
    for (let i = 0; i < 20; i++) r = pushRecent(r, `#0000${String(i).padStart(2, "0")}`);
    expect(r).toHaveLength(MAX_RECENT);
  });
});

describe("derived colours", () => {
  it("confederation shades keep the hue, differ in lightness, and stay distinct", () => {
    const base = "#b03a2e";
    const shades = [0, 1, 2, 3].map((i) => shadeOf(base, i, 4));
    expect(new Set(shades).size).toBe(4);
    const hb = parseColor(base)!.h;
    for (const s of shades) expect(Math.abs(parseColor(s)!.h - hb)).toBeLessThan(8);
    const ls = shades.map((s) => parseColor(s)!.l);
    for (let i = 1; i < ls.length; i++) expect(ls[i]!).toBeLessThan(ls[i - 1]!);
  });

  it("union tint moves a member's colour toward the union colour without replacing it", () => {
    const member = "#2e8b57";
    const union = "#b03a2e";
    const t = tintToward(member, union, 0.3);
    expect(t).not.toBe(member);
    const d = (x: string, y: string) => {
      const a = parseColor(x)!;
      const b = parseColor(y)!;
      return Math.hypot(a.l - b.l, a.c - b.c);
    };
    expect(tintToward(member, union, 0)).toBe(member);
    expect(tintToward(member, union, 1)).toBe(union);
    expect(d(t, member)).toBeLessThan(d(member, union));
  });
});
