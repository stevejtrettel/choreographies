import { createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

// `npm run dev` serves examples/; `npm run slop` (mode "slop") serves slop/.
// Every folder <dir>/<name>/ with an index.html is a page; <dir>/index.html
// lists them. Adding a page means adding a folder.

// Generated data the pages load, served in dev: the census map (tiles, words; written by
// slop/census-tiles.ts to data/census/, see its README) at /census/, and the art piece's
// curves (slop/art-curves.ts, data/art/) at /art/, and the decay-time maps (slop/decay-map.ts
// --data=…, data/decay/) at /decay/, and the two section pages' maps of initial conditions (copied from
// the surveys' packed starts.bin, data/section/<problem>/) at <page>/data/, the same place they sit
// in the deployable folders (scripts/build-pages.ts). Also the İ = 0 section surveys (slop/prototypes/section/survey.ts,
// output/section/survey/, not committed) at /section/, and the figure-eight survey
// (slop/prototypes/eight-section/survey.ts, output/eight-section/survey/) at /eight-section/.
const TYPES: Record<string, string> = { ".png": "image/png", ".json": "application/json", ".bin": "application/octet-stream" };
const serveData = (route: string, folder: string, base = "data"): Plugin => {
  const dir = fileURLToPath(new URL(`./${base}/${folder}/`, import.meta.url));
  return {
    name: `data-${folder.replaceAll("/", "-")}`,
    configureServer(server) {
      server.middlewares.use(route, (req, res, next) => {
        const path = join(dir, decodeURIComponent((req.url ?? "/").split("?")[0]!));
        const type = TYPES[extname(path)];
        if (!path.startsWith(dir) || type === undefined || !existsSync(path) || !statSync(path).isFile()) return next();
        res.setHeader("Content-Type", type);
        createReadStream(path).pipe(res);
      });
    },
  };
};

export default defineConfig(({ mode }) => {
  const dir = mode === "slop" ? "slop" : "examples";
  const abs = fileURLToPath(new URL(`./${dir}/`, import.meta.url));
  const pages: Record<string, string> = { index: `${abs}index.html` };
  for (const name of readdirSync(abs)) {
    const html = `${abs}${name}/index.html`;
    if (existsSync(html)) pages[name] = html;
  }
  return {
    root: dir,
    plugins: [
      serveData("/census", "census"),
      serveData("/art", "art"),
      serveData("/decay", "decay"),
      serveData("/figure-eight-section/data", "section/figure-eight"),
      serveData("/brake-search-section/data", "section/brake-search"),
      serveData("/section", "section/survey", "output"),
      serveData("/eight-section", "eight-section/survey", "output"),
      serveData("/periodic-newton", "periodic-newton", "output"),
    ],
    server: { open: "/" },
    build: { outDir: `../output/${dir === "slop" ? "slop-site" : "site"}`, emptyOutDir: true, rollupOptions: { input: pages } },
  };
});
