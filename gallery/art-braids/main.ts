/**
 * art-braids — three-body braids. A periodic orbit of the planar three-body
 * problem, traced over its period, is three curves in space-time (x, y, t)
 * that wind round each other and close up: a braid. Here each body's curve is
 * a tube, in its own colour, in glass, ceramic or metal, for the path tracer.
 *
 *   Ring      t is the angle around a big circle: the braid closes into a ring
 *             lying on the table, (x, y) the cross-section (x outward, y up).
 *   Straight  t points up, stretched by a control; the braid stands on the base.
 *
 * The base plate carries the planar orbit as a flat inlay: in the straight
 * layout it is exactly the braid's shadow straight down; in the ring it sits in
 * the hole, scaled to fit.
 *
 * The orbits are the orbit browser's (../orbit-browser): its index of the
 * ~1,360 published orbits (orbit-index.json, with each orbit's symmetry), the
 * papers' numbers in data/ics/, and its Orbit class, which integrates the
 * shortest piece the symmetry allows with the repo's regularized DOP853 and
 * extends it by the symmetry. Relative periodic orbits are drawn in the
 * turning frame, where they close. Integration is once per orbit choice; the
 * tubes are resampled from it (by distance in 3D) on every shape change.
 *
 * Page shell from the math-art kit. Local helpers: the space-time sampler, the
 * tapered tube (TubeGeometry with its rings moved in along the normals).
 * Live preview builds a draft (≤ 600 points per body, 8-sided tubes); Path
 * trace and Export render rebuild at the Smoothness setting with 16-sided tubes.
 *
 * URL: ?set=<catalogue id>&k=<orbit index in the catalogue>
 */
import * as THREE from 'three'

import { createArtPage } from 'math-art-kit/art3d'
import { sanitize } from 'math-art-kit/clip'
import { type LCH, colorControls, oklchHex } from 'math-art-kit/color'
import { chips, foldLast } from 'math-art-kit/render-panel'

import type { InitialCondition, InitialConditionSet } from '../../src/ics/initial-conditions.ts'
import indexData from '../orbit-browser/orbit-index.json'
import { Orbit, type Mode, type Perm } from '../orbit-browser/orbit.ts'

// ── the catalogue (the orbit browser's index) ─────────────────────────────────

interface Entry { s: number; k: number; m: string; p?: number[]; b: number[]; r: number }
const INDEX = indexData as unknown as { sets: { id: string; title: string; count: number }[]; orbits: Entry[] }
const MODES: Record<string, Mode> = { c: 'choreo', b: 'brake', r: 'relative', p: 'periodic' }
const KIND: Record<Mode, string> = {
  choreo: 'a choreography: all three on one curve, a third of a period apart',
  brake: 'free fall: from rest, and back to rest at half the period',
  relative: 'relative periodic: closes in a turning frame (drawn in it)',
  periodic: 'periodic',
}
/** The orbits of catalogue s, in the paper's order. */
const entriesOf = (s: number) => INDEX.orbits.filter((e) => e.s === s).sort((a, b) => a.k - b.k)

const loaders = import.meta.glob<InitialConditionSet>(['../../data/ics/*.json', '!../../data/ics/alexs-orbit.json'], { import: 'default' })
const loaded = new Map<string, InitialConditionSet>()
async function loadSet(id: string): Promise<InitialConditionSet> {
  const hit = loaded.get(id)
  if (hit) return hit
  const load = loaders[`../../data/ics/${id}.json`]
  if (!load) throw new Error(`no data for ${id}`)
  const set = await load()
  loaded.set(id, set)
  return set
}

// ── state ─────────────────────────────────────────────────────────────────────

