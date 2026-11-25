// The gallery build of the orbit browser: a portable folder (relative paths).
//   npx vite build --config gallery/orbit-browser/vite.config.ts
// writes output/gallery/orbit-browser/ (output/ is gitignored).
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  build: { outDir: fileURLToPath(new URL("../../output/gallery/orbit-browser/", import.meta.url)), emptyOutDir: true, assetsInlineLimit: 0 },
});
