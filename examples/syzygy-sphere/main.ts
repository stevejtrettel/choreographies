// Syzygy words on the shape sphere (docs/plans/plane-coloring.md §6, viz/census-sphere.ts):
// every shape of three equal masses at rest, colored by its syzygy word from the census,
// with the boundary curves of the art piece (data/art/) and Li & Liao's periodic brake
// orbits (the equal-mass ones of data/ics/li-liao-2018-free-fall.json) marked in all 12
// copies, named in the census triangle's copy. Hover for a shape's word; click to keep
// it, with a link to watch its orbit (/syzygy-orbits/).
// URL: #L=…&c=true|census|blend&k=<curves to letter>&b=<hex1>,<hex2>,<hex3>&d=<decay>&o=0|1

import "../../viz/viz.css";
import "../../viz/page.css";
import { initialState, type InitialConditionSet } from "../../src/index.ts";
import { loadArt } from "../../viz/art-plane.ts";
import { css, loadCensus, type RGB } from "../../viz/census-map.ts";
import type { PlaneColoring } from "../../viz/census-coloring.ts";
import type { PlanePoint } from "../../viz/census-plane.ts";
import { CensusSphere } from "../../viz/census-sphere.ts";
import { currentTheme } from "../../viz/theme.ts";

const $ = (id: string) => document.getElementById(id)!;
const hash = new URLSearchParams(location.hash.slice(1));

// Li & Liao's free-fall orbits with equal masses: (x, y) is body 3's start.
const files = import.meta.glob<InitialConditionSet>("../../data/ics/li-liao-2018-free-fall.json", { eager: true, import: "default" });
const table = Object.values(files)[0]!;
const brake = table.orbits.filter((ic) => ic.masses?.every((m) => m === 1) ?? true).map((ic) => {
  const { y0 } = initialState(table, ic);
  return { label: ic.name.replace(/ \(.*\)$/, ""), x: y0[4]!, y: y0[5]! };
});

const [census, art] = await Promise.all([loadCensus(), loadArt().catch(() => null)]);
let kept = false;
const sphere = new CensusSphere($("stage"), census, art, {
  letters: Number(hash.get("L") ?? 13),
  coloring: (hash.get("c") as PlaneColoring | null) ?? "true",
  curves: Number(hash.get("k") ?? 8),
  onHover: (p) => { if (!kept) show(p); },
  onClick: (p) => { kept = p !== null; show(p); },
});
// For capture scripts: wait until sphere.busy is false.
Object.assign(window, { sphere });

// --- Controls.
const slider = $("L") as HTMLInputElement, curves = $("curves") as HTMLInputElement;
const setLetters = (L: number) => { L = Math.max(1, Math.min(17, L)); sphere.setLetters(L); slider.value = String(L); $("Lval").textContent = String(L); save(); };
slider.addEventListener("input", () => setLetters(Number(slider.value)));
addEventListener("keydown", (e) => { if (e.key === "[") setLetters(sphere.letters - 1); else if (e.key === "]") setLetters(sphere.letters + 1); else if (e.key === "Escape") { kept = false; show(null); } });
curves.value = String(sphere.curves); $("curvesVal").textContent = curves.value;
curves.addEventListener("change", () => { sphere.setCurves(Number(curves.value)); save(); });
curves.addEventListener("input", () => { $("curvesVal").textContent = curves.value; });
for (const b of $("coloring").querySelectorAll<HTMLButtonElement>("button")) {
  b.classList.toggle("on", b.dataset.v === sphere.coloring);
  b.onclick = () => {
    sphere.setColoring(b.dataset.v as PlaneColoring);
    for (const o of $("coloring").querySelectorAll("button")) o.classList.toggle("on", o === b);
    $("panel").classList.toggle("blending", sphere.coloring === "blend");
    save();
  };
}
$("panel").classList.toggle("blending", sphere.coloring === "blend");
const picks = [1, 2, 3].map((k) => $(`b${k}`) as HTMLInputElement), decay = $("decay") as HTMLInputElement;
const fromHash = hash.get("b")?.split(",");
picks.forEach((p, k) => { p.value = fromHash?.[k] ? `#${fromHash[k]}` : currentTheme().bodies[k]!; });
decay.value = hash.get("d") ?? "0.5";
const rgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function blend(): void {
  sphere.setBlend(picks.map((p) => rgb(p.value)) as unknown as [RGB, RGB, RGB], Number(decay.value));
  $("decayVal").textContent = Number(decay.value).toFixed(2);
  save();
}
for (const p of picks) p.addEventListener("input", blend);
decay.addEventListener("input", blend);
const brakeBox = $("brake") as HTMLInputElement, names = $("names") as HTMLInputElement;
brakeBox.checked = hash.get("o") !== "0";
const markers = () => { sphere.setMarkers(brakeBox.checked ? brake : [], "#ffffff", names.checked); save(); };
brakeBox.onchange = markers; names.onchange = markers;
$("toggle").onclick = () => { const p = $("panel"); p.classList.toggle("hidden"); $("toggle").textContent = p.classList.contains("hidden") ? "+" : "–"; };

// --- The card.
function show(p: PlanePoint | null): void {
  const box = $("hover");
  if (p === null) { box.className = "census-card empty"; box.textContent = "Hover over the sphere to read a shape's word; click to keep it."; return; }
  const { bodies } = currentTheme(), pre = Math.min(sphere.letters, p.census.trusted);
  const near = brake.find((b) => Math.hypot(b.x - p.x, b.y - p.y) < 0.01);
  box.className = "census-card";
  box.innerHTML = `<div class="census-word"><span class="census-swatch" style="background:${css(p.color)}"></span>${[...p.word].map((ch, i) => `<span class="${i < pre ? "pre" : "rest"}" style="color:${bodies[Number(ch) - 1]}">${ch}</span>`).join("")}</div>
    <div class="census-meta">start (${p.x.toFixed(5)}, ${p.y.toFixed(5)})${near ? ` · near ${near.label}` : ""} · <a href="../syzygy-orbits/?x=${p.x}&y=${p.y}" target="_blank">watch this orbit ↗</a>${kept ? " · Esc to let go" : ""}</div>`;
}

function save(): void {
  const blendPart = sphere.coloring === "blend" ? `&b=${picks.map((p) => p.value.slice(1)).join(",")}&d=${decay.value}` : "";
  history.replaceState(null, "", `#L=${sphere.letters}&c=${sphere.coloring}&k=${sphere.curves}&o=${brakeBox.checked ? 1 : 0}${blendPart}`);
}
setLetters(sphere.letters);
blend();
markers();
const loading = setInterval(() => { if (!sphere.busy) { $("loading").remove(); clearInterval(loading); } }, 500);
