// The art page "three-body braids", served on its own (like ../orbit-browser):
//   npx vite --config gallery/art-braids/vite.config.ts
// It uses the shared art kit in ~/Code/math-art/kit (cloned beside this repo) as
// 'math-art-kit', with one three.js for this repo and the kit. A build goes to
// output/gallery/art-braids/ (gitignored).
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = fileURLToPath(new URL(".", import.meta.url));
const repo = path.resolve(here, "../..");

export default defineConfig({
  root: here,
  base: "./",
  resolve: {
    alias: { "math-art-kit": path.resolve(repo, "../math-art/kit") },
    dedupe: ["three"],
  },
  server: { fs: { allow: [repo, path.resolve(repo, "../math-art")] } },
  build: { outDir: path.resolve(repo, "output/gallery/art-braids"), emptyOutDir: true, assetsInlineLimit: 0 },
});
