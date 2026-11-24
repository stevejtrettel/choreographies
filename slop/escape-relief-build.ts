// Build the standalone escape-time relief site (slop/escape-relief/index.html + main.js) with the
// current equal-mass wedge results (docs/plans/escape-wedge.md).
//
//   node --experimental-strip-types slop/escape-relief-build.ts   → output/escape-relief-site/
//
// The folder is self-contained (three.js comes from jsDelivr via the import map): upload it as is.
// It must be served over http(s); main.js fetches data.bin and meta.json. Format: see main.js.
// Escape time t = tLast, the last time the escaping body was within 2 L0 of the other two.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const root = new URL("../output/escape-wedge/", import.meta.url);
const out = new URL("../output/escape-relief-site/", import.meta.url);
const rd = (u: URL) => existsSync(u) ? readFileSync(u, "utf8").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : [];

const s1 = new Map(rd(new URL("stage1.jsonl", root)).map((r) => [`${r.k},${r.l}`, r]));
const esc = new Map<string, [number, number]>();
const oldDir = new URL("../output/escape-maps/1-1-1/stage3/", import.meta.url);
for (const f of readdirSync(oldDir)) for (const r of rd(new URL(f, oldDir)))
  if (r.val !== 1 && r.code < 3) esc.set(`${2 * r.i + 1},${2 * r.j + 1}`, [r.code, r.tLastB]);
for (const f of ["pilot.jsonl", "run.jsonl"]) for (const r of rd(new URL(f, root)))
  if (r.kind === "main" && r.code < 3) esc.set(`${r.k},${r.l}`, [r.code, r.tLast]);
for (const [key, r] of s1) if (r.code < 3) esc.set(key, [r.code, r.tLast]);

const k0 = 513, l1 = 511, W = 1023 - k0 + 1, H = l1 - 68 + 1, n = W * H;
const buf = Buffer.alloc(3 * n);
buf.fill(255, 0, n);
let escapes = 0, undecided = 0;
for (const [key, r] of s1) {
  const i = (l1 - r.l) * W + (r.k - k0), e = esc.get(key);
  if (!e) { buf[i] = 3; undecided++; continue; }
  buf[i] = e[0];
  buf.writeUInt16LE(Math.max(0, Math.min(65535, Math.round((Math.log(Math.max(1, e[1])) / Math.log(1e5)) * 65535))), n + 2 * i);
  escapes++;
}
const stamp = new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "medium" });
mkdirSync(out, { recursive: true });
writeFileSync(new URL("data.bin", out), buf);
writeFileSync(new URL("meta.json", out), JSON.stringify({ W, H, k0, l1, escapes, undecided, stamp }) + "\n");
for (const f of ["index.html", "main.js"]) copyFileSync(new URL(`escape-relief/${f}`, import.meta.url), new URL(f, out));
console.log(`output/escape-relief-site: ${escapes} escapes, ${undecided} undecided; data.bin ${(buf.length / 1024).toFixed(0)} KB`);
