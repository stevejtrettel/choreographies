import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// `npm run dev` serves examples/; `npm run slop` (mode "slop") serves slop/.
// Every folder <dir>/<name>/ with an index.html is a page; <dir>/index.html
// lists them. Adding a page means adding a folder.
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
    server: { open: "/" },
    build: { outDir: `../output/${dir === "slop" ? "slop-site" : "site"}`, emptyOutDir: true, rollupOptions: { input: pages } },
  };
});
