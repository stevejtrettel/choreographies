// The slop demo's scenes: the example pages' scenes (examples/*-section/scene.ts), plus the local
// survey data in output/ — the stored tori and the precomputed P, H1, H2 (pack-presets.ts) — so this
// version loads tori instead of computing them. The first is the default.

import type { Scene } from "../../../../viz/section/scene.ts";
import { island as islandPage } from "../../../../examples/brake-search-section/scene.ts";
import { eight as eightPage } from "../../../../examples/figure-eight-section/scene.ts";

const eight: Scene = { ...eightPage, data: { starts: "/eight-section/demo/starts.bin", torus: (id) => `/eight-section/eight/orbits/${id}.bin` } };
const island: Scene = {
  ...islandPage,
  presets: islandPage.presets.map((p) => ({ ...p, stored: { url: `/section/demo/preset-${p.name}.bin`, returns: 10000 } })),
  data: { starts: "/section/demo/starts.bin", torus: (id) => `/section/island/orbits/${id}.bin` },
};

export const SCENES: Record<string, Scene> = { eight, island };
export const DEFAULT_SCENE = "eight";
