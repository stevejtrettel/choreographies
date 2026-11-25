// House style for the gallery demos (stevejtrettel.site), canvas-2D edition.
// Adapted from elliptic-curve-viz/demos/_gallery/house.ts: the site palette and
// type, the title block, and the bottom pill bar. No three.js here; these demos
// are planar and draw on 2D canvases.

export type Look = "paper" | "dark";

export const lookFromUrl = (): Look => (new URLSearchParams(location.search).get("look") === "dark" ? "dark" : "paper");

const PALETTE = {
  paper: { bg: "#f7f5f0", ink: "#2c2c2c", secondary: "#6b6b6b", accent: "#3d5a80", border: "#ddd9d2", card: "rgba(247,245,240,0.82)", onAccent: "#fff", faint: "rgba(44,44,44,0.10)" },
  dark: { bg: "#1e1d1b", ink: "#d5d3cf", secondary: "#9a9894", accent: "#7a9abb", border: "#383735", card: "rgba(30,29,27,0.78)", onAccent: "#1e1d1b", faint: "rgba(213,211,207,0.10)" },
};
export type Palette = (typeof PALETTE)["paper"];
export const palette = (look: Look): Palette => PALETTE[look];

export const oklch = (L: number, C: number, h: number, a = 1): string => (a === 1 ? `oklch(${L} ${C} ${h})` : `oklch(${L} ${C} ${h} / ${a})`);

/** Fonts, base CSS, and the shared component classes (.g-title, .g-bar, .g-chip, …). */
export function installHouseStyle(look: Look): void {
  const p = palette(look);
  const fonts = document.createElement("link");
  fonts.rel = "stylesheet";
  fonts.href = "https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=IBM+Plex+Sans:wght@400;500&display=swap";
  document.head.appendChild(fonts);
  const css = document.createElement("style");
  css.textContent = `
    html, body { margin: 0; height: 100%; overflow: hidden; background: ${p.bg}; }
    .g-title { position: fixed; left: 28px; top: 24px; color: ${p.ink}; pointer-events: none; z-index: 2; }
    .g-title h1 { margin: 0; font: 500 22px/1.2 'EB Garamond', Georgia, serif; letter-spacing: 0.01em; }
    .g-title p { margin: 4px 0 0; font: italic 16px/1.35 'EB Garamond', Georgia, serif; color: ${p.secondary}; max-width: 40ch; }
    .g-card { background: ${p.card}; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); border: 1px solid ${p.border}; }
    .g-bar { position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%); z-index: 3;
      display: flex; align-items: center; gap: 12px; padding: 7px 14px; border-radius: 999px; white-space: nowrap;
      font: 400 13px/1 'IBM Plex Sans', 'Helvetica Neue', sans-serif; color: ${p.ink}; }
    .g-chip { border: 0; background: none; font: inherit; color: ${p.secondary}; padding: 6px 10px; border-radius: 999px; cursor: pointer; }
    .g-chip.on { color: ${p.onAccent}; background: ${p.accent}; }
    .g-sep { width: 1px; height: 18px; background: ${p.border}; }
    .g-play { width: 28px; height: 28px; border-radius: 50%; border: 1px solid ${p.border}; background: none; color: ${p.ink}; cursor: pointer; font-size: 11px; padding: 0; }
    .g-range { -webkit-appearance: none; appearance: none; width: 150px; height: 2px; background: ${p.border}; outline: none; }
    .g-range::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%; background: ${p.accent}; cursor: pointer; }
    .g-range::-moz-range-thumb { width: 14px; height: 14px; border: 0; border-radius: 50%; background: ${p.accent}; cursor: pointer; }
    .g-label { color: ${p.secondary}; font-size: 12px; }
    .g-readout { font: italic 16px/1 'EB Garamond', Georgia, serif; color: ${p.ink}; min-width: 7.5em; }
    canvas.g-stage { position: fixed; inset: 0; width: 100%; height: 100%; display: block; }
    @media (max-width: 640px) {
      .g-bar { flex-wrap: wrap; justify-content: center; border-radius: 16px; width: calc(100% - 32px); box-sizing: border-box; bottom: 12px; gap: 8px; white-space: normal; }
      .g-title { left: 16px; top: 14px; }
      .g-title h1 { font-size: 20px; }
      .g-title p { font-size: 14px; max-width: 30ch; } }
  `;
  document.head.appendChild(css);
}

export function addTitle(title: string, caption: string): void {
  const el = document.createElement("div");
  el.className = "g-title";
  const h = document.createElement("h1");
  h.textContent = title;
  const c = document.createElement("p");
  c.textContent = caption;
  el.append(h, c);
  document.body.appendChild(el);
}

/** The bottom pill bar; append controls to it. */
export function addBar(): HTMLDivElement {
  const bar = document.createElement("div");
  bar.className = "g-bar g-card";
  document.body.appendChild(bar);
  return bar;
}

/** A group of mutually exclusive chips; returns a setter for the selected key. */
export function chips<K extends string>(bar: HTMLElement, items: readonly [K, string][], initial: K, onPick: (k: K) => void): (k: K) => void {
  const buttons = new Map<K, HTMLButtonElement>();
  const set = (k: K) => { for (const [key, b] of buttons) b.classList.toggle("on", key === k); };
  for (const [key, label] of items) {
    const b = document.createElement("button");
    b.className = "g-chip";
    b.textContent = label;
    b.addEventListener("click", () => { set(key); onPick(key); });
    buttons.set(key, b);
    bar.appendChild(b);
  }
  set(initial);
  return set;
}

export function sep(bar: HTMLElement): void {
  const s = document.createElement("span");
  s.className = "g-sep";
  bar.appendChild(s);
}

/** A full-window canvas sized to the device pixel ratio; returns its context and CSS size. */
export function stage(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; size: () => { w: number; h: number } } {
  const canvas = document.createElement("canvas");
  canvas.className = "g-stage";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;
  let w = 0, h = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize);
  return { canvas, ctx, size: () => ({ w, h }) };
}

export const SERIF = "'EB Garamond', Georgia, serif";
export const SANS = "'IBM Plex Sans', 'Helvetica Neue', sans-serif";
