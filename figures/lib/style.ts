// The look shared by every paper figure: sizes, colors, and the labelling of the
// bodies. Lengths are in points (1/72 inch), the unit LaTeX uses, so a figure
// included at its natural size has the stroke widths and font sizes written here.

/** Text width of amsart (the paper's class), in points. Full-width figures are this wide. */
export const TEXT_WIDTH = 360;

/** Font sizes in points. The paper's captions are 9pt; labels sit just under that. */
export const FONT = { label: 8.5, small: 7, tiny: 6 } as const;

export const INK = "#1a1a1a"; //        outlines, labels
export const INK_SOFT = "#6b6a66"; //   secondary labels, ticks
export const RULE = "#b9b8b2"; //       construction lines (brake triangles, guides)
export const FAINT = "#e6e5e0"; //      fills of construction shapes
export const PAPER = "#ffffff";

export const STROKE = { orbit: 0.9, outline: 0.6, guide: 0.45, hair: 0.3 } as const;

/**
 * The paper's name (1, 2, 3) for each body of the code, by the code's index 0, 1, 2.
 *
 * The code puts bodies 1, 2 at (−1/2, 0), (1/2, 0) and body 3 at (x, y). The
 * paper (Fig. 2, §5.3 and its cylinder pictures) calls the free body m1 and
 * the two on the axis m2 (left) and m3 (right). Change this one line to
 * relabel every figure.
 */
export const PAPER_NAME: readonly [number, number, number] = [2, 3, 1];

/** Colors by the paper's body name: body 1 blue, body 2 orange, body 3 green. */
const BY_NAME = ["#2a78d6", "#eb6834", "#1baf7a"] as const;

/** The color of a body, by the code's index 0, 1, 2. The same on the website (viz/theme.ts). */
export const bodyColor = (index: number): string => BY_NAME[PAPER_NAME[index]! - 1]!;

/** The color of the body the paper calls `name` (1, 2, 3). */
export const colorOfName = (name: number): string => BY_NAME[name - 1]!;

/** Mix a "#rrggbb" color toward white: amount 0 is the color, 1 is white. */
export function tint(color: string, amount: number): string {
  const c = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return "#" + c.map((v) => Math.round(v + (255 - v) * amount).toString(16).padStart(2, "0")).join("");
}

/** "#rrggbb" as [r, g, b] in 0–255. */
export const rgb = (color: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];

// ---- Shades of a body's color, in OKLCH (lightness, chroma, hue), where equal
// steps of lightness look equal and changing lightness does not shift the hue.

/** "#rrggbb" → OKLab [L, a, b]. */
export function toOklab(color: string): [number, number, number] {
  const [r, g, b] = rgb(color).map((v) => { const u = v / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** OKLab → [r, g, b] in 0–255 (clipped to what a screen can show). */
export function fromOklab(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return linear.map((x) => { const u = Math.min(1, Math.max(0, x)); return Math.round(255 * (u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055)); }) as [number, number, number];
}

/**
 * A shade of the color of body `name` (1, 2, 3): t = 0 is the lightest, 1 the
 * darkest that still carries black labels, 0.5 about the wash used elsewhere.
 */
export function shade(name: number, t: number): [number, number, number] {
  const [, a, b] = toOklab(colorOfName(name)), hue = Math.atan2(b, a);
  const L = 0.93 - 0.3 * t, C = 0.035 + 0.1 * t;
  return fromOklab(L, C * Math.cos(hue), C * Math.sin(hue));
}

/** The wash under line drawings: a light version of body `name`'s color. */
export const wash = (name: number): [number, number, number] => rgb(tint(colorOfName(name), 0.52));

/**
 * The color of body `name` at a brightness from 0 (deep) to 1 (pale), for
 * fills in which brightness carries a number. Pale still has the hue, and deep
 * still carries black labels.
 */
export function glow(name: number, brightness: number): [number, number, number] {
  const [, a, b] = toOklab(colorOfName(name)), hue = Math.atan2(b, a);
  const L = 0.6 + 0.35 * brightness, C = 0.135 - 0.1 * brightness;
  return fromOklab(L, C * Math.cos(hue), C * Math.sin(hue));
}
