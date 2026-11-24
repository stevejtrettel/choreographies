// Pointer handling for a pannable, zoomable canvas (the census maps): drag to pan,
// scroll or pinch to zoom, double-click to zoom in, and hover and click (a click is a
// press and release that moved less than 4 pixels). Positions are CSS pixels in the
// element.

export interface PanZoomHandlers {
  pan(dx: number, dy: number): void;
  zoomAt(px: number, py: number, factor: number): void;
  hover?(px: number, py: number): void;
  click?(px: number, py: number): void;
  /** A drag or pinch starts (true) or ends (false). */
  moving?(on: boolean): void;
}

export function attachPanZoom(el: HTMLElement, h: PanZoomHandlers): void {
  const pointers = new Map<number, [number, number]>();
  let moved = 0, pinch = 0;
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    h.zoomAt(e.offsetX, e.offsetY, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018)));
  }, { passive: false });
  el.addEventListener("pointerdown", (e) => {
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()] as [[number, number], [number, number]]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
    el.style.cursor = "grabbing";
  });
  el.addEventListener("pointermove", (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) { h.hover?.(e.offsetX, e.offsetY); return; }
    const cur: [number, number] = [e.offsetX, e.offsetY];
    pointers.set(e.pointerId, cur);
    if (moved < 4 && moved + Math.abs(cur[0] - prev[0]) + Math.abs(cur[1] - prev[1]) >= 4) h.moving?.(true);
    if (pointers.size === 1) {
      const dx = cur[0] - prev[0], dy = cur[1] - prev[1];
      moved += Math.abs(dx) + Math.abs(dy);
      h.pan(dx, dy);
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()] as [[number, number], [number, number]], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      moved += 10;
      if (pinch > 0) h.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch);
      pinch = d;
    }
  });
  const release = (e: PointerEvent): void => {
    if (pointers.size === 1 && moved < 4 && e.type === "pointerup") h.click?.(e.offsetX, e.offsetY);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (pointers.size === 0) { el.style.cursor = "grab"; if (moved >= 4) h.moving?.(false); }
  };
  el.addEventListener("pointerup", release);
  el.addEventListener("pointercancel", release);
  el.addEventListener("dblclick", (e) => h.zoomAt(e.offsetX, e.offsetY, 2));
}