type Layout = 'ring' | 'straight'
type Finish = 'glass' | 'ceramic' | 'metal'
const FINISHES: Record<Finish, { roughness: number; clearcoat: number; metal: number; glass: number }> = {
  glass: { roughness: 0.03, clearcoat: 0, metal: 0, glass: 1 },
  ceramic: { roughness: 0.35, clearcoat: 0.8, metal: 0, glass: 0 },
  metal: { roughness: 0.22, clearcoat: 0, metal: 1, glass: 0 },
}

const params = new URLSearchParams(location.search)
const state = {
  set: 0,
  /** Position in entriesOf(set). */
  pick: 0,
  layout: 'ring' as Layout,
  periods: 1,
  /** Free fall, straight layout: draw half a period, rest to rest (the second half retraces it). */
  half: true,
  /** Straight: height per unit of path a body travels, scaled so the figure-eight's period is 0.375 diameters. */
  stretch: 0.375,
  /** Ring: radius of the big circle, in radii of the orbit. */
  ring: 2.6,
  radius: 0.02,
  tapered: false,
  markers: false,
  markerSize: 2.2,
  base: true,
  /** Straight layout: a second plate with the orbit inlaid on top of the braid, like a column. */
  topPlate: false,
  inlayOne: false,
  turn: 0,
  points: 3000,
  finish: { ...FINISHES.ceramic },
  bodies: [[0.5, 0.17, 254], [0.57, 0.19, 33], [0.72, 0.155, 80]] as LCH[],
  plate: [0.93, 0.012, 85] as LCH,
  inlay: [0.3, 0.02, 260] as LCH,
}

const page = createArtPage({
  title: 'Three-body braids',
  fileName: () => {
    const e = current?.entry
    return `braid-${e ? `${INDEX.sets[e.s]!.id}-${e.k}` : 'none'}-${state.layout}${halfPeriod() ? '-half' : state.periods > 1 ? `-x${state.periods}` : ''}`
  },
})
const content = new THREE.Group()
page.stage.add(content)

// ── materials (one per body: no vertex colours) ──────────────────────────────

const bodyMats = [0, 1, 2].map(() => new THREE.MeshPhysicalMaterial())
const inlayMats = [0, 1, 2].map(() => new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.6 }))
const inlayOneMat = new THREE.MeshPhysicalMaterial({ roughness: 0.25, metalness: 0.6 })
const plateMat = new THREE.MeshPhysicalMaterial({ roughness: 0.45, clearcoat: 0.3 })

function restyle(): void {
  const f = state.finish
  bodyMats.forEach((m, i) => {
    m.color.set(oklchHex(state.bodies[i]!))
    m.roughness = f.roughness
    m.clearcoat = f.clearcoat
    m.metalness = f.metal
    m.transmission = f.glass
    m.ior = 1.5
    m.thickness = f.glass > 0 ? 2 * state.radius : 0
    m.needsUpdate = true
  })
  inlayMats.forEach((m, i) => {
    m.color.set(oklchHex(state.bodies[i]!))
    m.needsUpdate = true
  })
  inlayOneMat.color.set(oklchHex(state.inlay))
  plateMat.color.set(oklchHex(state.plate))
  page.changed()
}

// ── the orbit ─────────────────────────────────────────────────────────────────

/** `arc`: the longest distance any body travels in one period, at drawing scale. */
interface Current { entry: Entry; set: InitialConditionSet; ic: InitialCondition; orbit: Orbit; scale: number; arc: number }
let current: Current | null = null
/** The figure-eight's `arc`: heights are measured against it, so its column looks as it always did. */
const ARC_REF = 5.12
/** Is the braid half a free-fall period (rest to rest)? Only straight: a half period doesn't close into a ring. */
const halfPeriod = () => state.half && state.layout === 'straight' && current?.orbit.mode === 'brake'

