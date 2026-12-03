// Syzygy curves (docs/plans/syzygy-art.md, viz/art-plane.ts): the curves that divide the
// free-fall starts by their syzygy words, on the whole plane, as vector strokes weighted
// by the letter at which they start to divide, over the plane's colors or plain paper.
// Export the view as SVG. Loads data/art/ (the curves) and data/census/ (the colors).
// "Blend" colors a start by mixing a color per body over the letters of its word, the
// first letter weighing 1, the next ×decay, and so on; the bodies' colors and the decay
// are chosen in the panel.
// URL: #x=…&y=…&s=…&L=…&c=true|census|blend&f=0|1&t=0|1&w=…&b=<hex1>,<hex2>,<hex3>&d=<decay>

import "../../viz/viz.css";
import "../../viz/page.css";
import { loadCensus } from "../../viz/census-map.ts";
import { ArtPlane, loadArt } from "../../viz/art-plane.ts";
import type { PlaneColoring } from "../../viz/census-plane.ts";
import type { RGB } from "../../viz/census-map.ts";
import { currentTheme } from "../../viz/theme.ts";

const HOME = [-1.8, -1.25, 1.8, 1.25] as const;
const $ = (id: string) => document.getElementById(id)!;
const hash = new URLSearchParams(location.hash.slice(1));
const [census, curves] = await Promise.all([loadCensus(), loadArt()]);
const art = new ArtPlane($("stage"), census, curves, {
  letters: Number(hash.get("L") ?? 10),
  coloring: (hash.get("c") as PlaneColoring | null) ?? "true",
  fills: hash.get("f") !== "0",
  trust: hash.get("t") === "1",
  weight: Number(hash.get("w") ?? 1),
  onHover: (p) => {
    const box = $("hover");
    if (p === null) { box.className = "census-card empty"; box.textContent = "Scroll to zoom, drag to pan; [ and ] change the letters."; return; }
    const { bodies } = currentTheme(), pre = Math.min(art.letters, p.census.trusted);
    box.className = "census-card";
    box.innerHTML = `<span class="census-word">${[...p.word].map((ch, i) => `<span class="${i < pre ? "pre" : "rest"}" style="color:${bodies[Number(ch) - 1]}">${ch}</span>`).join("")}</span>`;
  },
  onChange: () => save(),
});
// For capture scripts (slop/): wait until art.busy is false before reading the canvases.
Object.assign(window, { art });

const slider = $("L") as HTMLInputElement, weight = $("weight") as HTMLInputElement, fills = $("fills") as HTMLInputElement, trust = $("trust") as HTMLInputElement;
function setLetters(L: number): void {
  art.setLetters(Math.max(1, Math.min(17, L)));
  slider.value = String(art.letters); $("Lval").textContent = String(art.letters);
}
slider.addEventListener("input", () => setLetters(Number(slider.value)));
addEventListener("keydown", (e) => { if (e.key === "[") setLetters(art.letters - 1); else if (e.key === "]") setLetters(art.letters + 1); });
weight.value = String(art.weight);
weight.addEventListener("input", () => { art.setWeight(Number(weight.value)); save(); });
fills.checked = art.fills; fills.onchange = () => art.setFills(fills.checked);
trust.checked = art.trust; trust.onchange = () => { art.setTrust(trust.checked); save(); };
for (const b of $("coloring").querySelectorAll<HTMLButtonElement>("button")) {
  b.classList.toggle("on", b.dataset.v === art.coloring);
  b.onclick = () => {
    art.setColoring(b.dataset.v as PlaneColoring);
    for (const o of $("coloring").querySelectorAll("button")) o.classList.toggle("on", o === b);
    $("panel").classList.toggle("blending", art.coloring === "blend");
  };
}
$("panel").classList.toggle("blending", art.coloring === "blend");

// --- Blend: a color per body, and the weight of each next letter.
const picks = [1, 2, 3].map((k) => $(`b${k}`) as HTMLInputElement), decay = $("decay") as HTMLInputElement;
const fromHash = hash.get("b")?.split(",");
picks.forEach((p, k) => { p.value = fromHash?.[k] ? `#${fromHash[k]}` : currentTheme().bodies[k]!; });
decay.value = hash.get("d") ?? "0.5";
const rgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function blend(): void {
  art.setBlend(picks.map((p) => rgb(p.value)) as unknown as [RGB, RGB, RGB], Number(decay.value));
  $("decayVal").textContent = Number(decay.value).toFixed(2);
  save();
}
for (const p of picks) p.addEventListener("input", blend);
decay.addEventListener("input", blend);
blend();
$("reset").onclick = () => art.fit(HOME);
$("toggle").onclick = () => { const p = $("panel"); p.classList.toggle("hidden"); $("toggle").textContent = p.classList.contains("hidden") ? "+" : "–"; };
$("export").onclick = () => {
  const blob = new Blob([art.svg()], { type: "image/svg+xml" }), a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `syzygy-curves-${art.letters}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

function save(): void {
  const v = art.getView();
  const blendPart = art.coloring === "blend" ? `&b=${picks.map((p) => p.value.slice(1)).join(",")}&d=${decay.value}` : "";
  history.replaceState(null, "", `#x=${v.cx.toPrecision(9)}&y=${v.cy.toPrecision(9)}&s=${v.s.toPrecision(5)}&L=${art.letters}&c=${art.coloring}&f=${art.fills ? 1 : 0}&t=${art.trust ? 1 : 0}&w=${art.weight}${blendPart}`);
}
setLetters(art.letters);
if (hash.has("x")) art.setView({ cx: Number(hash.get("x")), cy: Number(hash.get("y")), s: Number(hash.get("s")) });
else art.fit(HOME);
