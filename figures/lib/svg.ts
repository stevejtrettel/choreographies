// A small SVG writer for paper figures. Figures are strings of SVG, in points,
// with the paper's fonts embedded (Computer Modern, from KaTeX's font files), so
// the .svg stands alone and converts to a vector PDF with the same letters as
// the text around it (figures/build.ts).

import { readFileSync } from "node:fs";

import { DOMAIN_HEIGHT } from "../../src/index.ts";
import { FONT, INK, PAPER } from "./style.ts";

const fontFile = (name: string): string =>
  readFileSync(new URL(`../../node_modules/katex/dist/fonts/${name}.woff2`, import.meta.url)).toString("base64");

/** @font-face rules for upright and math-italic Computer Modern. */
function fontFaces(): string {
  const face = (family: string, file: string) =>
    `@font-face { font-family: "${family}"; src: url(data:font/woff2;base64,${fontFile(file)}) format("woff2"); }`;
  return face("CM", "KaTeX_Main-Regular") + "\n" + face("CM Math", "KaTeX_Math-Italic");
}

/** A number as SVG wants it: at most `digits` decimals, no trailing zeros. */
export const n = (x: number, digits = 2): string => {
  const s = x.toFixed(digits);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
};

/**
 * The outline of the Anosova domain (src/coords/anosova.ts) as path data: from E = (0, 0) along
 * the axis to B = (1/2, 0), the arc about (−1/2, 0) up to L = (0, √3/2), and closed down the
 * y-axis. X and Y take the plane to the page; `unit` is the length of 1 on the page.
 */
export const domainPath = (X: (x: number) => number, Y: (y: number) => number, unit: number): string =>
  `M${n(X(0))},${n(Y(0))} L${n(X(0.5))},${n(Y(0))} A${n(unit)},${n(unit)} 0 0 0 ${n(X(0))},${n(Y(DOMAIN_HEIGHT))} Z`;

const escape = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Attributes as a string: { stroke: "red", "stroke-width": 1 } → ` stroke="red" stroke-width="1"`. */
export function attrs(a: Record<string, string | number | undefined>): string {
  let out = "";
  for (const [k, v] of Object.entries(a)) if (v !== undefined) out += ` ${k}="${typeof v === "number" ? n(v, 3) : v}"`;
  return out;
}

export interface TextOptions {
  readonly anchor?: "start" | "middle" | "end";
  readonly size?: number;
  readonly fill?: string;
  /** Draw a paper-colored halo behind the letters, so they read on top of lines. */
  readonly halo?: boolean;
  /** Rotation in degrees about (x, y). */
  readonly rotate?: number;
}

/**
 * Text in the paper's fonts, from a little TeX-like markup:
 *   letters are math italic, digits and punctuation upright;
 *   `_x` or `_{…}` is a subscript, `^x` or `^{…}` a superscript, `'` a prime;
 *   `\text{…}` is upright text (words).
 * Example: label(10, 20, "m_1"), label(0, 0, "F_{12}"), label(0, 0, "\\text{period }T").
 * (x, y) is the baseline at the anchor.
 */
export function label(x: number, y: number, tex: string, options: TextOptions = {}): string {
  const size = options.size ?? FONT.label;
  const spans: string[] = [];
  // `raise`: how far above the baseline to set the run, in font sizes (subscripts negative).
  const run = (s: string, upright: boolean, raise: number) => {
    const small = raise !== 0;
    const shift = small ? ` dy="${n(-raise * size)}" font-size="${n(0.72 * size)}"` : "";
    const back = `<tspan dy="${n(raise * size)}" font-size="${n(size)}">\u200b</tspan>`; // back to the baseline
    // Split into letters (italic) and everything else (upright).
    for (const part of upright ? [s] : s.match(/[A-Za-zα-ωΑ-Ω]+|[^A-Za-zα-ωΑ-Ω]+/g) ?? []) {
      const italic = !upright && /[A-Za-zα-ωΑ-Ω]/.test(part);
      // A prime is the glyph ′ raised and shrunk, as TeX sets it.
      for (const piece of part.split(/(')/)) {
        if (piece === "") continue;
        if (piece === "'") {
          spans.push(`<tspan font-family="CM" dy="${n(-0.36 * size)}" font-size="${n(0.7 * size)}">′</tspan>`);
          spans.push(`<tspan dy="${n(0.36 * size)}" font-size="${n(size)}">\u200b</tspan>`);
        } else {
          spans.push(`<tspan font-family="${italic ? "CM Math" : "CM"}"${shift}>${escape(piece)}</tspan>`);
          if (small) spans.push(back);
        }
      }
    }
  };
  // Tokens: \text{…}, _{…}, _x, ^{…}, ^x, or a run of anything else.
  const tokens = tex.match(/\\text\{[^}]*\}|[_^]\{[^}]*\}|[_^].|[^_^\\]+/g) ?? [];
  for (const tok of tokens) {
    const raise = tok[0] === "_" ? -0.22 : tok[0] === "^" ? 0.38 : 0;
    if (tok.startsWith("\\text{")) run(tok.slice(6, -1), true, 0);
    else if (raise !== 0) run(tok[1] === "{" ? tok.slice(2, -1) : tok.slice(1), false, raise);
    else run(tok, false, 0);
  }
  const a = attrs({
    x, y, "font-size": size, "text-anchor": options.anchor ?? "start",
    transform: options.rotate !== undefined ? `rotate(${n(options.rotate)} ${n(x)} ${n(y)})` : undefined,
  });
  const body = spans.join("");
  const halo = options.halo
    ? `<text${a} stroke="${PAPER}" stroke-width="${n(0.2 * size)}" stroke-linejoin="round" fill="${PAPER}">${body}</text>`
    : "";
  return `${halo}<text${a} fill="${options.fill ?? INK}">${body}</text>`;
}

/** A complete SVG file, `width` × `height` points, on white. */
export function svgDocument(width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${n(width)}pt" height="${n(height)}pt" viewBox="0 0 ${n(width)} ${n(height)}">
<style>
${fontFaces()}
text { font-family: "CM"; }
</style>
<rect width="${n(width)}" height="${n(height)}" fill="${PAPER}"/>
${body}
</svg>
`;
}

/** A map from mathematical coordinates to the page, with one scale on both axes and y up. */
export interface Frame {
  readonly scale: number;
  x(x: number): number;
  y(y: number): number;
  /** A point as "x,y" page coordinates. */
  p(x: number, y: number): string;
}

/** The frame that fits the box [x0, x1] × [y0, y1] inside the page rectangle, centered. */
export function fitFrame(
  box: { x0: number; y0: number; x1: number; y1: number },
  rect: { left: number; top: number; width: number; height: number },
): Frame {
  const scale = Math.min(rect.width / (box.x1 - box.x0), rect.height / (box.y1 - box.y0));
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  const mx = (box.x0 + box.x1) / 2, my = (box.y0 + box.y1) / 2;
  const X = (x: number) => cx + (x - mx) * scale, Y = (y: number) => cy - (y - my) * scale;
  return { scale, x: X, y: Y, p: (x, y) => `${n(X(x))},${n(Y(y))}` };
}
