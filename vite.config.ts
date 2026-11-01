import { createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

// `npm run dev` serves examples/; `npm run slop` (mode "slop") serves slop/.
// Every folder <dir>/<name>/ with an index.html is a page; <dir>/index.html
// lists them. Adding a page means adding a folder.

// The census map's tiles (written by slop/census-tiles.ts to output/viewer/) are
// generated and large, so they stay in output/ and are served at /census/ in dev.
const censusDir = fileURLToPath(new URL("./output/viewer/", import.meta.url));
const TYPES: Record<string, string> = { ".png": "image/png", ".json": "application/json" };
const censusTiles: Plugin = {
  name: "census-tiles",
  configureServer(server) {
    server.middlewares.use("/census", (req, res, next) => {
      const path = join(censusDir, decodeURIComponent((req.url ?? "/").split("?")[0]!));
      const type = TYPES[extname(path)];
      if (!path.startsWith(censusDir) || type === undefined || !existsSync(path) || !statSync(path).isFile()) return next();
      res.setHeader("Content-Type", type);
      createReadStream(path).pipe(res);
    });
  },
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
    plugins: [censusTiles],
    server: { open: "/" },
    build: { outDir: `../output/${dir === "slop" ? "slop-site" : "site"}`, emptyOutDir: true, rollupOptions: { input: pages } },
  };
});
