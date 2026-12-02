/**
 * Colour maths for group fills: parsing, OKLCH ↔ sRGB hex, palette families,
 * and the derived colours used by confederations (shades) and unions (tints).
 *
 * Outputs are always concrete `#rrggbb` strings so SVG/PNG export and
 * <input type="color"> work everywhere. OKLCH is used for generation because
 * equal steps in its lightness look like equal steps to the eye.
 * Conversion matrices: Björn Ottosson, "A perceptual color space for image processing" (2020).
 */

export interface Oklch {
  l: number; // 0–1
  c: number; // chroma, ~0–0.37
  h: number; // hue in degrees
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const toLinear = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const fromLinear = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

function oklabToLinearRgb(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function linearRgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363015525 * g + 0.0514770767 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const inGamut = (rgb: readonly number[]) => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

function oklchToLinear({ l, c, h }: Oklch) {
  const rad = (h * Math.PI) / 180;
  return oklabToLinearRgb(l, c * Math.cos(rad), c * Math.sin(rad));
}

/** OKLCH → #rrggbb. Out-of-gamut colours keep lightness and hue and lose chroma until they fit. */
export function oklchToHex(col: Oklch): string {
  let c = Math.max(0, col.c);
  let rgb = oklchToLinear({ ...col, c });
  if (!inGamut(rgb)) {
    let lo = 0;
    let hi = c;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear({ ...col, c: mid }))) lo = mid;
      else hi = mid;
    }
    c = lo;
    rgb = oklchToLinear({ ...col, c });
  }
  return (
    "#" +
    rgb
      .map((v) => Math.round(clamp(fromLinear(clamp(v, 0, 1)), 0, 1) * 255).toString(16).padStart(2, "0"))
      .join("")
  );
}

/** Parses #rgb, #rrggbb and oklch(L C H) (L as 0–1 or a percentage). Returns null for anything else. */
export function parseColor(input: string): Oklch | null {
  const s = input.trim().toLowerCase();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s);
  if (m) {
    const hex = m[1]!.length === 3 ? [...m[1]!].map((x) => x + x).join("") : m[1]!;
    const [r, g, b] = [0, 2, 4].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];
    const [L, a, bb] = linearRgbToOklab(r, g, b);
    const c = Math.hypot(a, bb);
    const h = c < 1e-4 ? 0 : ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
    return { l: L, c, h };
  }
  m = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*\)$/.exec(s);
  if (m) {
    const l = Number(m[1]) / (m[2] ? 100 : 1);
    const c = Number(m[3]);
    const h = Number(m[4]);
    if ([l, c, h].every(Number.isFinite)) return { l: clamp(l, 0, 1), c, h };
  }
  return null;
}

/** Any supported colour string → #rrggbb (fallback if unparseable). */
export function toHex(input: string, fallback = "#5980a6"): string {
  const p = parseColor(input);
  return p ? oklchToHex(p) : fallback;
}

/* ---------- palette ---------- */

export interface ColorFamily {
  id: string;
  label: string;
  /** Light → dark. */
  shades: string[];
  /** The family's most vivid shade, used for its button. */
  chip: string;
}

export const SHADES_PER_FAMILY = 9;

/** Lightness steps shared by every family (light → dark). */
const LIGHTNESS = Array.from({ length: SHADES_PER_FAMILY }, (_, i) => 0.95 - (i * (0.95 - 0.3)) / (SHADES_PER_FAMILY - 1));

const mostVivid = (shades: readonly string[]) =>
  shades.reduce((best, s) => ((parseColor(s)?.c ?? 0) > (parseColor(best)?.c ?? 0) ? s : best), shades[0]!);

function family(id: string, label: string, hue: number, maxChroma: number, peakL = 0.62): ColorFamily {
  const shades = LIGHTNESS.map((l) => {
      // Chroma peaks at the family's natural lightness and falls off towards white and black.
      const t = (l - peakL) / 0.45;
      const c = maxChroma * clamp(1 - t * t, 0.18, 1);
      return oklchToHex({ l, c, h: hue });
  });
  return { id, label, shades, chip: mostVivid(shades) };
}

/** The Industry design system's steel-blue accent ramp, kept as its own family (light → dark). */
const STEEL: ColorFamily = {
  id: "steel",
  label: "Steel",
  shades: ["#eef6ff", "#d6ebff", "#b5d9fd", "#94bce3", "#749dc4", "#5980a6", "#416180", "#2c455d", "#1d2d3d"],
  chip: "#5980a6",
};

export const COLOR_FAMILIES: readonly ColorFamily[] = [
  STEEL,
  family("red", "Reds", 25, 0.2),
  family("orange", "Oranges", 50, 0.18, 0.7),
  family("yellow", "Yellows", 95, 0.17, 0.86),
  family("lime", "Limes", 125, 0.18, 0.8),
  family("green", "Greens", 150, 0.16, 0.65),
  family("teal", "Teals", 185, 0.12, 0.68),
  family("cyan", "Cyans", 215, 0.13, 0.7),
  family("blue", "Blues", 255, 0.17),
  family("indigo", "Indigos", 280, 0.17, 0.55),
  family("purple", "Purples", 310, 0.17, 0.58),
  family("pink", "Pinks", 355, 0.17, 0.66),
  family("brown", "Browns", 55, 0.07, 0.55),
  family("grey", "Greys", 250, 0.012),
];

/** The family containing this exact colour, if any. */
export function familyOf(color: string): ColorFamily | null {
  const hex = color.toLowerCase();
  return COLOR_FAMILIES.find((f) => f.shades.includes(hex)) ?? null;
}

/* ---------- recently used ---------- */

export const MAX_RECENT = 12;

/** Most recent first, no duplicates, capped. */
export function pushRecent(recent: readonly string[], color: string): string[] {
  const hex = color.toLowerCase();
  return [hex, ...recent.filter((c) => c !== hex)].slice(0, MAX_RECENT);
}

/* ---------- derived colours (confederations and unions) ---------- */

/**
 * The i-th of n shades of a base colour, for a confederation's member polities.
 * Shades spread around the base lightness, staying distinguishable and inside a readable band.
 */
export function shadeOf(base: string, i: number, n: number): string {
  const p = parseColor(base);
  if (!p) return base;
  if (n <= 1) return oklchToHex({ ...p, l: clamp(p.l + 0.12, 0.3, 0.92) });
  const lo = clamp(Math.min(p.l, 0.9) - 0.22, 0.3, 0.8);
  const hi = clamp(Math.max(p.l, 0.4) + 0.22, 0.45, 0.93);
  const l = hi - ((hi - lo) * i) / (n - 1);
  return oklchToHex({ ...p, l });
}

/** Mix `color` towards `tint` by `amount` (0–1) in OKLab, for a union's member polities. */
export function tintToward(color: string, tint: string, amount = 0.3): string {
  const a = parseColor(color);
  const b = parseColor(tint);
  if (!a || !b) return color;
  const lab = (x: Oklch) => [x.l, x.c * Math.cos((x.h * Math.PI) / 180), x.c * Math.sin((x.h * Math.PI) / 180)] as const;
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  const L = l1 + (l2 - l1) * amount;
  const A = a1 + (a2 - a1) * amount;
  const B = b1 + (b2 - b1) * amount;
  const c = Math.hypot(A, B);
  return oklchToHex({ l: L, c, h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 });
}
