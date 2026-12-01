// Replay the syzygy census's refinement rule (slop/refine-census.ts) on the escape
// stage-1 data: level 0 = the N64 grid (cell side 8 finest nodes), refined down to side 1.
// A cell is refined when its corners differ:
//   strict: two corners are different TRUSTED colours (a "real difference");
//   full:   also when a corner is gray and another is coloured ("differ only in trust",
//           which the syzygy census also refines, at low priority).
// Then: which gray pixels does refinement compute, and which does it skip (inferring
// them from the cell's corners), and how often would that inference be wrong?
const fs = require("fs");
const root = require("path").join(__dirname, "..", "output", "escape-maps") + "/";  // run: node slop/escape-replay-refine.cjs
for (const k of ["1-1-1", "1-1.1-1.21", "1-1.5-2.25", "1-2-4"]) {
  const code = new Int8Array(512 * 512).fill(-1);
  for (const f of fs.readdirSync(root + k + "/stage1"))
    for (const l of fs.readFileSync(root + k + "/stage1/" + f, "utf8").split("\n")) if (l) { const r = JSON.parse(l); code[r.j * 512 + r.i] = r.code; }
  const at = (i, j) => (i < 0 || j < 0 || i > 511 || j > 511 ? -1 : code[j * 512 + i]);
  const totalGray = code.reduce((a, c) => a + (c >= 3 ? 1 : 0), 0), totalNodes = code.reduce((a, c) => a + (c >= 0 ? 1 : 0), 0);
  for (const mode of ["strict", "full"]) {
    const computed = new Uint8Array(512 * 512);
    for (let j = 0; j < 512; j += 8) for (let i = 0; i < 512; i += 8) if (at(i, j) >= 0) computed[j * 512 + i] = 1;
    const inferred = new Int8Array(512 * 512).fill(-1); // colour a skipped pixel would be given
    let cells = []; for (let j = 0; j + 8 < 512; j += 8) for (let i = 0; i + 8 < 512; i += 8) cells.push([i, j, 8]);
    while (cells.length) {
      const next = [];
      for (const [i, j, s] of cells) {
        const c = [at(i, j), at(i + s, j), at(i, j + s), at(i + s, j + s)];
        if (c.some((x) => x < 0)) continue; // a corner outside the disk
        const colours = new Set(c.filter((x) => x < 3)), anyGray = c.some((x) => x >= 3);
        const marked = colours.size > 1 || (mode === "full" && anyGray && colours.size > 0) || (mode === "full" && c.every((x) => x >= 3));
        if (!marked) { // not refined: the inside is inferred from the corners
          if (s > 1 && colours.size === 1) { const col = [...colours][0]; for (let b = 0; b <= s; b++) for (let a = 0; a <= s; a++) { const p = (j + b) * 512 + i + a; if (!computed[p] && inferred[p] < 0) inferred[p] = col; } }
          continue;
        }
        if (s === 1) continue;
        const h = s / 2;
        for (const [a, b] of [[h, 0], [0, h], [h, h], [s, h], [h, s]]) if (at(i + a, j + b) >= 0) computed[(j + b) * 512 + i + a] = 1;
        next.push([i, j, h], [i + h, j, h], [i, j + h, h], [i + h, j + h, h]);
      }
      cells = next;
    }
    let comp = 0, grayComp = 0, graySkipped = 0, grayInferredColoured = 0, wrong = 0, inferredTrusted = 0;
    for (let p = 0; p < 512 * 512; p++) {
      if (code[p] < 0) continue;
      if (computed[p]) { comp++; if (code[p] >= 3) grayComp++; continue; }
      if (code[p] >= 3) { graySkipped++; if (inferred[p] >= 0) grayInferredColoured++; }
      else if (inferred[p] >= 0) { inferredTrusted++; if (inferred[p] !== code[p]) wrong++; }
    }
    console.log(`${k} ${mode.padEnd(6)}: computes ${comp}/${totalNodes} pixels (${(100 * comp / totalNodes).toFixed(0)}%); gray selected ${grayComp}/${totalGray} (${(100 * grayComp / totalGray).toFixed(0)}%), gray skipped ${graySkipped} (of which given a corner colour: ${grayInferredColoured}); skipped trusted pixels inferred wrong: ${wrong}/${inferredTrusted}`);
  }
}
