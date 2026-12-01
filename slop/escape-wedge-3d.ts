// 3D escape-time relief of the equal-mass wedge (docs/plans/escape-wedge.md): one bar per grid node,
// hue = escaping body, height = how fast it escapes (short escape time = tall bar, log scale).
// Undecided nodes are thin black tiles. The page is slop/escape-wedge-3d.html with the data inlined.
//
//   node --experimental-strip-types slop/escape-wedge-3d.ts   → output/escape-wedge/maps/relief.html
//
// Data: one byte per node of the 1024 wedge bounding box (k = 513…1023, l = 68…511, row-major by l
// descending): 255 outside the wedge, 254 undecided, else 64·body + q with q = round(63·ln t / ln 40000)
// for the escape time t (tLast: last time the escaping body was within 2 L0 of the other two).

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const root = new URL("../output/escape-wedge/", import.meta.url);
const rd = (u: URL) => existsSync(u) ? readFileSync(u, "utf8").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : [];

const s1 = new Map(rd(new URL("stage1.jsonl", root)).map((r) => [`${r.k},${r.l}`, r]));
const esc = new Map<string, [number, number]>();
const oldDir = new URL("../output/escape-maps/1-1-1/stage3/", import.meta.url);
for (const f of readdirSync(oldDir)) for (const r of rd(new URL(f, oldDir)))
  if (r.val !== 1 && r.code < 3) esc.set(`${2 * r.i + 1},${2 * r.j + 1}`, [r.code, r.tLastB]);
for (const f of ["pilot.jsonl", "run.jsonl"]) for (const r of rd(new URL(f, root)))
  if (r.kind === "main" && r.code < 3) esc.set(`${r.k},${r.l}`, [r.code, r.tLast]);
for (const [key, r] of s1) if (r.code < 3) esc.set(key, [r.code, r.tLast]);

const k0 = 513, l1 = 511, W = 1023 - k0 + 1, H = l1 - 68 + 1;
const buf = Buffer.alloc(W * H, 255);
let nEsc = 0, nUnd = 0;
for (const [key, r] of s1) {
  const e = esc.get(key), i = (l1 - r.l) * W + (r.k - k0);
  if (!e) { buf[i] = 254; nUnd++; continue; }
  const q = Math.max(0, Math.min(63, Math.round((63 * Math.log(Math.max(1, e[1]))) / Math.log(40000))));
  buf[i] = 64 * e[0] + q; nEsc++;
}
const stamp = new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "medium", timeStyle: "short" });
const html = readFileSync(new URL("escape-wedge-3d.html", import.meta.url), "utf8")
  .replace("__DATA__", buf.toString("base64"))
  .replace("__STAMP__", `${stamp} PT · ${nEsc.toLocaleString("en-US")} escapes, ${nUnd.toLocaleString("en-US")} undecided`);
mkdirSync(new URL("maps/", root), { recursive: true });
writeFileSync(new URL("maps/relief.html", root), html);
console.log(`relief.html: ${nEsc} escapes, ${nUnd} undecided, ${(html.length / 1024).toFixed(0)} KB`);
