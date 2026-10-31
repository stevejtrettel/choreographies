import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Every folder demos/<name>/ with an index.html is a demo page; demos/index.html
// is the gallery that lists them (from each demo's meta.json). Adding a demo
// means adding a folder.
const demosDir = fileURLToPath(new URL("./demos/", import.meta.url));
const pages: Record<string, string> = { index: `${demosDir}index.html` };
for (const name of readdirSync(demosDir)) {
  const html = `${demosDir}${name}/index.html`;
  if (existsSync(html)) pages[name] = html;
}

export default defineConfig({
  root: "demos",
  server: { open: "/" },
  build: { outDir: "../dist", emptyOutDir: true, rollupOptions: { input: pages } },
});
