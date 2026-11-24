// Torus viewer prototype (NOTES.md §1): the section 𝒞 is 4D (ẋ₂, ẏ₂, ẋ₃, ẏ₃). 3D mode puts three
// coordinates on the axes and colors by the fourth; 2D mode is a flat projection to two of them.
// URL: ?ids=2,3,4 (survey ids; default Simó's data 1–5), ?mode=2d|3d.

import "../../../viz/viz.css";
import "../../../examples/page.css";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const COORDS = ["ẋ₂", "ẏ₂", "ẋ₃", "ẏ₃"];
const PAIRS: { pair: [number, number]; label: string }[] = [
  { pair: [2, 3], label: "body 3 (ẋ₃, ẏ₃)" }, { pair: [0, 1], label: "body 2 (ẋ₂, ẏ₂)" },
  { pair: [0, 2], label: "(ẋ₂, ẋ₃)" }, { pair: [1, 3], label: "(ẏ₂, ẏ₃)" }, { pair: [0, 3], label: "(ẋ₂, ẏ₃)" }, { pair: [1, 2], label: "(ẏ₂, ẋ₃)" },
];
const NAMES: Record<number, string> = { 0: "E", 1: "H3", 2: "data 1", 3: "data 2", 4: "data 3", 5: "data 4", 6: "data 5" };
const TORUS_COLORS = ["#e6550d", "#3182bd", "#31a354", "#9467bd", "#d6616b", "#e7ba52", "#17becf", "#8c6d31"];

const VIRIDIS = ["#440154", "#472d7b", "#3b528b", "#2c728e", "#21918c", "#28ae80", "#5ec962", "#addc30", "#fde725"].map((h) => new THREE.Color(h));
const ramp = (t: number, out: THREE.Color) => {
  const u = Math.min(1, Math.max(0, t)) * (VIRIDIS.length - 1), i = Math.min(VIRIDIS.length - 2, Math.floor(u));
  return out.copy(VIRIDIS[i]!).lerp(VIRIDIS[i + 1]!, u - i);
};

// --- state & data --------------------------------------------------------------------------------

const P = new URLSearchParams(location.search);
const state = {
  mode: (P.get("mode") === "2d" ? "2d" : "3d") as "2d" | "3d",
  axes: [0, 1, 2] as [number, number, number], // 3D: x, y, z coordinates; color is the remaining one
  pair: 0, // index into PAIRS for 2D
  ids: (P.get("ids") ?? "2,3,4,5,6").split(",").map(Number).filter((n) => Number.isInteger(n)),
};
let tori: { id: number; pts: Float32Array }[] = [];

async function load(): Promise<void> {
  const got = await Promise.all(state.ids.map(async (id) => {
    const r = await fetch(`/eight-section/eight/orbits/${id}.bin`);
    return r.ok ? { id, pts: new Float32Array(await r.arrayBuffer()) } : null;
  }));
  tori = got.filter((t): t is { id: number; pts: Float32Array } => t !== null && t.pts.length > 0);
}

// --- three.js ------------------------------------------------------------------------------------

const canvas = $<HTMLCanvasElement>("c"), wrap = $("wrap");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(devicePixelRatio);
const scene = new THREE.Scene();
const persp = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
persp.position.set(3.2, 2.4, 4.2);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
const controls3 = new OrbitControls(persp, canvas);
controls3.enableDamping = true;
const controls2 = new OrbitControls(ortho, canvas);
controls2.enableRotate = false;
controls2.screenSpacePanning = true;
const group = new THREE.Group();
scene.add(group);

const cssVar = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function themeColors(): void {
  scene.background = new THREE.Color(cssVar("--bg") || cssVar("--surface") || "#111");
}

/** The selection's range in each coordinate, padded a little. */
function ranges(): [number, number][] {
  const r: [number, number][] = COORDS.map(() => [Infinity, -Infinity]);
  for (const t of tori) for (let k = 0; k < t.pts.length; k += 4) for (let i = 0; i < 4; i++) { const v = t.pts[k + i]!; r[i]![0] = Math.min(r[i]![0], v); r[i]![1] = Math.max(r[i]![1], v); }
  return r.map(([lo, hi]) => { const p = 0.04 * (hi - lo || 1); return [lo - p, hi + p]; });
}

