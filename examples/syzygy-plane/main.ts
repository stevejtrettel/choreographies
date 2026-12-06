// The syzygy coloring of the whole plane (docs/plans/plane-coloring.md,
// viz/census-plane.ts): each start (x, y), anywhere, colored by the beginning of its
// syzygy word, read from the census in its copy of the triangle and relabeled. Hover
// for a point's word, the census start it comes from and the relabeling; click to keep
// the card (and its link to watch the orbit in /syzygy-orbits/).
// Loads the census data in data/census/ (served at /census/ by vite.config.ts).
// URL: #x=…&y=…&s=…&L=…&c=true|census&o=1

import "../../viz/viz.css";
import "../../viz/page.css";
import { css, loadCensus } from "../../viz/census-map.ts";
import { CensusPlane, type PlaneColoring, type PlanePoint } from "../../viz/census-plane.ts";
import { currentTheme, onThemeChange } from "../../viz/theme.ts";

const HOME = [-1.8, -1.25, 1.8, 1.25] as const;
const $ = (id: string) => document.getElementById(id)!;
let bodyColors = currentTheme().bodies;
const census = await loadCensus();
const hash = new URLSearchParams(location.hash.slice(1));
let kept: PlanePoint | null = null;
const plane = new CensusPlane($("stage"), census, {
  letters: Number(hash.get("L") ?? 13),
  coloring: (hash.get("c") as PlaneColoring | null) ?? "true",
  outlines: hash.get("o") === "1",
  onHover: (p, x, y) => { if (kept === null) show(p, x, y); },
  onClick: (p, x, y) => { kept = p; show(p, x, y); },
  onChange: () => { scaleBar(); saveHash(); },
});
onThemeChange((t) => { bodyColors = t.bodies; });

// --- Controls.
const slider = $("L") as HTMLInputElement;
function setLetters(L: number): void {
  L = Math.max(1, Math.min(Number(slider.max), L));
  plane.setLetters(L);
  slider.value = String(L); $("Lval").textContent = String(L);
  saveHash();
}
slider.addEventListener("input", () => setLetters(Number(slider.value)));
addEventListener("keydown", (e) => {
  if (e.key === "[") setLetters(plane.letters - 1);
  else if (e.key === "]") setLetters(plane.letters + 1);
  else if (e.key === "Escape") { kept = null; show(null, NaN, NaN); }
});
for (const b of $("coloring").querySelectorAll<HTMLButtonElement>("button")) b.onclick = () => {
  plane.setColoring(b.dataset.v as PlaneColoring);
  for (const o of $("coloring").querySelectorAll("button")) o.classList.toggle("on", o === b);
};
for (const b of $("coloring").querySelectorAll<HTMLButtonElement>("button")) b.classList.toggle("on", b.dataset.v === plane.coloring);
const outlines = $("outlines") as HTMLInputElement;
outlines.checked = plane.outlines;
outlines.onchange = () => { plane.setOutlines(outlines.checked); saveHash(); };
$("reset").onclick = () => plane.fit(HOME);

// --- The card: a point's word, letters in body colors, the first n bold.
const BODY = ["1", "2", "3"];
function show(p: PlanePoint | null, x: number, y: number): void {
  const box = $("hover");
  if (p === null) {
    box.className = "census-card empty";
    box.textContent = Number.isFinite(x) ? `(${x.toFixed(5)}, ${y.toFixed(5)}): no census start here (next to a collision)` : "Hover to read a point's word; click to keep it.";
    return;
  }
  const L = plane.letters, c = p.census, pre = Math.min(L, c.trusted);
  const letters = [...p.word].map((ch, i) => `<span class="${i < pre ? "pre" : "rest"}" style="color:${bodyColors[Number(ch) - 1] ?? "inherit"}">${ch}</span>`).join("");
  const lost = c.reason === "complete" ? "" : `<span class="lost">${"·".repeat(Math.max(0, census.letters - p.word.length))}</span>`;
  const f = p.fold, moved = f.perm.some((b, k) => b !== k);
  const relabel = moved ? `bodies ${f.perm.map((b, k) => `${BODY[k]}→${BODY[b]}`).join(", ")}` : "no relabeling";
  box.className = "census-card";
  box.innerHTML = `<div class="census-word"><span class="census-swatch" style="background:${css(p.color)}"></span>${letters}${lost}</div>
    <div class="census-meta">(${p.x.toFixed(6)}, ${p.y.toFixed(6)}) · ${c.reason === "complete" ? `trusted to all ${census.letters} letters` : `trusted to ${c.trusted} letters (${c.reason})`}</div>
    <div class="census-meta">folded to (${f.x.toFixed(6)}, ${f.y.toFixed(6)}): ${relabel}${f.mirrored ? ", mirrored" : ""} · census start (${c.start.x.toFixed(6)}, ${c.start.y.toFixed(6)})</div>
    <div class="census-meta"><a href="../syzygy-orbits/?x=${p.x}&y=${p.y}" target="_blank">watch this orbit ↗</a>${kept ? " · Esc to let go" : ""}</div>`;
}

// --- Scale bar, and the view in the address.
function scaleBar(): void {
  const target = 110 / plane.scale, e = 10 ** Math.floor(Math.log10(target));
  const len = [5, 2, 1].map((m) => m * e).find((v) => v <= target) ?? e;
  $("bar").style.width = `${len * plane.scale}px`;
  $("barText").textContent = len.toPrecision(1);
}
function saveHash(): void {
  const v = plane.getView();
  history.replaceState(null, "", `#x=${v.cx.toPrecision(9)}&y=${v.cy.toPrecision(9)}&s=${v.s.toPrecision(5)}&L=${plane.letters}&c=${plane.coloring}${plane.outlines ? "&o=1" : ""}`);
}
setLetters(plane.letters);
if (hash.has("x")) plane.setView({ cx: Number(hash.get("x")), cy: Number(hash.get("y")), s: Number(hash.get("s")) });
else plane.fit(HOME);