/** How far the farthest-travelling body goes in one period, at drawing scale. */
function arcOf(o: Orbit, scale: number): number {
  const q = new Float64Array(6)
  const n = Math.round(Math.min(200000, Math.max(4000, (o.T / o.tau) * o.count)))
  const L = [0, 0, 0], prev = new Float64Array(6)
  o.positionsAt(0, prev)
  for (let j = 1; j <= n; j++) {
    o.positionsAt((o.T * j) / n, q)
    for (let i = 0; i < 3; i++) L[i]! += Math.hypot(q[2 * i]! - prev[2 * i]!, q[2 * i + 1]! - prev[2 * i + 1]!)
    prev.set(q)
  }
  return scale * Math.max(...L)
}
let request = 0

/** Integrate the chosen orbit (once per choice), then rebuild. */
async function choose(): Promise<void> {
  const ask = ++request
  const entry = entriesOf(state.set)[state.pick]
  if (!entry) return
  const setId = INDEX.sets[entry.s]!.id
  info.set('loading…')
  let set: InitialConditionSet
  try {
    set = await loadSet(setId)
  } catch (err) {
    info.set(`could not load ${setId}: ${String(err)}`)
    return
  }
  if (ask !== request) return
  const ic = set.orbits[entry.k]!
  const span = Math.max(entry.b[2]! - entry.b[0]!, entry.b[3]! - entry.b[1]!)
  let orbit: Orbit
  try {
    orbit = new Orbit(set, ic, { mode: MODES[entry.m]!, ...(entry.p ? { perm: entry.p as unknown as Perm } : {}) }, span)
    orbit.advance(orbit.tau)
  } catch (err) {
    info.set(`${ic.name}: ${String(err)}`)
    return
  }
  if (orbit.failure !== null) {
    info.set(`${ic.name}: the integration stopped (${orbit.failure})`)
    return
  }
  // drawn at unit size: the farthest any body gets from the centre of mass is 1
  const R0 = Math.max(entry.r, ...entry.b.map(Math.abs))
  current = { entry, set, ic, orbit, scale: 1 / R0, arc: arcOf(orbit, 1 / R0) }
  if (orbit.mode === 'brake') {
    // free fall: mark the two rest triangles (start and turnaround)
    state.markers = true
    markersToggle.set(true)
  }
  showLayout()
  describe()
  rebuild()
}

function describe(): void {
  if (!current) return
  const { ic, orbit } = current
  const n = entriesOf(state.set).length
  info.set(`${ic.name} (${state.pick + 1} of ${n}). ${KIND[orbit.mode]}. Period ${orbit.T.toPrecision(6)}.`)
}

// ── space-time curves ─────────────────────────────────────────────────────────

/** Where (x, y) at time t goes in the picture (x, y already scaled and turned). */
type Place = (x: number, y: number, t: number, out: Float64Array, o: number) => void

/**
 * The three bodies' curves t ↦ place(q_i(t), t), t ∈ [t0, t1], sampled about
 * evenly by distance in the picture (a step is halved until every body moves
 * at most h, h set so the longest curve gets about `budget` points).
 * Positions come from Orbit.positionsAt (the integrated piece and its symmetry).
 */