function rebuild(): void {
  for (const c of [...group.children]) { group.remove(c); (c as THREE.Points).geometry?.dispose(); }
  const R = ranges();
  const unit = (i: number, v: number) => (2 * (v - R[i]![0])) / (R[i]![1] - R[i]![0]) - 1;
  const is3 = state.mode === "3d";
  const [ax, ay, az] = is3 ? state.axes : [...PAIRS[state.pair]!.pair, -1];
  const ac = [0, 1, 2, 3].find((i) => !state.axes.includes(i))!;
  const col = new THREE.Color();
  tori.forEach((t, ti) => {
    const n = t.pts.length / 4, pos = new Float32Array(3 * n), rgb = new Float32Array(3 * n);
    const base = new THREE.Color(TORUS_COLORS[ti % TORUS_COLORS.length]);
    for (let k = 0; k < n; k++) {
      const p = t.pts.subarray(4 * k, 4 * k + 4);
      pos[3 * k] = unit(ax, p[ax]!); pos[3 * k + 1] = unit(ay, p[ay]!); pos[3 * k + 2] = az >= 0 ? unit(az, p[az]!) : 0;
      const c = is3 ? ramp((unit(ac, p[ac]!) + 1) / 2, col) : base;
      rgb[3 * k] = c.r; rgb[3 * k + 1] = c.g; rgb[3 * k + 2] = c.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    group.add(new THREE.Points(g, new THREE.PointsMaterial({ size: is3 ? 2.2 : 2, sizeAttenuation: false, vertexColors: true })));
  });
  // The frame: a cube in 3D, a square in 2D.
  const edges = is3 ? new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 2, 2)) : new THREE.EdgesGeometry(new THREE.PlaneGeometry(2, 2));
  group.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: cssVar("--border") || "#555" })));

  // Legend and keys.
  $("legend").hidden = !is3;
  $("legendName").textContent = `color: ${COORDS[ac]}`;
  $("bar").style.background = `linear-gradient(to right, ${VIRIDIS.map((c) => "#" + c.getHexString()).join(",")})`;
  $("lo").textContent = R[ac]![0].toFixed(3); $("hi").textContent = R[ac]![1].toFixed(3);
  $("ac").textContent = COORDS[ac]!;
  $("keys").hidden = is3;
  $("keys").innerHTML = tori.map((t, i) => `<div class="k"><span class="sw" style="background:${TORUS_COLORS[i % TORUS_COLORS.length]}"></span>${NAMES[t.id] ?? "#" + t.id}</div>`).join("");
  axisLabels = is3
    ? [{ el: $("lx"), at: new THREE.Vector3(0, -1.15, 1.15), text: COORDS[ax]! }, { el: $("ly"), at: new THREE.Vector3(-1.15, 0, 1.15), text: COORDS[ay]! }, { el: $("lz"), at: new THREE.Vector3(1.15, -1.15, 0), text: COORDS[az]! }]
    : [{ el: $("lx"), at: new THREE.Vector3(0, -1.08, 0), text: COORDS[ax]! }, { el: $("ly"), at: new THREE.Vector3(-1.1, 0, 0), text: COORDS[ay]! }];
  $("lz").hidden = !is3;
  for (const l of axisLabels) l.el.textContent = l.text;
}
let axisLabels: { el: HTMLElement; at: THREE.Vector3; text: string }[] = [];

function resize(): void {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h, false);
  persp.aspect = w / h; persp.updateProjectionMatrix();
  const a = w / h, s = 1.2;
  Object.assign(ortho, a > 1 ? { left: -s * a, right: s * a, top: s, bottom: -s } : { left: -s, right: s, top: s / a, bottom: -s / a });
  ortho.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(wrap);

function frame(): void {
  const is3 = state.mode === "3d", cam = is3 ? persp : ortho;
  controls3.enabled = is3; controls2.enabled = !is3;
  (is3 ? controls3 : controls2).update();
  renderer.render(scene, cam);
  const w = wrap.clientWidth, h = wrap.clientHeight, v = new THREE.Vector3();
  for (const l of axisLabels) { v.copy(l.at).project(cam); l.el.style.left = `${((v.x + 1) / 2) * w}px`; l.el.style.top = `${((1 - v.y) / 2) * h}px`; }
  requestAnimationFrame(frame);
}

// --- controls ------------------------------------------------------------------------------------

const opts = COORDS.map((c, i) => `<option value="${i}">${c}</option>`).join("");
const axSel = ["ax", "ay", "az"].map((id) => $<HTMLSelectElement>(id));
axSel.forEach((s, i) => {
  s.innerHTML = opts; s.value = String(state.axes[i]);
  s.addEventListener("change", () => {
    const v = Number(s.value), j = state.axes.indexOf(v);
    if (j >= 0 && j !== i) { state.axes[j] = state.axes[i]; axSel[j]!.value = String(state.axes[j]); } // swap, keep three distinct
    state.axes[i] = v; rebuild();
  });
});
$<HTMLSelectElement>("pair").innerHTML = PAIRS.map((p, i) => `<option value="${i}">${p.label}</option>`).join("");
$<HTMLSelectElement>("pair").addEventListener("change", (e) => { state.pair = Number((e.target as HTMLSelectElement).value); rebuild(); });
function setMode(m: "2d" | "3d"): void {
  state.mode = m;
  $("m3").classList.toggle("on", m === "3d"); $("m2").classList.toggle("on", m === "2d");
  $("axes3").hidden = m !== "3d"; $("axes2").hidden = m !== "2d";
  rebuild();
}
$("m3").addEventListener("click", () => setMode("3d"));
$("m2").addEventListener("click", () => setMode("2d"));
const idsIn = $<HTMLInputElement>("ids");
idsIn.value = state.ids.join(",");
idsIn.addEventListener("change", async () => { state.ids = idsIn.value.split(",").map((s) => Number(s.trim())).filter((n) => Number.isInteger(n)); await load(); rebuild(); });

themeColors();
resize();
await load();
setMode(state.mode);
frame();
