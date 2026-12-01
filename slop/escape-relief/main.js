// Escape-time relief: equal-mass three-body free fall on the shape-sphere disk.
//
// data.bin (written by slop/escape-relief-build.ts): the 60° wedge λ ∈ [-60°, 0°] of the Lambert
// equal-area disk at 1024, over the bounding box k = k0 … k0+W-1, l = l1 … l1-H+1 (row r ↔ l = l1 - r):
//   W·H bytes   code: 0, 1, 2 = escaping body; 3 = undecided; 255 = outside the wedge
//   W·H uint16  q: escape time t = exp(q / 65535 · ln 1e5) (little-endian; 0 where no escape)
// Grid node (k, l) sits at u = √2 (k/512 - 1), v = √2 (l/512 - 1); the disk has radius √2.
//
// Full disk by symmetry (equal masses): the mirror v → -v swaps bodies 1 and 2 and fixes body 3; a
// rotation by +120° relabels body b → b+1 (mod 3). Both were checked by rerunning starts at the
// image points.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const BODY = ["#2a78d6", "#eb6834", "#1baf7a"].map((h) => new THREE.Color(h));
const UNDEC = new THREE.Color("#141414");
const T_LO = 10, LN_QMAX = Math.log(1e5);
const state = { view: "wedge", step: 2, tHi: 1000, hs: 0.3, fade: false };

const statusEl = document.getElementById("status");
let meta, code, tq;
try {
  [meta, code, tq] = await load();
} catch (err) {
  statusEl.textContent = `Could not load the map data (${err.message}).`;
  throw err;
}
statusEl.remove();
// ln t of every escape in the wedge (all 1024 nodes), for the key's histogram.
const escapeLnT = [];
for (let i = 0; i < code.length; i++) if (code[i] < 3) escapeLnT.push((tq[i] / 65535) * LN_QMAX);
document.getElementById("stamp").textContent =
  `${meta.stamp} · ${meta.escapes.toLocaleString("en-US")} escapes, ${meta.undecided.toLocaleString("en-US")} undecided in the wedge`;

async function load() {
  const [m, buf] = await Promise.all([
    fetch("./meta.json").then((r) => { if (!r.ok) throw new Error(`meta.json ${r.status}`); return r.json(); }),
    fetch("./data.bin").then((r) => { if (!r.ok) throw new Error(`data.bin ${r.status}`); return r.arrayBuffer(); }),
  ]);
  const n = m.W * m.H;
  return [m, new Uint8Array(buf, 0, n), new Uint16Array(buf, n, n)];
}

