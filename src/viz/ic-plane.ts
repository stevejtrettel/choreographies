// SVG picker for the Šuvakov–Dmitrašinović initial-condition plane (vx, vy).
// Shows the bound region E < 0, known orbits as labelled points, and the current
// choice; click to pick, hover for values.

import type { Theme } from "./theme.ts";

export interface PlanePoint {
  readonly id: string;
  readonly label: string;
  readonly vx: number;
  readonly vy: number;
  /** Label placement: right of the dot (default), left, or above. */
  readonly labelAt?: "right" | "left" | "above";
}

export interface IcPlaneOptions {
  readonly points: readonly PlanePoint[];
  /** Energy as a function of (vx, vy), shown on hover. */
  readonly energy: (vx: number, vy: number) => number;
  /** Radius of the bound region vx² + vy² < r². */
  readonly boundRadius: number;
  readonly onPick: (vx: number, vy: number, id?: string) => void;
}

const SVG = "http://www.w3.org/2000/svg";
const SIZE = 300, PAD_L = 44, PAD_B = 34, PAD_T = 22, PAD_R = 12;
const MAX = 1; // axes run over [0, MAX] × [0, MAX]

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

export class IcPlane {
  private readonly svg: SVGSVGElement;
  private readonly current: SVGCircleElement;
  private readonly hover: SVGGElement;
  private readonly hoverText: SVGTextElement;
  private readonly options: IcPlaneOptions;

  constructor(container: HTMLElement, options: IcPlaneOptions) {
    this.options = options;
    const W = PAD_L + SIZE + PAD_R, H = PAD_T + SIZE + PAD_B;
    this.svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "ic-plane", role: "img" });
    this.svg.appendChild(el("title")).textContent = "Initial-condition plane: click to launch an orbit";
    const X = (vx: number) => PAD_L + (vx / MAX) * SIZE, Y = (vy: number) => PAD_T + SIZE - (vy / MAX) * SIZE;

    // Bound region (quarter disc) and frame.
    const r = options.boundRadius;
    this.svg.append(
      el("rect", { x: X(0), y: Y(MAX), width: SIZE, height: SIZE, class: "ic-unbound" }),
      el("path", { d: `M ${X(0)} ${Y(0)} L ${X(r)} ${Y(0)} A ${(r / MAX) * SIZE} ${(r / MAX) * SIZE} 0 0 0 ${X(0)} ${Y(r)} Z`, class: "ic-bound" }),
    );
    for (let t = 0; t <= MAX + 1e-9; t += 0.25) {
      this.svg.append(
        el("line", { x1: X(t), y1: Y(0), x2: X(t), y2: Y(MAX), class: "ic-grid" }),
        el("line", { x1: X(0), y1: Y(t), x2: X(MAX), y2: Y(t), class: "ic-grid" }),
      );
      const tx = el("text", { x: X(t), y: Y(0) + 16, "text-anchor": "middle", class: "ic-tick" }); tx.textContent = t.toFixed(2);
      const ty = el("text", { x: X(0) - 6, y: Y(t) + 4, "text-anchor": "end", class: "ic-tick" }); ty.textContent = t.toFixed(2);
      this.svg.append(tx, ty);
    }
    const lx = el("text", { x: X(MAX), y: Y(0) + 30, "text-anchor": "end", class: "ic-axis" }); lx.textContent = "vx";
    const ly = el("text", { x: X(0) - 6, y: Y(MAX) - 10, "text-anchor": "end", class: "ic-axis" }); ly.textContent = "vy";
    const lb = el("text", { x: X(0.04), y: Y(0.04), class: "ic-note" }); lb.textContent = "bound (E < 0)";
    this.svg.append(lx, ly, lb);

    // Known orbits.
    for (const p of options.points) {
      const g = el("g", { class: "ic-point", tabindex: 0 });
      g.append(el("circle", { cx: X(p.vx), cy: Y(p.vy), r: 4.5 }));
      const at = p.labelAt ?? "right";
      const label = el("text", at === "left"
        ? { x: X(p.vx) - 7, y: Y(p.vy) + 4, "text-anchor": "end" }
        : at === "above"
          ? { x: X(p.vx), y: Y(p.vy) - 8, "text-anchor": "middle" }
          : { x: X(p.vx) + 7, y: Y(p.vy) + 4 });
      label.textContent = p.label;
      const tip = el("title"); tip.textContent = `${p.label}: vx = ${p.vx}, vy = ${p.vy}`;
      g.append(label, tip);
      g.addEventListener("click", (e) => { e.stopPropagation(); this.options.onPick(p.vx, p.vy, p.id); });
      this.svg.append(g);
    }

    // Current choice and hover readout.
    this.current = el("circle", { r: 7, class: "ic-current", visibility: "hidden" });
    this.hover = el("g", { class: "ic-hover", visibility: "hidden" });
    this.hoverText = el("text", { x: X(MAX) - 4, y: Y(MAX) + 14, "text-anchor": "end" });
    this.hover.append(this.hoverText);
    this.svg.append(this.current, this.hover);

    const toPlane = (e: MouseEvent): [number, number] | null => {
      const pt = this.svg.createSVGPoint();
      pt.x = e.clientX; pt.y = e.clientY;
      const p = pt.matrixTransform(this.svg.getScreenCTM()!.inverse());
      const vx = ((p.x - PAD_L) / SIZE) * MAX, vy = ((PAD_T + SIZE - p.y) / SIZE) * MAX;
      return vx >= 0 && vx <= MAX && vy >= 0 && vy <= MAX ? [vx, vy] : null;
    };
    this.svg.addEventListener("mousemove", (e) => {
      const v = toPlane(e);
      if (v === null) { this.hover.setAttribute("visibility", "hidden"); return; }
      const E = options.energy(v[0], v[1]);
      this.hoverText.textContent = `vx ${v[0].toFixed(3)}  vy ${v[1].toFixed(3)}  E ${E.toFixed(3)}`;
      this.hover.setAttribute("visibility", "visible");
    });
    this.svg.addEventListener("mouseleave", () => this.hover.setAttribute("visibility", "hidden"));
    this.svg.addEventListener("click", (e) => {
      const v = toPlane(e);
      if (v !== null) this.options.onPick(v[0], v[1]);
    });

    container.appendChild(this.svg);
  }

  /** Mark the current initial condition (or hide the marker). */
  setCurrent(vx: number | null, vy?: number): void {
    if (vx === null || vy === undefined) { this.current.setAttribute("visibility", "hidden"); return; }
    this.current.setAttribute("cx", String(PAD_L + (vx / MAX) * SIZE));
    this.current.setAttribute("cy", String(PAD_T + SIZE - (vy / MAX) * SIZE));
    this.current.setAttribute("visibility", "visible");
  }

  /** Colors come from CSS (classes ic-*); kept for symmetry with OrbitView. */
  applyTheme(_theme: Theme): void {}
}
