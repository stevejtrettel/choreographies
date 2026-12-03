// The talk: a deck of full-window slides, numbered from 0 (slide 0 is the planetary system).
// Left/right arrows (or PageUp/PageDown, or the buttons) move between them; the slide
// number is in the address (#2), so a reload stays put.
// A live slide (`data-src`) shows an example page in an iframe, loaded only while the slide
// is showing, so the others don't keep computing in the background.

import "../../viz/viz.css";
import "../../viz/page.css";
import "./talk.css";

const slides = [...document.querySelectorAll<HTMLElement>(".slide")];
const count = document.getElementById("count")!;
let index = -1;

const fromHash = () => Math.min(Math.max(Math.trunc(Number(location.hash.slice(1))) || 0, 0), slides.length - 1);

function go(i: number): void {
  i = Math.min(Math.max(i, 0), slides.length - 1);
  if (i === index) return;
  if (index >= 0) leave(slides[index]!);
  index = i;
  enter(slides[i]!);
  count.textContent = `${i} / ${slides.length - 1}`;
  history.replaceState(null, "", `#${i}`);
}

function enter(slide: HTMLElement): void {
  slide.classList.add("current");
  const src = slide.dataset.src;
  if (src === undefined) return;
  const frame = document.createElement("iframe");
  frame.src = src;
  // The page is on our origin, so keys pressed inside it can move the deck too
  // (but not while a dropdown or field is using them).
  frame.addEventListener("load", () => {
    frame.contentWindow?.addEventListener("keydown", (e) => {
      const tag = (e.target as Element | null)?.tagName;
      if (tag !== "SELECT" && tag !== "INPUT") onKey(e);
    });
  });
  slide.replaceChildren(frame);
}

function leave(slide: HTMLElement): void {
  slide.classList.remove("current");
  if (slide.dataset.src !== undefined) slide.replaceChildren();
}

function onKey(e: KeyboardEvent): void {
  if (e.key === "ArrowRight" || e.key === "PageDown") go(index + 1);
  else if (e.key === "ArrowLeft" || e.key === "PageUp") go(index - 1);
  else return;
  e.preventDefault();
}

addEventListener("keydown", onKey);
addEventListener("hashchange", () => go(fromHash()));
document.getElementById("prev")!.addEventListener("click", () => go(index - 1));
document.getElementById("next")!.addEventListener("click", () => go(index + 1));
go(fromHash());