// --- scene: x = u, z = -v, y up --------------------------------------------------------------------
const host = document.getElementById("view");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setClearColor(0x101214);
host.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 50);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
scene.add(new THREE.HemisphereLight(0xffffff, 0x30343a, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-1.2, 2.5, 1.6);
scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(Math.SQRT2 * 1.04, 128), new THREE.MeshBasicMaterial({ color: 0x16191c }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.0005;
scene.add(floor);

const box = new THREE.BoxGeometry(1, 1, 1);
box.translate(0, 0.5, 0);
const mat = new THREE.MeshLambertMaterial();
let mesh = null, inst = [];   // inst[n] = [data index, body after symmetry, u, v]

function frame(view) {
  if (view === "wedge") { controls.target.set(0.62, 0.05, 0.5); camera.position.set(-0.3, 1.25, 2.05); }
  else { controls.target.set(0, 0.05, 0); camera.position.set(0, 2.6, 2.6); }
  controls.update();
}

function build() {
  const { W, H, k0, l1 } = meta, s = state.step, off = s === 1 ? 0 : 1;   // 256: k, l ≡ 1 mod 4; 512: odd
  const nodes = [];
  for (let r = 0; r < H; r++) {
    const l = l1 - r;
    if (s > 1 && (l - off) % s !== 0) continue;
    for (let c = 0; c < W; c++) {
      const k = k0 + c;
      if (s > 1 && (k - off) % s !== 0) continue;
      if (code[r * W + c] !== 255) nodes.push([r * W + c, Math.SQRT2 * (k / 512 - 1), Math.SQRT2 * (l / 512 - 1)]);
    }
  }
  // Symmetry copies: (mirror m, rotation j): (u, v) → R(j·120°)(u, ±v); body → σ^j(τ^m(b)).
  const copies = state.view === "wedge" ? [[0, 0]] : [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]];
  const count = nodes.length * copies.length;
  if (mesh) { scene.remove(mesh); mesh.dispose(); }
  mesh = new THREE.InstancedMesh(box, mat, count);
  inst = new Array(count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color(), grey = new THREE.Color();
  const lnLo = Math.log(T_LO), lnHi = Math.log(state.tHi), w = (Math.SQRT2 / 512) * s * 0.92;
  let n = 0;
  for (const [mir, j] of copies) {
    const a = (j * 2 * Math.PI) / 3, ca = Math.cos(a), sa = Math.sin(a);
    q.setFromAxisAngle(up, a);
    for (const [i, u0, v0] of nodes) {
      const v1 = mir ? -v0 : v0, u = ca * u0 - sa * v1, v = sa * u0 + ca * v1, c = code[i];
      let h, b = -1;
      if (c === 3) { h = 0.004; col.copy(UNDEC); }
      else {
        b = mir ? [1, 0, 2][c] : c;
        b = (b + j) % 3;
        const f = Math.min(1, Math.max(0, ((tq[i] / 65535) * LN_QMAX - lnLo) / (lnHi - lnLo)));
        h = state.hs * (0.03 + 0.97 * (1 - f));
        col.copy(BODY[b]);
        if (state.fade) { const g = col.r * 0.2126 + col.g * 0.7152 + col.b * 0.0722; col.lerp(grey.setRGB(g, g, g), 0.85 * f); }
      }
      m4.compose(pos.set(u, 0, -v), q, scl.set(w, h, w));
      mesh.setMatrixAt(n, m4);
      mesh.setColorAt(n, col);
      inst[n++] = [i, b, u, v];
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  drawKey();
}

// Key: the height ramp actually used (full at t = 10, 3% at t ≥ tHi, log in between) with ticks at real times.
function drawKey() {
  const svg = document.getElementById("ramp"), W = Math.max(160, svg.clientWidth || 260), H = 34, pad = 4;
  const fmt = (t) => (t >= 1000 ? `${t / 1000}k` : String(t));
  const x = (t) => pad + ((W - 2 * pad) * Math.log(t / T_LO)) / Math.log(state.tHi / T_LO);
  const ticks = [10, 30, 100, 300, 1000, 3000, 10000].filter((t) => t <= state.tHi);
  const parts = [`<polygon class="fill" points="${pad},${H} ${pad},0 ${W - pad},${H * 0.97} ${W - pad},${H}"/>`];
  for (const t of ticks) {
    const end = t === T_LO || t === state.tHi;
    parts.push(`<line class="tick" x1="${x(t)}" y1="${H + 1}" x2="${x(t)}" y2="${H + 5}"/>`,
      `<text class="${end ? "end" : ""}" x="${x(t)}" y="${H + 17}" text-anchor="${t === T_LO ? "start" : t === state.tHi ? "end" : "middle"}">${fmt(t)}${t === state.tHi ? "+" : ""}</text>`);
  }
  svg.setAttribute("viewBox", `0 0 ${W} ${H + 22}`);
  svg.innerHTML = parts.join("");

  // Histogram of escape times over every wedge node (1024 grid), on the same log axis, 24 bins.
  const hist = document.getElementById("hist"), NB = 24, lo = Math.log(T_LO), hi = Math.log(state.tHi);
  const counts = new Array(NB).fill(0);
  let below = 0, above = 0;
  for (const lt of escapeLnT) {
    if (lt < lo) below++; else if (lt >= hi) above++;
    else counts[Math.min(NB - 1, Math.floor(((lt - lo) / (hi - lo)) * NB))]++;
  }
  const cmax = Math.max(...counts), bw = (W - 2 * pad) / NB, hp = [`<line class="axis" x1="${pad}" y1="${H}" x2="${W - pad}" y2="${H}"/>`];
  counts.forEach((c, i) => {
    const h = (H * c) / cmax;
    if (h > 0) hp.push(`<rect x="${pad + i * bw + 0.5}" y="${H - h}" width="${Math.max(0.5, bw - 1)}" height="${h}"><title>${c.toLocaleString("en-US")} starts</title></rect>`);
  });
  for (const t of ticks) hp.push(`<text x="${x(t)}" y="${H + 17}" text-anchor="${t === T_LO ? "start" : t === state.tHi ? "end" : "middle"}">${fmt(t)}${t === state.tHi ? "+" : ""}</text>`);
  hist.setAttribute("viewBox", `0 0 ${W} ${H + 22}`);
  hist.innerHTML = hp.join("");
  const n = (v) => v.toLocaleString("en-US");
  document.getElementById("histnote").textContent = `tallest bin ${n(cmax)} starts · ${n(below)} escape before t = 10, ${n(above)} at t ≥ ${fmt(state.tHi)}`;
}

// --- controls ----------------------------------------------------------------------------------------
function seg(id, onPick) {
  const g = document.getElementById(id);
  g.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    onPick(b.dataset);
    build();
  });
}
const res1024 = document.querySelector('#res button[data-step="1"]');
seg("view-mode", (d) => {
  state.view = d.v;
  res1024.disabled = d.v === "disk";                         // 6 × 137k bars is too many for most GPUs
  if (res1024.disabled && state.step === 1) document.querySelector('#res button[data-step="2"]').click();
  frame(d.v);
});
seg("res", (d) => { state.step = Number(d.step); });
seg("cut", (d) => { state.tHi = Number(d.t); });
document.getElementById("hscale").addEventListener("input", (e) => { state.hs = Number(e.target.value); build(); });
document.getElementById("fade").addEventListener("change", (e) => { state.fade = e.target.checked; build(); });
// Both panels fold to their header; open on wide screens, folded on phones.
const narrow = window.matchMedia("(max-width: 560px)").matches;
for (const panel of document.querySelectorAll(".panel")) {
  const btn = panel.querySelector(".toggle");
  const set = (collapsed) => {
    panel.dataset.collapsed = String(collapsed);
    btn.textContent = collapsed ? "Show" : "Hide";
    btn.setAttribute("aria-expanded", String(!collapsed));
    if (!collapsed && panel.id === "key") drawKey();   // the key's SVGs size to the panel
  };
  set(narrow);
  btn.addEventListener("click", () => set(panel.dataset.collapsed !== "true"));
}

// --- hover readout -------------------------------------------------------------------------------------
const tip = document.getElementById("tip"), ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let pending = null;
renderer.domElement.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  pending = e;
});
renderer.domElement.addEventListener("pointerleave", () => { pending = null; tip.hidden = true; });
function hover() {
  if (!pending || !mesh) return;
  const e = pending; pending = null;
  const rect = renderer.domElement.getBoundingClientRect();
  ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObject(mesh)[0];
  if (!hit) { tip.hidden = true; return; }
  const [i, b, u, v] = inst[hit.instanceId];
  const rho = Math.hypot(u, v), phi = 2 * Math.asin(Math.min(1, rho / 2)), lam = Math.atan2(v, u);
  const deg = (x) => `${((x * 180) / Math.PI).toFixed(1)}°`;
  const t = Math.exp((tq[i] / 65535) * LN_QMAX);
  tip.innerHTML = b < 0
    ? `undecided<br>λ ${deg(lam)}  φ ${deg(phi)}`
    : `body ${b + 1} escapes<br>t ≈ ${t < 100 ? t.toFixed(1) : Math.round(t).toLocaleString("en-US")}<br>λ ${deg(lam)}  φ ${deg(phi)}`;
  tip.hidden = false;
  const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
  tip.style.left = `${x}px`;
  tip.style.top = `${e.clientY + 14}px`;
}

function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = Math.min(80, 40 * Math.max(1, 1.1 / camera.aspect));
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();
frame(state.view);
build();
renderer.setAnimationLoop(() => { controls.update(); hover(); renderer.render(scene, camera); });