function sampleCurves(o: Orbit, scale: number, turn: number, t0: number, t1: number, place: Place, budget: number): THREE.Vector3[][] {
  const q = new Float64Array(6)
  const c = Math.cos(turn) * scale, s = Math.sin(turn) * scale
  const at = (t: number): Float64Array => {
    const out = new Float64Array(9)
    o.positionsAt(t, q)
    for (let i = 0; i < 3; i++) {
      const x = q[2 * i]!, y = q[2 * i + 1]!
      place(c * x - s * y, s * x + c * y, t, out, 3 * i)
    }
    return out
  }
  const step = (a: Float64Array, b: Float64Array): number => {
    let d = 0
    for (let i = 0; i < 3; i++) d = Math.max(d, Math.hypot(b[3 * i]! - a[3 * i]!, b[3 * i + 1]! - a[3 * i + 1]!, b[3 * i + 2]! - a[3 * i + 2]!))
    return d
  }
  // length estimate on a grid about as fine as the integrator's own samples
  const nEst = Math.round(Math.min(300000, Math.max(2000, ((t1 - t0) / o.tau) * o.count)))
  const L = [0, 0, 0]
  let prev = at(t0)
  for (let j = 1; j <= nEst; j++) {
    const p = at(t0 + ((t1 - t0) * j) / nEst)
    for (let i = 0; i < 3; i++) L[i]! += Math.hypot(p[3 * i]! - prev[3 * i]!, p[3 * i + 1]! - prev[3 * i + 1]!, p[3 * i + 2]! - prev[3 * i + 2]!)
    prev = p
  }
  const h = (1.5 * Math.max(...L)) / budget // halving leaves steps in (h/2, h]: about `budget` points
  if (!(h > 0)) return [[], [], []]

  const pts: Float64Array[] = []
  const refine = (a: number, pa: Float64Array, b: number, pb: Float64Array, depth: number): void => {
    if (depth < 14 && step(pa, pb) > h) {
      const m = 0.5 * (a + b), pm = at(m)
      refine(a, pa, m, pm, depth + 1)
      refine(m, pm, b, pb, depth + 1)
    } else pts.push(pb)
  }
  const n0 = Math.max(16, Math.round(budget / 4))
  let ta = t0, pa = at(t0)
  pts.push(pa)
  for (let j = 1; j <= n0; j++) {
    const tb = t0 + ((t1 - t0) * j) / n0, pb = at(tb)
    refine(ta, pa, tb, pb, 0)
    ta = tb
    pa = pb
  }
  // per body, drop points (almost) on top of the previous one: they break the tube's frames
  return [0, 1, 2].map((i) => {
    const out: THREE.Vector3[] = []
    for (const p of pts) {
      const v = new THREE.Vector3(p[3 * i]!, p[3 * i + 1]!, p[3 * i + 2]!)
      if (out.length === 0 || v.distanceTo(out[out.length - 1]!) > 0.02 * h) out.push(v)
    }
    return out
  })
}

/** Radius along a tapered tube, as a fraction of the full radius (u ∈ [0, 1]). */
const taperAt = (u: number): number => {
  const w = Math.min(1, Math.min(u, 1 - u) / 0.12)
  return 0.3 + 0.7 * w * w * (3 - 2 * w)
}

/** A smooth tube through the points (centripetal Catmull–Rom), optionally tapered to the ends. */
function tube(points: THREE.Vector3[], closed: boolean, radius: number, tapered: boolean, radial = 16): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal')
  curve.arcLengthDivisions = Math.max(200, 4 * points.length)
  const segs = Math.min(60000, Math.max(64, 2 * points.length))
  const g = new THREE.TubeGeometry(curve, segs, radius, radial, closed)
  if (tapered && !closed) {
    // TubeGeometry's normal is the unit radial direction: pull each ring in along it
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    const nor = g.getAttribute('normal') as THREE.BufferAttribute
    for (let i = 0; i <= segs; i++) {
      const pull = (1 - taperAt(i / segs)) * radius
      for (let j = 0; j <= radial; j++) {
        const k = i * (radial + 1) + j
        pos.setXYZ(k, pos.getX(k) - pull * nor.getX(k), pos.getY(k) - pull * nor.getY(k), pos.getZ(k) - pull * nor.getZ(k))
      }
    }
    pos.needsUpdate = true
  }
  return sanitize(g)
}

const sphereGeo = new THREE.SphereGeometry(1, 48, 32)
function ball(at: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(sphereGeo, mat)
  m.position.copy(at)
  m.scale.setScalar(r)
  m.castShadow = m.receiveShadow = true
  return m
}

function mesh(g: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(g, mat)
  m.castShadow = m.receiveShadow = true
  return m
}

// ── the piece ─────────────────────────────────────────────────────────────────

function clear(): void {
  content.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && m.geometry !== sphereGeo) m.geometry.dispose()
  })
  content.clear()
}

