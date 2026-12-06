// Sun, Earth, Moon: a familiar three-body system, for the first slide of the talk. A real
// Newtonian integration (DOP853, G = 1), with proportions chosen to be seen: the Sun has
// mass 1, the Earth 1% of that (about 3000 times its real share), the Moon 1% of the Earth;
// the Earth is 1 from the Sun and the Moon 0.05 from the Earth, a third of the Earth's Hill
// radius (m/3M)^{1/3} ≈ 0.15, where a prograde orbit is stable. Everything starts on circular
// orbits, then the Sun's pull on the Moon and the Moon's on the Earth take over.
// The main picture is the Sun's neighbourhood (center-of-mass frame); the corner follows
// the Moon about the Earth, magnified, with the direction of the Sun.
// Optional URL parameter: ?speed=<multiplier> (1: a year in about ten seconds)

import "../../viz/viz.css";
import "../../viz/page.css";
import { Dop853, NBodySystem } from "../../src/index.ts";
import { currentTheme } from "../../viz/theme.ts";

const MASSES = [1, 0.01, 1e-4]; // Sun, Earth, Moon
const EARTH_ORBIT = 1, MOON_ORBIT = 0.05;
const YEAR = 2 * Math.PI * Math.sqrt(EARTH_ORBIT ** 3 / (MASSES[0]! + MASSES[1]! + MASSES[2]!));
const HALF_VIEW = 1.4;       // the main picture shows this much in each direction
const TIME_PER_SECOND = YEAR / 10;
const TRAIL_EARTH = 560, TRAIL_MOON = 450; // frames kept
const SUN = "#f2a900", EARTH = "#2a78d6", EARTH_DARK = "#3987e5", MOON = "#8d8c87", MOON_DARK = "#b7b6b0";

const speed = Number(new URLSearchParams(location.search).get("speed") ?? 1);
const canvas = document.getElementById("c") as HTMLCanvasElement, ctx = canvas.getContext("2d")!;

// --- the system: circular orbits, the Earth–Moon pair around their barycenter ----------------

const system = new NBodySystem({ masses: MASSES });
const [mS, mE, mM] = MASSES as [number, number, number];
const y0 = new Float64Array(12);
{
  const vBary = Math.sqrt((mS + mE + mM) / EARTH_ORBIT);          // the pair's barycenter about the Sun
  const vRel = Math.sqrt((mE + mM) / MOON_ORBIT);                  // the Moon about the Earth
  const f = mM / (mE + mM);
  // Positions [x, y] of the Sun, Earth, Moon, then their velocities.
  y0.set([0, 0, EARTH_ORBIT - f * MOON_ORBIT, 0, EARTH_ORBIT + (1 - f) * MOON_ORBIT, 0]);
  y0.set([0, 0, 0, vBary - f * vRel, 0, vBary + (1 - f) * vRel], 6);
  system.toCenterOfMassFrame(y0, y0);
}
const stepper = new Dop853(system, { rtol: 1e-12, atol: 1e-12 });
stepper.reset(0, y0);
const y = Float64Array.from(y0);

// --- trails: rings of recent points, drawn fading ------------------------------------------------

