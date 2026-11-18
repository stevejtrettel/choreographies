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