function rebuild(): void {
  if (!current) return
  const { orbit: o, scale } = current
  const turn = (state.turn * Math.PI) / 180
  const T = o.T, total = halfPeriod() ? T / 2 : state.periods * T
  const ring = state.layout === 'ring'
  const r = state.radius
  // draft while live (cheap to adjust), final for Path trace / Export render
  const final = page.quality() === 'final'
  const budget = final ? state.points : Math.min(600, state.points)
  const radial = final ? 16 : 8

  // the braid
  // height of one period: proportional to the path a body travels in it, so every orbit has the same pitch
  const H = (2 * state.stretch * current.arc) / ARC_REF
  const Rbig = state.ring
  const place: Place = ring
    ? (x, y, t, out, k) => {
        const th = (2 * Math.PI * t) / total
        out[k] = (Rbig + x) * Math.cos(th)
        out[k + 1] = y
        out[k + 2] = -(Rbig + x) * Math.sin(th)
      }
    : (x, y, t, out, k) => {
        out[k] = x
        out[k + 1] = (H * t) / T
        out[k + 2] = -y
      }
  const curves = sampleCurves(o, scale, turn, 0, total, place, budget)
  if (ring) for (const c of curves) c.pop() // t = total is t = 0 again: the closed curve has it already

  clear()
  const braid = new THREE.Group()
  curves.forEach((c, i) => {
    if (c.length < 4) return
    braid.add(mesh(tube(c, ring, r, state.tapered, radial), bodyMats[i]!))
    if (!ring) {
      // round off the open ends (the tube is hollow without them)
      const end = r * (state.tapered ? taperAt(0) : 1)
      braid.add(ball(c[0]!, end, bodyMats[i]!), ball(c[c.length - 1]!, end, bodyMats[i]!))
    }
    if (state.markers) {
      braid.add(ball(c[0]!, state.markerSize * r, bodyMats[i]!))
      if (!ring) braid.add(ball(c[c.length - 1]!, state.markerSize * r, bodyMats[i]!))
    }
  })
  content.add(braid)

  // the base plate, its top touching the bottom of the braid, with the planar orbit inlaid
  if (state.base) {
    const box = new THREE.Box3().setFromObject(braid)
    let reach = 0
    for (const c of curves) for (const p of c) reach = Math.max(reach, Math.hypot(p.x, p.z))
    const plateR = reach + Math.max(0.3, 4 * r)
    const thick = 0.08

    // the inlay: each body's path over the shortest stretch that, together, draws the whole orbit
    let inner = Infinity
    if (ring) for (const c of curves) for (const p of c) inner = Math.min(inner, Math.hypot(p.x, p.z))
    const fit = ring ? Math.max(0.2, Math.min(1, 0.85 * (inner - r))) : 1
    const flat: Place = (x, y, _t, out, k) => {
      out[k] = fit * x
      out[k + 1] = 0
      out[k + 2] = -fit * y
    }
    const span = o.mode === 'choreo' ? T / 3 : o.mode === 'brake' ? T / 2 : T
    const closes = o.mode === 'periodic' || o.mode === 'relative'
    const paths = sampleCurves(o, scale, turn, 0, span, flat, Math.min(4000, budget))
    const w = Math.max(0.012, 0.45 * r) * fit

    /** A plate whose upper face is at `face`, with the orbit inlaid in that face. */
    const plateAt = (face: number) => {
      const plate = mesh(new THREE.CylinderGeometry(plateR, plateR, thick, 160, 1), plateMat)
      plate.position.y = face - thick / 2
      content.add(plate)
      paths.forEach((c0, i) => {
        const c = closes ? c0.slice(0, -1) : c0 // t = T is t = 0 again
        if (c.length < 4) return
        const g = tube(c, closes, w, false, final ? 12 : 6)
        g.scale(1, 0.35, 1) // a low ridge, half sunk in the plate
        const m = mesh(g, state.inlayOne ? inlayOneMat : inlayMats[i]!)
        m.position.y = face
        content.add(m)
      })
    }
    plateAt(box.min.y) // the base: its top touches the bottom of the braid
    // the cap: its underside touches the top of the braid, the orbit inlaid on its upper face
    if (state.topPlate && !ring) plateAt(box.max.y + thick)
  }

  page.changed()
  if (finished) page.groundToFloor()
}