class Trail {
  private readonly xy: Float64Array;
  private readonly capacity: number;
  private n = 0;
  private head = 0;
  constructor(capacity: number) { this.capacity = capacity; this.xy = new Float64Array(2 * capacity); }
  push(x: number, y: number): void {
    this.xy[2 * this.head] = x; this.xy[2 * this.head + 1] = y;
    this.head = (this.head + 1) % this.capacity;
    this.n = Math.min(this.n + 1, this.capacity);
  }
  /** Draw the points oldest first, fading in, through `map` (world → screen). */
  draw(map: (x: number, y: number) => [number, number], color: string, width: number): void {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round";
    const SEGMENTS = 14; // the trail is drawn in this many pieces of increasing opacity
    const per = Math.max(1, Math.ceil(this.n / SEGMENTS));
    for (let a = 0; a < this.n - 1; a += per) {
      const b = Math.min(this.n - 1, a + per);
      ctx.globalAlpha = 0.08 + 0.92 * (a / this.n);
      ctx.beginPath();
      for (let k = a; k <= b; k++) {
        const i = (this.head - this.n + k + this.capacity) % this.capacity;
        const [px, py] = map(this.xy[2 * i]!, this.xy[2 * i + 1]!);
        if (k === a) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
const earthTrail = new Trail(TRAIL_EARTH), moonTrail = new Trail(TRAIL_MOON); // the Moon's trail is about the Earth (corner)
const moonPath = new Trail(TRAIL_EARTH);                                      // the Moon's path in the main picture

// --- drawing --------------------------------------------------------------------------------------

let W = 0, H = 0, dpr = 1;
function resize(): void {
  dpr = window.devicePixelRatio || 1;
  W = canvas.clientWidth; H = canvas.clientHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}
new ResizeObserver(resize).observe(canvas);
resize();

function disc(x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
}

function draw(): void {
  const theme = currentTheme(), earth = theme.dark ? EARTH_DARK : EARTH, moon = theme.dark ? MOON_DARK : MOON;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = theme.surface; ctx.fillRect(0, 0, W, H);
  ctx.font = "15px system-ui, sans-serif"; ctx.textBaseline = "middle";

  // Main picture: world (x, y) → screen, y up, the box [−HALF_VIEW, HALF_VIEW]² fitted into the window.
  const side = Math.min(W, H), k = side / (2 * HALF_VIEW), cx = W / 2, cy = H / 2;
  const map = (x: number, yy: number): [number, number] => [cx + k * x, cy - k * yy];
  const [sx, sy] = map(y[0]!, y[1]!), [ex, ey] = map(y[2]!, y[3]!), [mx, my] = map(y[4]!, y[5]!);

  // The Earth's orbit, faintly.
  ctx.strokeStyle = theme.grid; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(map(0, 0)[0], map(0, 0)[1], k * EARTH_ORBIT, 0, 2 * Math.PI); ctx.stroke();
  earthTrail.draw(map, earth, 2);
  moonPath.draw(map, moon, 1.5);
  // The Sun, with a soft glow.
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, k * 0.2);
  glow.addColorStop(0, "rgba(242,169,0,0.45)"); glow.addColorStop(1, "rgba(242,169,0,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, k * 0.2, 0, 2 * Math.PI); ctx.fill();
  disc(sx, sy, k * 0.06, SUN);
  disc(ex, ey, k * 0.026, earth);
  disc(mx, my, k * 0.009, moon);
  ctx.fillStyle = theme.textSecondary;
  ctx.fillText("Sun", sx + k * 0.09, sy);
  ctx.fillText("Earth", ex + k * 0.045, ey - k * 0.03);

  // The corner: the Moon about the Earth, magnified.
  const R = 0.17 * side, ox = W - R - 24, oy = H - R - 24, scale = (0.55 * R) / MOON_ORBIT;
  const emap = (dx: number, dy: number): [number, number] => [ox + scale * dx, oy - scale * dy];
  ctx.fillStyle = theme.surface; ctx.strokeStyle = theme.grid; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(ox, oy, R, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  moonTrail.draw(emap, moon, 1.5);
  disc(ox, oy, 0.1 * R, earth);
  disc(...emap(y[4]! - y[2]!, y[5]! - y[3]!), 0.055 * R, moon);
  // The direction of the Sun, on the rim.
  const toSun = Math.atan2(y[1]! - y[3]!, y[0]! - y[2]!), rx = ox + R * Math.cos(toSun), ry = oy - R * Math.sin(toSun);
  disc(rx, ry, 0.075 * R, SUN);
  ctx.fillStyle = theme.textSecondary; ctx.textAlign = "center";
  ctx.fillText("the Moon, magnified", ox, oy - R - 14);
  ctx.textAlign = "start";
}

// --- the clock -----------------------------------------------------------------------------------------

let last: number | null = null, now = 0;
function frame(t: number): void {
  const dt = last === null ? 0 : Math.min(0.1, (t - last) / 1000);
  last = t;
  now += speed * TIME_PER_SECOND * dt;
  while (stepper.t < now) if (stepper.step() !== "ok") break;
  if (now <= stepper.t) stepper.interpolate(now, y);
  earthTrail.push(y[2]!, y[3]!);
  moonTrail.push(y[4]! - y[2]!, y[5]! - y[3]!);
  moonPath.push(y[4]!, y[5]!);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
