// Write a figure: the .svg (the source of truth), a vector .pdf for LaTeX, and a
// .png preview. The PDF is printed by Chromium through Playwright, which is not
// a dependency of this repository: without it only the .svg is written.
//
//   npm install --no-save playwright && npx playwright install chromium
//
// (Inkscape also converts: inkscape figure.svg --export-type=pdf.)

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const OUT = new URL("../out/", import.meta.url);

interface Page {
  setContent(html: string): Promise<void>;
  pdf(options: Record<string, unknown>): Promise<Buffer>;
  screenshot(options: Record<string, unknown>): Promise<Buffer>;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  evaluate<T>(fn: string): Promise<T>;
}
interface Browser { newPage(options?: Record<string, unknown>): Promise<Page>; close(): Promise<void> }

let browser: Browser | null | undefined;

async function chromium(): Promise<Browser | null> {
  if (browser !== undefined) return browser;
  try {
    // createRequire: Playwright may be installed globally (NODE_PATH), which `import` ignores.
    const playwright = createRequire(import.meta.url)("playwright") as { chromium: { launch(): Promise<Browser> } };
    browser = await playwright.chromium.launch();
  } catch {
    console.warn("Playwright not found: writing .svg only (see figures/lib/render.ts).");
    browser = null;
  }
  return browser;
}

/** Write out/<name>.svg, and out/<name>.pdf and out/<name>.png when Chromium is available. */
export async function writeFigure(name: string, svg: string): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const path = (ext: string) => fileURLToPath(new URL(`${name}.${ext}`, OUT));
  writeFileSync(path("svg"), svg);

  const size = /width="([\d.]+)pt" height="([\d.]+)pt"/.exec(svg);
  if (!size) throw new Error(`${name}: the svg has no size in points`);
  const widthPt = Number(size[1]), heightPt = Number(size[2]);

  const b = await chromium();
  if (b === null) { console.log(`${name}.svg  ${widthPt} × ${heightPt} pt`); return; }
  const page = await b.newPage();
  await page.setContent(`<!doctype html><html><head><style>
    @page { margin: 0; size: ${widthPt}pt ${heightPt}pt; }
    html, body { margin: 0; padding: 0; background: white; }
    svg { display: block; }
  </style></head><body>${svg}</body></html>`);
  await page.evaluate("document.fonts.ready.then(() => true)");
  const pdf = await page.pdf({ width: `${widthPt / 72}in`, height: `${heightPt / 72}in`, printBackground: true, pageRanges: "1" });
  writeFileSync(path("pdf"), pdf);
  // The preview is made from the PDF itself (300 dpi), so it shows what LaTeX will get.
  try {
    execFileSync("pdftocairo", ["-png", "-r", "300", "-singlefile", path("pdf"), path("png").replace(/\.png$/, "")]);
  } catch {
    console.warn(`${name}: no pdftocairo, so no .png preview`);
  }
  console.log(`${name}.{svg,pdf,png}  ${widthPt} × ${heightPt} pt  (${(pdf.length / 1024).toFixed(0)} kB pdf)`);
}

/** Close the browser: call once, after the last figure. */
export async function done(): Promise<void> {
  if (browser) await browser.close();
  browser = undefined;
}