// ── controls ────────────────────────────────────────────────────────────────

const later = (fn: () => void, ms = 150) => {
  let timer: number | undefined
  return () => {
    if (page.busy()) return
    clearTimeout(timer)
    timer = window.setTimeout(fn, ms)
  }
}
const regeo = later(rebuild, 200)
const rechoose = later(() => void choose(), 200)
const relook = later(restyle)
const reframe = later(() => {
  rebuild()
  if (!finished) return
  page.app.frame({ azimuth: 0.5, elevation: ring() ? 0.55 : 0.3, fill: 0.85 })
  page.groundToFloor()
}, 200)
const ring = () => state.layout === 'ring'

const t = page.panel.tab('Braid')
t.section('Orbit')
const catalogue = t.dropdown(
  'Catalogue',
  { options: INDEX.sets.map((s, i) => ({ label: `${s.title} (${s.count})`, value: String(i) })), value: String(state.set) },
  (v) => {
    state.set = Number(v)
    state.pick = 0
    pickSlider.set(1)
    setPickRange()
    search.setError(null)
    rechoose()
  },
)
const pickSlider = t.slider('Orbit in the catalogue', { min: 1, max: 1, step: 1, value: 1 }, (v) => {
  state.pick = v - 1
  rechoose()
})
const setPickRange = () => {
  const input = pickSlider.row.querySelector('input')
  if (input) input.max = String(entriesOf(state.set).length)
}
const search = t.textField('Find by name', { value: '', placeholder: 'part of a name, then Enter' }, (v) => {
  const want = v.toLowerCase().replace(/\s+/g, '')
  if (want === '') return null
  const set = loaded.get(INDEX.sets[state.set]!.id)
  if (!set) return 'the catalogue is still loading'
  const list = entriesOf(state.set)
  const at = list.findIndex((e) => set.orbits[e.k]!.name.toLowerCase().replace(/\s+/g, '').includes(want))
  if (at < 0) return 'no orbit in this catalogue has that in its name'
  state.pick = at
  pickSlider.set(at + 1)
  void choose()
  return null
})
const info = t.label('', '')

t.section('Shape')
chips(t, 'Layout', [{ label: 'Ring', value: 'ring' as Layout }, { label: 'Straight', value: 'straight' as Layout }], state.layout, (v) => {
  state.layout = v
  showLayout()
  reframe()
})
t.toggle('Half a period: rest to rest (free fall)', state.half, (v) => ((state.half = v), showLayout(), regeo()))
const halfRow = (t.page.lastElementChild as HTMLElement).lastElementChild as HTMLElement
const periodsSlider = t.slider('Periods', { min: 1, max: 6, step: 1, value: state.periods }, (v) => ((state.periods = v), regeo()))
const ringSlider = t.slider('Size of the ring', { min: 1.3, max: 8, step: 0.05, value: state.ring }, (v) => ((state.ring = v), regeo()))
const stretchSlider = t.slider('Stretch in time', { min: 0.05, max: 6, step: 0.025, value: state.stretch }, (v) => ((state.stretch = v), regeo()))
t.slider('Tube thickness', { min: 0.005, max: 0.2, step: 0.001, value: state.radius }, (v) => ((state.radius = v), relook(), regeo()))
chips(t, 'Tube ends', [{ label: 'Even', value: false }, { label: 'Tapered', value: true }], state.tapered, (v) => ((state.tapered = v), regeo()))
const endsRow = (t.page.lastElementChild as HTMLElement).lastElementChild as HTMLElement
const markersToggle = t.toggle('Mark the bodies at the start (and end)', state.markers, (v) => ((state.markers = v), regeo()))
t.slider('Marker size', { min: 1, max: 5, step: 0.05, value: state.markerSize }, (v) => ((state.markerSize = v), regeo()))

