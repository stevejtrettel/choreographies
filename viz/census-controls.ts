// The controls row of a census map (viz/census-map.ts): the number of letters to
// color by, optionally the color mode, and the view, the whole triangle or the swirl
// window. Each view offers only as many letters as it resolves (MAX_LETTERS): past
// that the refinement hasn't drawn the boundaries, and the map turns blocky. The
// keys [ and ] step the letters.

import type { Box, CensusMap, ColorMode } from "./census-map.ts";

export type CensusView = "whole" | "swirl";
export const MAX_LETTERS: Record<CensusView, number> = { whole: 17, swirl: 20 };

export interface CensusControlsOptions {
  /** Offer word / level / source coloring. Default false (words). */
  readonly colorModes?: boolean;
  /** After the letters, the coloring or the view changes. */
  readonly onChange?: () => void;
}

export class CensusControls {
  private readonly map: CensusMap;
  private readonly options: CensusControlsOptions;
  private readonly slider: HTMLInputElement;
  private readonly readout: HTMLElement;
  private readonly root: HTMLElement;
  private currentView: CensusView = "whole";

  constructor(parent: HTMLElement, map: CensusMap, options: CensusControlsOptions = {}) {
    this.map = map;
    this.options = options;
    this.root = document.createElement("div");
    this.root.className = "census-controls";
    this.root.innerHTML = `
      <div class="census-group"><span class="census-label">Letters</span><input type="range" min="1" max="${MAX_LETTERS.whole}"><span class="census-letters"></span></div>
      ${options.colorModes ? `<div class="census-group"><span class="census-label">Color by</span><div class="census-seg" data-seg="mode">
        <button data-v="words" class="on">Word</button><button data-v="level">Level</button><button data-v="source">Source</button></div></div>` : ""}
      <div class="census-group"><span class="census-label">View</span><div class="census-seg" data-seg="view">
        <button data-v="whole" class="on">Whole</button><button data-v="swirl">Swirl</button></div></div>`;
    parent.append(this.root);
    this.slider = this.root.querySelector("input")!;
    this.readout = this.root.querySelector(".census-letters")!;
    this.slider.addEventListener("input", () => this.setLetters(Number(this.slider.value)));
    for (const b of this.root.querySelectorAll<HTMLButtonElement>("[data-seg=mode] button")) b.onclick = () => {
      this.map.setMode(b.dataset.v as ColorMode);
      this.mark("mode", b.dataset.v!);
      this.options.onChange?.();
    };
    for (const b of this.root.querySelectorAll<HTMLButtonElement>("[data-seg=view] button")) b.onclick = () => this.setView(b.dataset.v as CensusView);
    addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement && e.target.type === "text") return;
      if (e.key === "[") this.setLetters(this.map.letters - 1);
      else if (e.key === "]") this.setLetters(this.map.letters + 1);
    });
    this.setLetters(map.letters);
  }

  get view(): CensusView { return this.currentView; }

  setLetters(L: number): void {
    L = Math.max(1, Math.min(MAX_LETTERS[this.currentView], L));
    this.map.setLetters(L);
    this.slider.value = String(L);
    this.readout.textContent = String(L);
    this.options.onChange?.();
  }

  /** Show the whole triangle or the swirl window (flying there unless `animate` is false). */
  setView(v: CensusView, animate = true): void {
    this.currentView = v;
    this.mark("view", v);
    this.slider.max = String(MAX_LETTERS[v]);
    this.setLetters(this.map.letters);
    this.map.fit(this.box(v), animate);
  }

  private box(v: CensusView): Box {
    if (v === "whole") return [0, 0, 0.5, this.map.census.S];
    const swirl = this.map.census.datasets.find((d) => d.name === "swirl");
    return swirl ? swirl.window : [0, 0, 0.5, this.map.census.S];
  }

  private mark(seg: string, value: string): void {
    for (const b of this.root.querySelectorAll<HTMLButtonElement>(`[data-seg=${seg}] button`)) b.classList.toggle("on", b.dataset.v === value);
  }
}
