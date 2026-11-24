// Periodic brake orbit search: the map of initial conditions is the survey's (data/section/); every torus is
// computed live in a worker when an initial condition is launched.
import { mountSectionPage } from "../../viz/section/page.ts";
import { island } from "./scene.ts";

await mountSectionPage({ scenes: [island], makeWorker: () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }) });