t.section('Base')
t.toggle('Base plate with the planar orbit inlaid', state.base, (v) => ((state.base = v), regeo()))
t.toggle('Also a plate on top (straight layout)', state.topPlate, (v) => ((state.topPlate = v), regeo()))
chips(t, 'Inlay colours', [{ label: "The bodies'", value: false }, { label: 'One colour', value: true }], state.inlayOne, (v) => ((state.inlayOne = v), regeo()))

t.section('More')
t.slider('Turn the orbit in its plane (°)', { min: -180, max: 180, step: 1, value: state.turn }, (v) => ((state.turn = v), regeo()))
t.slider('Smoothness when path tracing (points per body)', { min: 500, max: 20000, step: 100, value: state.points }, (v) => ((state.points = v), regeo()))
foldLast(t)

function showLayout(): void {
  ringSlider.row.style.display = ring() ? '' : 'none'
  stretchSlider.row.style.display = ring() ? 'none' : ''
  endsRow.style.display = ring() ? 'none' : '' // a ring has no ends
  halfRow.style.display = !ring() && current?.orbit.mode === 'brake' ? '' : 'none'
  periodsSlider.row.style.display = halfPeriod() ? 'none' : ''
}
showLayout()

const look = page.panel.tab('Look')
look.section('Finish')
chips(look, '', (Object.keys(FINISHES) as Finish[]).map((f) => ({ label: f[0]!.toUpperCase() + f.slice(1), value: f })), 'ceramic' as Finish, (f) => {
  Object.assign(state.finish, FINISHES[f])
  roughS.set(state.finish.roughness)
  glazeS.set(state.finish.clearcoat)
  metalS.set(state.finish.metal)
  glassS.set(state.finish.glass)
  restyle()
})
const roughS = look.slider('Roughness', { min: 0, max: 1, step: 0.01, value: state.finish.roughness }, (v) => ((state.finish.roughness = v), relook()))
const glazeS = look.slider('Glaze (clearcoat)', { min: 0, max: 1, step: 0.01, value: state.finish.clearcoat }, (v) => ((state.finish.clearcoat = v), relook()))
const metalS = look.slider('Metal', { min: 0, max: 1, step: 0.01, value: state.finish.metal }, (v) => ((state.finish.metal = v), relook()))
const glassS = look.slider('Glass', { min: 0, max: 1, step: 0.01, value: state.finish.glass }, (v) => ((state.finish.glass = v), relook()))
colorControls(look, 'Body 1', state.bodies[0]!, relook)
colorControls(look, 'Body 2', state.bodies[1]!, relook)
colorControls(look, 'Body 3', state.bodies[2]!, relook)
colorControls(look, 'Base plate', state.plate, relook)
colorControls(look, 'Inlay (one colour)', state.inlay, relook)

// ── start: the figure-eight, unless the URL names another ────────────────────

{
  const want = params.get('set') ?? 'figure-eight'
  const s = Math.max(0, INDEX.sets.findIndex((x) => x.id === want))
  const k = Number(params.get('k') ?? 0)
  state.set = s
  state.pick = Math.max(0, entriesOf(s).findIndex((e) => e.k === k))
}
setPickRange()
pickSlider.set(state.pick + 1)
catalogue.set(String(state.set))

let finished = false
page.onQuality(() => rebuild()) // called directly: page.busy() is true during the switch
restyle()
void choose().then(() => {
  page.finish()
  finished = true
  page.app.frame({ azimuth: 0.5, elevation: 0.55, fill: 0.85 })
  page.groundToFloor()
})

export {}
