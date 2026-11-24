// The section demo, local version (NOTES.md): both problems with a selector, tori loaded from the
// surveys' stored data where it exists (?live=1: compute them all, as the example pages do).
// The page itself is viz/section/page.ts; the public pages are examples/*-section/.
import { mountSectionPage } from "../../../viz/section/page.ts";
import { SCENES } from "./scenes/index.ts";

await mountSectionPage({ scenes: Object.values(SCENES), stored: true, makeWorker: () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }) });
