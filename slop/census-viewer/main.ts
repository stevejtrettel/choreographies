// The deep-zoom viewer of the syzygy census (docs/plans/census-viewer.md): the map
// (viz/census-map.ts) with a legend of the beginnings in view, a hover card, a
// highlight (click a patch or a legend row; Esc clears it), and the view in the
// address. Loads the census data in data/census/ (served at /census/ by vite.config.ts).
// URL: #v=whole|swirl&x=…&y=…&s=…&L=…   ?orbits=<url of examples/syzygy-orbits/>

import "../../viz/viz.css";
import "../../examples/page.css";
import { CensusMap, css, loadCensus, type CensusPoint } from "../../viz/census-map.ts";
import { CensusControls } from "../../viz/census-controls.ts";

const $ = (id: string) => document.getElementById(id)!;
const ORBITS = new URLSearchParams(location.search).get("orbits") ?? "http://localhost:5173/syzygy-orbits/";
const census = await loadCensus();
const total = census.datasets.reduce((s, d) => s + d.starts, 0);
$("sub").textContent = `${(total / 1e6).toFixed(1)} million free-fall starts (${census.datasets.map((d) => `${d.name} ${d.starts.toLocaleString()}`).join(", ")}), each colored by the beginning of its syzygy word. Grey: not trusted that far.`;

const hash = new URLSearchParams(location.hash.slice(1));
const map = new CensusMap($("stage"), census, {
  letters: Number(hash.get("L") ?? 13),
  onHover: (p, x, y) => hover(p, x, y),
  onClick: (p) => pin(p !== null && map.mode === "words" ? p.beginning : -1),
  onChange: () => { legend(); scaleBar(); saveHash(); },
});
const controls = new CensusControls($("controls"), map, { colorModes: true, onChange: () => { showPin(); legend(); } });

// --- Hover card.
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
function hover(p: CensusPoint | null, x: number, y: number): void {
  const box = $("hover");
  if (p === null) { box.className = "census-card empty"; box.textContent = `(${x.toFixed(5)}, ${y.toFixed(5)}): no start here`; return; }
  const L = map.letters, pre = Math.min(L, p.trusted), B = map.current;
  const sw = map.mode === "words" ? `<span class="census-swatch" style="background:${css(p.beginning >= 0 ? B.colors[p.beginning]! : map.untrustedColor)}"></span>` : "";
  const lost = p.reason === "complete" ? "" : `<span class="lost">${"·".repeat(Math.max(0, census.letters - p.word.length))}</span>`;
  box.className = "census-card";
  box.innerHTML = `<div class="census-word">${sw}<span class="pre">${esc(p.word.slice(0, pre))}</span><span class="rest">${esc(p.word.slice(pre))}</span>${lost}</div>
    <div class="census-meta">${p.reason === "complete" ? `trusted to all ${census.letters} letters` : `trusted to ${p.trusted} letters (${p.reason})`} · level ${p.level} · ${p.dataset.name}</div>
    <div class="census-meta">start (${p.start.x.toFixed(6)}, ${p.start.y.toFixed(6)}) · <a href="${ORBITS}?x=${p.start.x}&y=${p.start.y}" target="_blank">watch this orbit ↗</a></div>`;
}

// --- Highlight and legend.
function pin(rank: number): void { map.setPinned(rank === map.pinned ? -1 : rank); showPin(); }
function showPin(): void {
  $("pin").style.display = map.pinned >= 0 ? "block" : "none";
  if (map.pinned >= 0) $("pinName").textContent = map.current.names[map.pinned]!;
}
$("unpin").onclick = () => pin(map.pinned);
addEventListener("keydown", (e) => { if (e.key === "Escape" && map.pinned >= 0) pin(map.pinned); });
$("rows").addEventListener("click", (e) => {
  const row = (e.target as HTMLElement).closest<HTMLElement>("[data-g]");
  if (row) pin(Number(row.dataset.g));
});
const swatch = (c: readonly number[]) => `<span class="census-swatch" style="background:rgb(${c.join(",")})"></span>`;
function legend(): void {
  const rows = $("rows");
  if (map.mode === "level") {
    $("legendTitle").textContent = "Refinement level";
    rows.innerHTML = Array.from({ length: map.levels + 1 }, (_, k) => `<div class="row">${swatch(map.levelColor(k))}<span class="name">level ${k}</span></div>`).join("");
    return;
  }
  if (map.mode === "source") {
    $("legendTitle").textContent = "Source";
    rows.innerHTML = census.datasets.map((d, i) => `<div class="row">${swatch(map.sourceColor(i))}<span class="name">${d.name}</span><span class="share">spacing ${d.finest.toPrecision(2)}</span></div>`).join("");
    return;
  }
  const { counts, total } = map.countInView(), B = map.current, L = map.letters;
  $("legendTitle").textContent = `First ${L} letters, in view`;
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 14);
  rows.innerHTML = total === 0 ? `<div class="census-meta">Loading…</div>` : top.map(([g, n]) => g < 0
    ? `<div class="row">${swatch(map.untrustedColor)}<span class="name">not trusted to ${L}</span><span class="share">${((100 * n) / total).toFixed(1)}%</span></div>`
    : `<div class="row${g === map.pinned ? " pinned" : ""}" data-g="${g}">${swatch(B.colors[g]!)}<span class="name">${B.names[g]}</span><span class="share">${((100 * n) / total).toFixed(1)}%</span></div>`).join("")
    + (counts.size > 14 ? `<div class="census-meta">and ${counts.size - 14} more</div>` : "");
}

// --- Scale bar, and the view in the address.
function scaleBar(): void {
  const target = 110 / map.scale, e = 10 ** Math.floor(Math.log10(target));
  const len = [5, 2, 1].map((m) => m * e).find((v) => v <= target) ?? e;
  $("bar").style.width = `${len * map.scale}px`;
  $("barText").textContent = `${len.toPrecision(1)} · zoom ${map.zoom}`;
}
function saveHash(): void {
  const v = map.getView();
  history.replaceState(null, "", `#v=${controls.view}&x=${v.cx.toPrecision(9)}&y=${v.cy.toPrecision(9)}&s=${v.s.toPrecision(5)}&L=${map.letters}`);
}
if (hash.get("v") === "swirl") controls.setView("swirl", false);
if (hash.has("L")) controls.setLetters(Number(hash.get("L")));
if (hash.has("x")) map.setView({ cx: Number(hash.get("x")), cy: Number(hash.get("y")), s: Number(hash.get("s")) });
