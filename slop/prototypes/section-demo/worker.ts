// The slop demo's torus worker (for starts without stored tori).
import { serveScenes } from "../../../viz/section/serve.ts";
import { SCENES } from "./scenes/index.ts";

serveScenes(Object.values(SCENES));
