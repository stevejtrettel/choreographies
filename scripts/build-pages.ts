// The two section pages as deployable folders (docs/plans/deploy.md):
//   npm run build:pages   →  output/pages/<folder>/ { index.html, assets/, data/starts.bin }
// Each folder is self-contained, with relative paths only: copy it anywhere on a website.
import { copyFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));

/** page in examples/ → folder name in output/pages/, and its map of initial conditions. */
const PAGES = [
  { page: "figure-eight-section", folder: "fig8-stability", map: "data/section/figure-eight/starts.bin" },
  { page: "brake-search-section", folder: "quasiperiodic-stability", map: "data/section/brake-search/starts.bin" },
];

for (const { page, folder, map } of PAGES) {
  const out = `${root}output/pages/${folder}/`;
  await build({
    configFile: false,
    root: `${root}examples/${page}/`,
    base: "./",
    logLevel: "warn",
    build: { outDir: out, emptyOutDir: true },
  });
  mkdirSync(`${out}data/`, { recursive: true });
  copyFileSync(`${root}${map}`, `${out}data/starts.bin`);
  console.log(`built ${out}`);
}
