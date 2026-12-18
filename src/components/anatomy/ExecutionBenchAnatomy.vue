<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import * as k from '../../lib/anatomy/iso-kit.js'
import * as G from '../../lib/anatomy/lathe.js'
import { tubePieces, tubeSvg } from '../../lib/anatomy/tube.js'
import { stepSpring, settleSpring, prefersReducedMotion } from '../../lib/anatomy/physics.js'
import { LIFECYCLE_STEPS } from '../../data/lifecycleData'

const props = defineProps({
  frame: { type: Object, required: true },
  regime: { type: Object, required: true },
  isPlaying: { type: Boolean, default: false },
})

const emit = defineEmits(['select-step', 'prev-frame', 'next-frame', 'toggle-play', 'select-regime'])

// ── World Geometry & Camera Constants ──────────────────────────────────────────
const WIDTH = 780
const HEIGHT = 416

const PLATE = { x: -186, y: -66, w: 372, d: 132, r: 8 }
const PLATE_H = 12
const FOOT_H = 5

const STATION_XS = [-156, -104, -52, 0, 52, 104, 156]
const STATION_Y = -20
const RAIL_Y_BACK = 6
const RAIL_Y_FRONT = 26
const CARRIAGE_Y = 16
const CARRIAGE_Z = 3
const RETURN_Y = 40

const DIAL_POS = [104, 8]
const DIAL_R = 18.5
const DIAL_Z = 62
const DIAL_H = 9
const DIAL_TOP = DIAL_Z + DIAL_H

const MODEL_POS = [-52, STATION_Y]
const MODEL_TOP = 38

const GATE_X = 0
const GATE_BRIDGE_Z = 44

const P = k.fitProjection(
  [
    ...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0),
    [-168, -54, 72],
    [168, 52, 76],
    [DIAL_POS[0] + DIAL_R + 6, DIAL_POS[1], DIAL_TOP + 6],
  ],
  WIDTH,
  HEIGHT,
  { pad: 24, azimuth: 52, elevation: 31 }
)

const at = (pt) => k.iso(pt, P)
const S = (paths, style) => k.solidSvg(paths, style)
const L = (d, style) => k.lineSvg(d, style)
const D = (pts, style) => k.dotsSvg(pts, style)
const byDepth = (pts) =>
  [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P))

// ── Static Precomputed Bench Art (Built Once) ──────────────────────────────────
function buildBasePlate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`]
  for (const [x, y] of byDepth(k.corners(PLATE, 22))) {
    out.push(S(k.cylinder(x, y, 7.2, -PLATE_H - FOOT_H, 1.8, P, 24), { tone: 'lo' }))
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.8, FOOT_H - 1.8, P, 24), { tone: 'mid' }))
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: 'mid' }))
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: 'faint' }))
  const screws = k.corners(PLATE, 10)
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(''), { tone: 'lo' }))
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }))

  // Engraved calibration ruler strip along front edge
  const strip = { x: -164, y: 50, w: 328, d: 8, r: 1.2 }
  out.push(S(k.slabOf(strip, 0, 0.8, P, 3), { tone: 'lo', crease: 'none' }))
  const ticks = k.topTicks(strip.x + 5, strip.x + strip.w - 5, 5.2, 5, strip.y + 0.8, 0.8, [2.1, 4.0], P)
  out.push(L(ticks.minor, { tone: 'lo' }), L(ticks.major, { tone: 'mid' }))
  out.push(
    D(
      [at([strip.x + 2.5, strip.y + 4, 0.8]), at([strip.x + strip.w - 2.5, strip.y + 4, 0.8])],
      { size: 0.45 }
    )
  )

  // Machined index pads for 01..07 along the ruler apron
  STATION_XS.forEach((sx, idx) => {
    const pad = { x: sx - 8, y: 44.5, w: 16, d: 5.2, r: 0.8 }
    out.push(S(k.slabOf(pad, 0, 0.7, P, 2), { tone: 'lo', crease: 'none' }))
    out.push(
      k.faceTextSvg(k.topMatrix([sx, 47.4], 0.7, P, 'x'), `0${idx + 1}`, {
        size: 3.0,
        tone: 'mid',
        anchor: 'middle',
      })
    )
  })

  // Corner spec nameplate (front-left)
  const platePlan = { x: -178, y: 46, w: 11, d: 13, r: 1 }
  out.push(S(k.slabOf(platePlan, 0, 0.8, P, 3), { tone: 'lo', crease: 'none' }))
  out.push(L(k.planOutline(k.insetPlan(platePlan, 1.3), 0.8, P, 2), { tone: 'faint' }))
  out.push(
    L(
      [
        k.lineOnTop([-176, 49.5], [-169.5, 49.5], 0.8, P),
        k.lineOnTop([-176, 52.5], [-171, 52.5], 0.8, P),
        k.lineOnTop([-176, 55.5], [-170, 55.5], 0.8, P),
      ].join(''),
      { tone: 'lo', free: true }
    )
  )
  return out.join('')
}

function buildBackDeckAndConduits() {
  const out = []

  // Rear Offload Storage Canister (.harness-logs/) behind Station 05
  const cx = 52
  const cy = -48
  out.push(S(k.cylinder(cx, cy, 12.5, 0, 2.5, P, 32), { tone: 'lo' }))
  out.push(S(k.cylinder(cx, cy, 10.2, 2.5, 29, P, 36, 0.5), { tone: 'mid', crease: 'lo' }))
  out.push(L([10, 20].map((z) => k.sideArc(cx, cy, 10.2, z, P, 20)).join(''), { tone: 'faint' }))
  out.push(S(k.cylinder(cx, cy, 11.4, 31.5, 2.6, P, 36, 0.4), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.ring(cx, cy, 7.6, 34.1, P, 28), { tone: 'lo' }))
  const capBolts = []
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    capBolts.push(at([cx + Math.cos(a) * 9.2, cy + Math.sin(a) * 9.2, 34.1]))
  }
  out.push(D(capBolts, { size: 0.45, tone: 'mid' }))

  // Filleted 3D drain pipe from Station 05 drum to rear Offload Canister
  const drainPts = G.fillet(
    [
      [52, -29, 22],
      [52, -39, 22],
      [52, -39, 28],
      [52, -48, 28],
    ],
    3.5,
    6
  )
  const drainChunks = tubePieces(drainPts, 1.8, P, { maxLength: 16, caps: true })
  drainChunks.sort((a, b) => G.dot3(a.mid, G.viewOf(P)) - G.dot3(b.mid, G.viewOf(P)))
  drainChunks.forEach((ch) => out.push(tubeSvg(ch, { tone: 'mid' })))

  // Overhead Bypass Conduit (Station 03 -> Station 06, end_turn path) on 2 rear stanchions
  for (const sx of [-20, 74]) {
    out.push(S(k.cylinder(sx, -50, 3.6, 0, 2.5, P, 20), { tone: 'lo' }))
    out.push(S(k.cylinder(sx, -50, 2.1, 2.5, 51, P, 20), { tone: 'mid', crease: 'none' }))
    out.push(S(k.cylinder(sx, -50, 3.4, 52, 4, P, 20), { tone: 'mid' }))
  }
  const bypassPts = G.fillet(
    [
      [-52, -32, 34],
      [-52, -50, 34],
      [-52, -50, 54],
      [104, -50, 54],
      [104, -36, 54],
      [104, -36, 40],
    ],
    6.5,
    7
  )
  const bypassChunks = tubePieces(bypassPts, 1.7, P, { maxLength: 24, caps: true })
  bypassChunks.sort((a, b) => G.dot3(a.mid, G.viewOf(P)) - G.dot3(b.mid, G.viewOf(P)))
  bypassChunks.forEach((ch) => out.push(tubeSvg(ch, { tone: 'mid' })))

  // Return polyline path string for animated bypass signal overlay
  const bypassPathD = k.pathOf(bypassPts.map((pt) => at(pt)), false)
  const drainPathD = k.pathOf(drainPts.map((pt) => at(pt)), false)

  return { staticHtml: out.join(''), bypassPathD, drainPathD }
}

function buildStationHtml(idx) {
  const sx = STATION_XS[idx]
  const sy = STATION_Y
  const out = []

  if (idx === 0) {
    // 01: Ingress Hopper & Budget Limit Knob
    const base = { x: sx - 18, y: sy - 14, w: 36, d: 28, r: 3 }
    out.push(S(k.slabOf(base, 0, 14, P, 5, 0.7), { tone: 'mid' }))
    out.push(S(k.slabOf(k.insetPlan(base, 2.2), 14, 10, P, 4, 0.6), { tone: 'hi', crease: 'lo' }))
    out.push(L(k.planOutline(k.insetPlan(base, 4.5), 24, P, 4), { tone: 'faint' }))
    // Input slot bevel
    out.push(S(k.slabOf({ x: sx - 13, y: sy - 5, w: 12, d: 10, r: 1.5 }, 24, 5, P, 3, 0.4), { tone: 'mid' }))
    // Knurled Budget-Limit Knob
    const kx = sx + 7
    const ky = sy + 2
    out.push(S(k.cylinder(kx, ky, 6.2, 24, 5, P, 32), { tone: 'hi', crease: 'lo' }))
    out.push(L(k.knurl(kx, ky, 6.2, 24, 29, 34, P), { tone: 'lo' }))
    out.push(L(k.lineOnTop([kx - 2.5, ky], [kx + 5.2, ky], 29, P), { tone: 'hi', free: true }))
    out.push(D([at([kx, ky, 29])], { size: 0.55, tone: 'hi' }))
    out.push(D(k.corners(base, 4.5).map(([x, y]) => at([x, y, 24])), { size: 0.45 }))
  } else if (idx === 1) {
    // 02: Context Magazine & Fixed Prefix Cache Shims
    const frame = { x: sx - 19, y: sy - 14, w: 38, d: 28, r: 3 }
    out.push(S(k.slabOf(frame, 0, 8, P, 5, 0.6), { tone: 'mid' }))
    // 3 fixed System+Tools Cache Prefix Shim Plates
    for (let s = 0; s < 3; s++) {
      const shim = { x: sx - 15, y: sy - 10, w: 22, d: 20, r: 2 }
      out.push(S(k.slabOf(shim, 8 + s * 4.2, 3.6, P, 4, 0.35), { tone: 'hi', crease: 'lo' }))
    }
    // Side Cache-Lock Pillar housing
    out.push(S(k.cylinder(sx + 12, sy, 4.2, 8, 22, P, 24), { tone: 'mid', crease: 'none' }))
    out.push(L(k.sideArc(sx + 12, sy, 4.2, 18, P, 14), { tone: 'faint' }))
    out.push(D(k.corners(frame, 4).map(([x, y]) => at([x, y, 8])), { size: 0.45 }))
  } else if (idx === 2) {
    // 03: Model Inference Core (Turned Cylindrical Drum on Flanged Pedestal)
    out.push(S(k.cylinder(sx, sy, 18.5, 0, 4.5, P, 48, 0.6), { tone: 'mid' }))
    out.push(S(k.cylinder(sx, sy, 15.2, 4.5, 29.5, P, 52, 0.6), { tone: 'hi', crease: 'lo' }))
    out.push(L(k.knurl(sx, sy, 15.2, 7, 30, 42, P, 0.35), { tone: 'lo' }))
    out.push(L([7, 30].map((z) => k.sideArc(sx, sy, 15.2, z, P, 32)).join(''), { tone: 'faint' }))
    out.push(S(k.cylinder(sx, sy, 16.4, 34, 4, P, 52, 0.7), { tone: 'hi', crease: 'lo' }))
    out.push(L(k.ring(sx, sy, 13.2, MODEL_TOP, P, 44), { tone: 'lo' }))
    // Pulsing reasoning dot grid on top face
    out.push(D(k.dotGrid(sx - 6, sy - 6, 4, 4, 4, MODEL_TOP, P), { size: 0.65, tone: 'hi', pulse: true }))
  } else if (idx === 3) {
    // 04: Guardrail Sandbox Anvil & Rear Gantry Post
    const anvil = { x: sx - 18, y: sy - 13, w: 36, d: 26, r: 3 }
    out.push(S(k.slabOf(anvil, 0, 12, P, 5, 0.7), { tone: 'mid' }))
    out.push(S(k.slabOf(k.insetPlan(anvil, 3), 12, 6, P, 4, 0.5), { tone: 'hi', crease: 'lo' }))
    // Rear vertical gantry post rising up to bridge
    out.push(S(k.cylinder(sx, sy + 2, 4.5, 18, 3, P, 24), { tone: 'mid' }))
    out.push(S(k.cylinder(sx, sy + 2, 3.0, 21, GATE_BRIDGE_Z - 21, P, 24), { tone: 'mid', crease: 'none' }))
    out.push(L(k.sideArc(sx, sy + 2, 3.0, 32, P, 14), { tone: 'faint' }))
    out.push(D(k.corners(anvil, 4).map(([x, y]) => at([x, y, 12])), { size: 0.45 }))
  } else if (idx === 4) {
    // 05: Offload Separator Drum & Valve Handwheel
    out.push(S(k.slabOf({ x: sx - 16, y: sy - 12, w: 32, d: 24, r: 3 }, 0, 8, P, 5, 0.6), { tone: 'mid' }))
    out.push(S(k.cylinder(sx, sy, 12.2, 8, 22, P, 44, 0.6), { tone: 'hi', crease: 'lo' }))
    out.push(L([15, 23].map((z) => k.sideArc(sx, sy, 12.2, z, P, 28)).join(''), { tone: 'faint' }))
    // Top rotary valve wheel
    out.push(S(k.cylinder(sx, sy, 3.0, 30, 5, P, 20), { tone: 'mid', crease: 'none' }))
    out.push(S(k.cylinder(sx, sy, 8.2, 35, 3.2, P, 36, 0.4), { tone: 'hi', crease: 'lo' }))
    out.push(L(k.knurl(sx, sy, 8.2, 35, 38.2, 32, P), { tone: 'lo' }))
    out.push(L(k.ring(sx, sy, 5.4, 38.2, P, 24), { tone: 'lo' }))
    out.push(D([at([sx, sy, 38.2])], { size: 0.55, tone: 'hi' }))
  } else if (idx === 5) {
    // 06: Pre-Completion Gate Anchor Post & Arm carrying the Dial Gauge
    const mag = { x: sx - 17, y: sy - 13, w: 34, d: 26, r: 3 }
    out.push(S(k.slabOf(mag, 0, 12, P, 5, 0.7), { tone: 'mid' }))
    out.push(S(k.slabOf(k.insetPlan(mag, 1.2), 12, 8, P, 4, 0.6), { tone: 'hi', crease: 'lo' }))
    // Vertical Gauge Post
    out.push(S(k.cylinder(sx, sy, 4.8, 20, 3.5, P, 24), { tone: 'mid' }))
    out.push(S(k.cylinder(sx, sy, 3.1, 23.5, 44, P, 24), { tone: 'mid', crease: 'none' }))
    out.push(L([36, 52].map((z) => k.sideArc(sx, sy, 3.1, z, P, 14)).join(''), { tone: 'faint' }))
    // Clamp block + thumb screw
    out.push(S(k.slabOf({ x: sx - 6.5, y: sy - 6.5, w: 13, d: 13, r: 2.2 }, 63, 10, P, 4, 0.5), { tone: 'mid' }))
    out.push(S(k.cylinder(sx, sy, 3.6, 73, 2.5, P, 20), { tone: 'mid' }))
    // Horizontal cantilever arm reaching forward to Dial Gauge at DIAL_POS
    out.push(S(k.slabOf({ x: sx - 3.2, y: sy + 5, w: 6.4, d: DIAL_POS[1] - sy - 4, r: 1.8 }, 65.5, 4.2, P, 3, 0.4), { tone: 'mid' }))
    out.push(D([at([sx, sy + 10, 69.7]), at([sx, DIAL_POS[1] - 6, 69.7])], { size: 0.45 }))
  } else if (idx === 6) {
    // 07: Delivery Chute, Inspection Platen & Trace Punch Drum
    const deck = { x: sx - 18, y: sy - 14, w: 36, d: 28, r: 3 }
    out.push(S(k.slabOf(deck, 0, 11, P, 5, 0.7), { tone: 'mid' }))
    out.push(S(k.slabOf({ x: sx - 14, y: sy - 9, w: 28, d: 18, r: 2 }, 11, 5, P, 4, 0.5), { tone: 'hi', crease: 'lo' }))
    out.push(L(k.planOutline({ x: sx - 11, y: sy - 6, w: 22, d: 12, r: 1.5 }, 16, P, 3), { tone: 'faint' }))
    // Trace archive punch drum on rear corner
    out.push(S(k.cylinder(sx + 8, sy - 6, 5.5, 16, 11, P, 28, 0.4), { tone: 'hi', crease: 'lo' }))
    out.push(L(k.knurl(sx + 8, sy - 6, 5.5, 18, 25, 24, P), { tone: 'lo' }))
    out.push(D(k.corners(deck, 4).map(([x, y]) => at([x, y, 11])), { size: 0.45 }))
  }
  return out.join('')
}

function buildBackRailAndStops() {
  const out = []
  // Rear rail
  out.push(S(k.slabOf({ x: -168, y: RAIL_Y_BACK - 2.2, w: 336, d: 4.4, r: 1 }, 0, 3, P, 3, 0.4), { tone: 'mid' }))
  out.push(
    D(
      [-158, -80, 0, 80, 158].map((x) => at([x, RAIL_Y_BACK, 3])),
      { size: 0.38 }
    )
  )
  // Left & right end stops (back half)
  for (const x of [-174, 168]) {
    out.push(S(k.slabOf({ x, y: RAIL_Y_BACK - 4, w: 6, d: 30, r: 1.4 }, 0, 7.5, P, 3, 0.5), { tone: 'mid' }))
    out.push(D([at([x + 3, RAIL_Y_BACK, 7.5]), at([x + 3, RAIL_Y_FRONT, 7.5])], { size: 0.45 }))
  }
  return out.join('')
}

function buildFrontRailAndReturnTrack() {
  const out = []
  // Front main rail
  out.push(S(k.slabOf({ x: -168, y: RAIL_Y_FRONT - 2.2, w: 336, d: 4.4, r: 1 }, 0, 3, P, 3, 0.4), { tone: 'mid' }))
  out.push(
    D(
      [-158, -80, 0, 80, 158].map((x) => at([x, RAIL_Y_FRONT, 3])),
      { size: 0.38 }
    )
  )

  // Recessed Return Loop Track (06 -> 02) along front apron
  const track = { x: -110, y: RETURN_Y - 3, w: 220, d: 6, r: 2 }
  out.push(S(k.slabOf(track, 0, 1.4, P, 3), { tone: 'lo', crease: 'none' }))
  // End detent pins at Station 02 (x=-104) & Station 06 (x=+104)
  for (const px of [-104, 104]) {
    out.push(S(k.cylinder(px, RETURN_Y, 3.2, 1.4, 3.4, P, 20), { tone: 'mid' }))
    out.push(D([at([px, RETURN_Y, 4.8])], { size: 0.45, tone: 'hi' }))
  }
  const returnTrackD = k.onTop(
    [
      [104, RETURN_Y],
      [-104, RETURN_Y],
    ],
    1.7,
    P,
    false
  )
  return { html: out.join(''), returnTrackD }
}

function buildCarriage() {
  // Built at x = 0, translated smoothly along X via translateAlong
  const carPlan = { x: -17, y: CARRIAGE_Y - 12, w: 34, d: 24, r: 2.5 }
  const out = [
    `<path class="iso-halo" d="${k.haloOf(k.insetPlan(carPlan, 2), CARRIAGE_Z, 0.1, P)}" style="filter:blur(4px)"/>`,
  ]
  // Carriage deck (lit)
  out.push(S(k.slabOf(carPlan, CARRIAGE_Z, 5.2, P, 5, 0.6), { tone: 'hi', lit: true }))
  // 4 corner bushings riding rails
  for (const [bx, by] of byDepth([
    [-13, RAIL_Y_BACK],
    [13, RAIL_Y_BACK],
    [-13, RAIL_Y_FRONT],
    [13, RAIL_Y_FRONT],
  ])) {
    out.push(S(k.slabOf({ x: bx - 3.2, y: by - 2.6, w: 6.4, d: 5.2, r: 1 }, CARRIAGE_Z + 5.2, 1.6, P, 2), { tone: 'mid' }))
    out.push(D([at([bx, by, CARRIAGE_Z + 6.8])], { size: 0.38 }))
  }
  // Payload message cartridge sitting in center of carriage (lit)
  const cart = { x: -10, y: CARRIAGE_Y - 7, w: 20, d: 14, r: 1.8 }
  out.push(S(k.slabOf(cart, CARRIAGE_Z + 5.2, 9.5, P, 4, 0.55), { tone: 'hi', lit: true }))
  out.push(L(k.planOutline(k.insetPlan(cart, 2), CARRIAGE_Z + 14.7, P, 3), { tone: 'mid' }))
  // Front knurled handle
  out.push(S(k.slabOf({ x: -2, y: CARRIAGE_Y + 11, w: 4, d: 3.5, r: 0.8 }, CARRIAGE_Z + 1, 3, P, 2), { tone: 'mid', crease: 'none' }))
  out.push(S(k.cylinder(0, CARRIAGE_Y + 15.5, 2.8, CARRIAGE_Z, 4.8, P, 20), { tone: 'mid' }))
  out.push(L(k.knurl(0, CARRIAGE_Y + 15.5, 2.8, CARRIAGE_Z, CARRIAGE_Z + 4.8, 16, P), { tone: 'lo' }))
  return out.join('')
}

function buildFrontGateGantry() {
  // Drawn AFTER carriage so the guillotine bridge frames the carriage with true 3D occlusion
  const out = []
  // Front gantry pillar at y = +33
  out.push(S(k.cylinder(GATE_X, 33, 4.4, 0, 3, P, 24), { tone: 'mid' }))
  out.push(S(k.cylinder(GATE_X, 33, 2.9, 3, GATE_BRIDGE_Z - 3, P, 24), { tone: 'mid', crease: 'none' }))
  // Overhead gantry crossbeam spanning y = -18..+33 at z = GATE_BRIDGE_Z
  out.push(
    S(
      k.slabOf({ x: GATE_X - 5.5, y: STATION_Y - 2, w: 11, d: 33 - (STATION_Y - 2) + 4, r: 2 }, GATE_BRIDGE_Z, 5.5, P, 4, 0.5),
      { tone: 'mid' }
    )
  )
  out.push(D([at([GATE_X, STATION_Y + 2, GATE_BRIDGE_Z + 5.5]), at([GATE_X, 33, GATE_BRIDGE_Z + 5.5])], { size: 0.45 }))
  // Top spring cap cylinder on gantry bridge
  out.push(S(k.cylinder(GATE_X, CARRIAGE_Y, 4.8, GATE_BRIDGE_Z + 5.5, 4.5, P, 24), { tone: 'hi', crease: 'lo' }))
  return out.join('')
}

function buildGateBlade() {
  // Built at rest (top lifted z = 34), translated downward when gate drops
  const out = []
  out.push(S(k.cylinder(GATE_X, CARRIAGE_Y, 1.5, 24, 21, P, 16), { tone: 'hi', crease: 'none' }))
  out.push(
    S(
      k.slabOf({ x: GATE_X - 7, y: CARRIAGE_Y - 10, w: 14, d: 20, r: 1.4 }, 19, 5.5, P, 3, 0.45),
      { tone: 'hi', lit: true }
    )
  )
  out.push(L(k.planOutline({ x: GATE_X - 5, y: CARRIAGE_Y - 8, w: 10, d: 16, r: 1 }, 24.5, P, 2), { tone: 'faint' }))
  return out.join('')
}

function buildContextPiston() {
  // Built at z = 0, translated upward with contextPct (0..100 -> 0..16 units)
  const sx = STATION_XS[1]
  const sy = STATION_Y
  const plan = { x: sx - 13, y: sy - 8, w: 18, d: 16, r: 1.5 }
  return [
    S(k.slabOf(plan, 21, 4.2, P, 4, 0.4), { tone: 'hi', lit: true }),
    L(k.planOutline(k.insetPlan(plan, 2), 25.2, P, 3), { tone: 'mid' }),
  ].join('')
}

function buildCachePin() {
  // Built at rest, drops into Station 02 collar when cacheHit = true
  const sx = STATION_XS[1] + 12
  const sy = STATION_Y
  return [
    S(k.cylinder(sx, sy, 2.2, 30, 7, P, 18), { tone: 'hi', lit: true }),
    S(k.cylinder(sx, sy, 3.8, 37, 2.6, P, 22), { tone: 'hi', lit: true }),
  ].join('')
}

function buildDialGauge() {
  const [x, y] = DIAL_POS
  const out = []
  // Stem below dial
  out.push(S(k.cylinder(x, y, 2.8, 42, DIAL_Z - 42, P, 20), { tone: 'mid' }))
  out.push(L(k.sideArc(x, y, 2.8, 50, P, 12), { tone: 'lo' }))
  // Main puck bezel
  out.push(S(k.cylinder(x, y, DIAL_R, DIAL_Z, DIAL_H, P, 64, 0.8), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.knurl(x, y, DIAL_R, DIAL_TOP - 3.2, DIAL_TOP, 80, P, 0.3), { tone: 'lo' }))
  out.push(L(k.sideArc(x, y, DIAL_R, DIAL_TOP - 3.2, P, 38), { tone: 'faint' }))
  out.push(L(k.ring(x, y, DIAL_R - 2.2, DIAL_TOP, P, 60), { tone: 'lo' }))
  // 50 radial calibration ticks
  const ticks = k.radialTicks(x, y, DIAL_R - 2.9, 50, 5, DIAL_TOP, [1.2, 2.7], P)
  out.push(L(ticks.minor, { tone: 'lo' }), L(ticks.major, { tone: 'mid' }))
  // Crown & zero stem on +x
  out.push(S(k.slabOf({ x: x + DIAL_R - 1, y: y - 2.2, w: 4.5, d: 4.4, r: 1 }, DIAL_Z + 2, 4.5, P, 3), { tone: 'mid' }))
  out.push(S(k.slabOf({ x: x + DIAL_R + 3.2, y: y - 3, w: 2.4, d: 6, r: 1 }, DIAL_Z + 1.2, 6, P, 3), { tone: 'mid' }))
  // Center hub & engraved scale label
  out.push(L(k.ring(x, y, 1.7, DIAL_TOP, P, 16), { tone: 'mid' }))
  out.push(k.faceTextSvg(k.topMatrix([x, y + 8], DIAL_TOP, P, 'x'), 'BUDGET', { size: 2.3, tone: 'lo', anchor: 'middle' }))
  return out.join('')
}

function dialNeedleAt(pct) {
  // Map 0..100% across a 270° sweep (-135° to +135° from top)
  const angle = (-0.75 + (pct / 100) * 1.5) * Math.PI
  const [x, y] = DIAL_POS
  return k.lineOnTop(
    [x - Math.sin(angle) * 3.2, y + Math.cos(angle) * 3.2],
    [x + Math.sin(angle) * (DIAL_R - 4.2), y - Math.cos(angle) * (DIAL_R - 4.2)],
    DIAL_TOP + 0.25,
    P
  )
}

function modelTurretPointerAt(rad) {
  const [x, y] = MODEL_POS
  return k.lineOnTop(
    [x - Math.cos(rad) * 3, y - Math.sin(rad) * 3],
    [x + Math.cos(rad) * 11.8, y + Math.sin(rad) * 11.8],
    MODEL_TOP + 0.25,
    P
  )
}

function gateCoilPaths(dropZ) {
  // Vertical coil spring around the guillotine rod between blade top (24.5 - dropZ) and gantry bottom (44)
  const fromZ = Math.max(12, 24.5 - dropZ)
  const toZ = GATE_BRIDGE_Z
  // Build coil along z via parametric helix projected with k.iso
  const turns = 5
  const r = 3.6
  const steps = turns * 14
  const backSegs = []
  const frontSegs = []
  const [vx, vy] = k.towardViewer(P)
  let curBack = []
  let curFront = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const a = t * turns * Math.PI * 2
    const cx = GATE_X + Math.cos(a) * r
    const cy = CARRIAGE_Y + Math.sin(a) * r
    const cz = fromZ + (toZ - fromZ) * t
    const pt = at([cx, cy, cz])
    const facing = Math.cos(a) * vx + Math.sin(a) * vy
    if (facing >= 0) {
      curFront.push(pt)
      if (curBack.length > 1) backSegs.push(k.pathOf(curBack))
      curBack = [pt]
    } else {
      curBack.push(pt)
      if (curFront.length > 1) frontSegs.push(k.pathOf(curFront))
      curFront = [pt]
    }
  }
  if (curBack.length > 1) backSegs.push(k.pathOf(curBack))
  if (curFront.length > 1) frontSegs.push(k.pathOf(curFront))
  return { back: backSegs.join(''), front: frontSegs.join('') }
}

// Precomputed static strings
const basePlateHtml = buildBasePlate()
const backDeck = buildBackDeckAndConduits()
const stationHtmls = LIFECYCLE_STEPS.map((_, idx) => buildStationHtml(idx))
const backRailHtml = buildBackRailAndStops()
const frontRail = buildFrontRailAndReturnTrack()
const carriageHtml = buildCarriage()
const frontGantryHtml = buildFrontGateGantry()
const gateBladeHtml = buildGateBlade()
const contextPistonHtml = buildContextPiston()
const cachePinHtml = buildCachePin()
const dialGaugeHtml = buildDialGauge()

// ── Live Reactive State & Physics Loop ─────────────────────────────────────────
const stageRef = ref(null)
const carriageRef = ref(null)
const gateBladeRef = ref(null)
const gateCoilBackRef = ref(null)
const gateCoilFrontRef = ref(null)
const needleRef = ref(null)

// Direct element handles for dynamic parts mounted inside v-for station groups
let pistonEl = null
let cachePinEl = null
let turretEl = null

const setPistonEl = (el) => {
  if (el) pistonEl = el
}
const setCachePinEl = (el) => {
  if (el) cachePinEl = el
}
const setTurretEl = (el) => {
  if (el) turretEl = el
}

const hoveredStepIdx = ref(null)

const activeStepIdx = computed(() => props.frame.stepIdx)
const inspectedStepIdx = computed(() =>
  hoveredStepIdx.value !== null ? hoveredStepIdx.value : activeStepIdx.value
)
const inspectedStep = computed(() => LIFECYCLE_STEPS[inspectedStepIdx.value])

const isAlertState = computed(
  () => props.frame.gateState === 'blocked' || props.frame.gateState === 'tripped'
)
const isRecheckState = computed(() => props.frame.gateState === 'recheck')

const liveReadoutText = computed(() => {
  const st = inspectedStep.value
  const f = props.frame
  const gateBadge =
    f.gateState === 'blocked'
      ? 'GATE LOCKED'
      : f.gateState === 'tripped'
        ? 'BREAKER TRIPPED'
        : f.gateState === 'recheck'
          ? 'GATE RECHECK'
          : f.gateState === 'passed'
            ? 'GATE PASS'
            : 'GATE OPEN'
  return `STEP ${st.num} ${st.benchCode} · CTX ${f.contextPct}% · ${f.stepBudgetUsed}/${f.stepBudgetMax} · ${gateBadge}`
})

// Spring physical state
const phys = {
  carX: { x: STATION_XS[props.frame.stepIdx], v: 0 },
  pistonZ: { x: (props.frame.contextPct / 100) * 14, v: 0 },
  cacheDrop: { x: props.frame.cacheHit ? -4.5 : 0, v: 0 },
  gateDrop: { x: props.frame.gateState === 'blocked' ? 11.5 : props.frame.gateState === 'recheck' ? 6.5 : 0, v: 0 },
  dial: { x: props.frame.dialValue, v: 0 },
  turret: { x: props.frame.modelMode === 'end_turn' ? -1.15 : 0.35, v: 0 },
}

let rafId = 0
let lastTs = 0
let isVisible = true
let observer = null

function getTargets() {
  const f = props.frame
  return {
    carX: STATION_XS[f.stepIdx],
    pistonZ: (f.contextPct / 100) * 14,
    cacheDrop: f.cacheHit ? -4.5 : 0,
    gateDrop:
      f.gateState === 'blocked' || f.gateState === 'tripped'
        ? 11.5
        : f.gateState === 'recheck'
          ? 6.2
          : 0,
    dial: f.dialValue,
    turret: f.modelMode === 'end_turn' ? -1.15 : f.modelMode === 'tool_use' ? 0.25 : 0.75,
  }
}

function paintPhysics() {
  if (carriageRef.value) {
    carriageRef.value.setAttribute('transform', k.translateAlong(P, [phys.carX.x, 0, 0]))
  }
  if (pistonEl) {
    pistonEl.setAttribute('transform', k.translateAlong(P, [0, 0, phys.pistonZ.x]))
  }
  if (cachePinEl) {
    cachePinEl.setAttribute('transform', k.translateAlong(P, [0, 0, phys.cacheDrop.x]))
  }
  if (gateBladeRef.value) {
    gateBladeRef.value.setAttribute('transform', k.translateAlong(P, [0, 0, -phys.gateDrop.x]))
  }
  if (gateCoilBackRef.value && gateCoilFrontRef.value) {
    const c = gateCoilPaths(phys.gateDrop.x)
    gateCoilBackRef.value.setAttribute('d', c.back)
    gateCoilFrontRef.value.setAttribute('d', c.front)
  }
  if (needleRef.value) {
    needleRef.value.setAttribute('d', dialNeedleAt(phys.dial.x))
  }
  if (turretEl) {
    turretEl.setAttribute('d', modelTurretPointerAt(phys.turret.x))
  }
}

function tick(now) {
  const dt = lastTs ? Math.min((now - lastTs) / 1000, 1 / 30) : 1 / 60
  lastTs = now
  const calm = prefersReducedMotion()
  const t = getTargets()

  const s1 = stepSpring(phys.carX, t.carX, dt, 180, 21, calm)
  const s2 = !settleSpring(phys.pistonZ, t.pistonZ, dt, 0.24, calm)
  const s3 = stepSpring(phys.cacheDrop, t.cacheDrop, dt, 320, 22, calm)
  const s4 = stepSpring(phys.gateDrop, t.gateDrop, dt, 440, 24, calm)
  const s5 = stepSpring(phys.dial, t.dial, dt, 240, 19, calm)
  const s6 = !settleSpring(phys.turret, t.turret, dt, 0.18, calm)

  paintPhysics()

  const settled = s1 && s2 && s3 && s4 && s5 && s6
  rafId = isVisible && !settled ? requestAnimationFrame(tick) : 0
}

function kick() {
  if (!rafId && isVisible) {
    lastTs = 0
    rafId = requestAnimationFrame(tick)
  }
}

watch(
  () => props.frame,
  () => {
    kick()
  },
  { deep: true }
)

const onKeyDown = (e) => {
  if (e.key === 'ArrowRight') {
    e.preventDefault()
    emit('next-frame')
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    emit('prev-frame')
  } else if (e.key === ' ') {
    e.preventDefault()
    emit('toggle-play')
  } else if (e.key === '1') {
    emit('select-regime', 'normal')
  } else if (e.key === '2') {
    emit('select-regime', 'tool_error')
  } else if (e.key === '3') {
    emit('select-regime', 'guardrail')
  } else if (e.key === '4') {
    emit('select-regime', 'budget_cap')
  }
}

onMounted(() => {
  paintPhysics()
  if (typeof IntersectionObserver !== 'undefined' && stageRef.value) {
    observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[entries.length - 1].isIntersecting
        if (isVisible) kick()
      },
      { rootMargin: '120px 0px' }
    )
    observer.observe(stageRef.value)
  }
})

onUnmounted(() => {
  if (rafId) cancelAnimationFrame(rafId)
  if (observer) observer.disconnect()
})
</script>

<template>
  <div class="iso" data-theme="light">
    <div class="iso-plate iso-plate--embedded">
      <div class="iso-plate-corners" aria-hidden="true">
        <span class="iso-plate-corner" data-corner="fig">FIG 01 · {{ regime.code }}</span>
        <span class="iso-plate-corner" data-corner="title">HARNESS 7-STATION EXECUTION BENCH</span>
        <span class="iso-plate-corner" data-corner="hint">HOVER/CLICK STATION · ←/→ STEP · SPACE PLAY</span>
        <span class="iso-plate-corner" data-corner="readout">{{ liveReadoutText }}</span>
      </div>

      <div
        ref="stageRef"
        class="iso-stage"
        tabindex="0"
        role="group"
        aria-label="Agent Harness 7 工位等轴测物理执行试验台：点击或悬停工位检视部件，左右方向键步进，空格键自动播放"
        @keydown="onKeyDown"
      >
        <svg
          class="iso-svg"
          :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
          :data-focus="hoveredStepIdx !== null ? 'true' : 'false'"
          role="img"
          aria-label="Agent Harness 7 工位等轴测精密试验台：载荷滑车沿双轨依次经过输入夹具、缓存弹匣、模型推理转塔、护栏弹簧闸门、卸载分离罐、预算百分表与交付台"
        >
          <!-- 1. Surface plate base, feet, groove, screws, front ruler -->
          <g v-html="basePlateHtml"></g>

          <!-- 2. Rear Offload Canister & Overhead Bypass Conduit (03 -> 06) -->
          <g v-html="backDeck.staticHtml"></g>

          <!-- Active Bypass Conduit Flow Trace (end_turn 03 -> 06) -->
          <path
            v-if="frame.loopPulse === 'bypass'"
            :d="backDeck.bypassPathD"
            class="iso-line"
            data-tone="lit"
            data-flow
            data-emphasis="true"
          />

          <!-- Active Offload Drain Pipe Flow Trace (2400 -> 40 lines) -->
          <path
            v-if="frame.offloadActive"
            :d="backDeck.drainPathD"
            class="iso-line"
            data-tone="lit"
            data-flow
            data-emphasis="true"
          />

          <!-- 3. Seven Interactive Physical Stations (sorted strictly back-to-front) -->
          <g
            v-for="(step, idx) in LIFECYCLE_STEPS"
            :key="step.id"
            class="iso-station"
            :data-active="activeStepIdx === idx ? 'true' : 'false'"
            :data-hover="hoveredStepIdx === idx ? 'true' : 'false'"
            :data-alert="
              activeStepIdx === idx &&
              ((idx === 3 && (isAlertState || isRecheckState)) ||
                (idx === 5 && (isAlertState || isRecheckState)))
                ? 'true'
                : 'false'
            "
            @mouseenter="hoveredStepIdx = idx"
            @mouseleave="hoveredStepIdx = null"
            @click="emit('select-step', idx)"
          >
            <g v-html="stationHtmls[idx]"></g>

            <!-- Dynamic Context Stack Piston & Cache Lock Pin inside Station 02 -->
            <template v-if="idx === 1">
              <g :ref="setPistonEl" v-html="contextPistonHtml"></g>
              <g :ref="setCachePinEl" v-html="cachePinHtml"></g>
            </template>

            <!-- Dynamic Rotary Diverter Pointer atop Station 03 Model Drum -->
            <template v-if="idx === 2">
              <path
                :ref="setTurretEl"
                class="iso-line"
                data-tone="lit"
                data-free="start"
                style="stroke-width: 1.35"
              />
            </template>
          </g>

          <!-- 4. Rear rail & end stops -->
          <g v-html="backRailHtml"></g>

          <!-- 5. Moving Subject: Payload Shuttle Carriage riding twin rails -->
          <g
            ref="carriageRef"
            data-part="carriage"
            :class="{ 'is-carriage-alert': isAlertState }"
            v-html="carriageHtml"
          ></g>

          <!-- 6. Front rail & Recessed Lower Return Track (06 -> 02) -->
          <g v-html="frontRail.html"></g>
          <path
            :d="frontRail.returnTrackD"
            class="iso-line"
            :data-tone="frame.loopPulse === 'return' ? (isAlertState || isRecheckState ? 'red' : 'lit') : 'faint'"
            :data-flow="frame.loopPulse === 'return' ? '' : null"
            :data-emphasis="frame.loopPulse === 'return' ? 'true' : 'false'"
          />

          <!-- 7. Station 04 Front Gantry Frame & Split-Coil Guillotine Gate (occludes carriage cleanly) -->
          <g
            class="iso-station"
            :data-active="activeStepIdx === 3 ? 'true' : 'false'"
            :data-hover="hoveredStepIdx === 3 ? 'true' : 'false'"
            :data-alert="isAlertState || isRecheckState ? 'true' : 'false'"
            @mouseenter="hoveredStepIdx = 3"
            @mouseleave="hoveredStepIdx = null"
            @click="emit('select-step', 3)"
          >
            <path ref="gateCoilBackRef" class="iso-line" data-tone="lo" />
            <g ref="gateBladeRef" v-html="gateBladeHtml"></g>
            <path ref="gateCoilFrontRef" class="iso-line" :data-tone="isAlertState ? 'red' : 'mid'" />
            <g v-html="frontGantryHtml"></g>
          </g>

          <!-- 8. Elevated Station 06 Precision Budget Dial Gauge & Spring-Damped Needle -->
          <g
            class="iso-station"
            :data-active="activeStepIdx === 5 ? 'true' : 'false'"
            :data-hover="hoveredStepIdx === 5 ? 'true' : 'false'"
            :data-alert="frame.dialValue >= 80 || frame.gateState === 'tripped' ? 'true' : 'false'"
            @mouseenter="hoveredStepIdx = 5"
            @mouseleave="hoveredStepIdx = null"
            @click="emit('select-step', 5)"
          >
            <g v-html="dialGaugeHtml"></g>
            <path
              ref="needleRef"
              class="iso-line"
              :data-tone="frame.dialValue >= 80 || isAlertState ? 'red' : 'lit'"
              data-free="start"
              style="stroke-width: 1.25"
            />
          </g>
        </svg>
      </div>

      <!-- Synchronized Mechanical Part Tooltip Strip (Bottom inside plate context) -->
      <div class="bench-part-ribbon" aria-live="polite">
        <span class="ribbon-index mono">工位 {{ inspectedStep.num }}</span>
        <strong class="ribbon-part">{{ inspectedStep.benchPart }}</strong>
        <span class="ribbon-sep" aria-hidden="true">·</span>
        <span class="ribbon-role">{{ inspectedStep.phaseRole }}</span>
        <span v-if="hoveredStepIdx !== null" class="ribbon-click-hint mono">点击锁定该工位 ↵</span>
      </div>
    </div>

    <!-- Physical Telemetry Strip driven by exact same model as the machine -->
    <div class="bench-telemetry-strip">
      <div class="telemetry-cell">
        <span class="tele-label mono">CTX 水位柱塞</span>
        <div class="tele-bar-row">
          <div class="tele-track"><div class="tele-fill" :style="{ width: `${frame.contextPct}%` }"></div></div>
          <span class="tele-val mono">{{ frame.contextPct }}%</span>
        </div>
      </div>
      <div class="telemetry-cell">
        <span class="tele-label mono">步数预算表</span>
        <strong class="tele-val mono" :class="{ 'is-warn': frame.stepBudgetUsed >= 18 }">
          {{ frame.stepBudgetUsed }} / {{ frame.stepBudgetMax }} steps
        </strong>
      </div>
      <div class="telemetry-cell">
        <span class="tele-label mono">前缀缓存销</span>
        <strong class="tele-val mono" :class="{ 'is-teal': frame.cacheHit }">
          {{ frame.cacheHit ? 'LOCKED · HIT' : 'PRIMING' }}
        </strong>
      </div>
      <div class="telemetry-cell">
        <span class="tele-label mono">护栏 / 终检闸门</span>
        <strong
          class="tele-val mono"
          :class="{
            'is-warn': isAlertState || isRecheckState,
            'is-teal': frame.gateState === 'passed',
          }"
        >
          {{
            frame.gateState === 'blocked'
              ? 'PRE-TOOL 落锁拦截'
              : frame.gateState === 'tripped'
                ? 'MAX-STEPS 熔断'
                : frame.gateState === 'recheck'
                  ? '打回补测 / 容错'
                  : frame.gateState === 'passed'
                    ? '终检绿灯放行'
                    : '正常通行'
          }}
        </strong>
      </div>
    </div>
  </div>
</template>

<style scoped>
.is-carriage-alert :deep(.iso-solid[data-lit] > .iso-top) {
  fill: var(--anatomy-warn-top);
}
.is-carriage-alert :deep(.iso-solid[data-lit] > .iso-shade) {
  fill: var(--anatomy-warn-shade);
}
.is-carriage-alert :deep(.iso-solid[data-lit] > .iso-edge) {
  stroke: var(--anatomy-red);
}

.bench-part-ribbon {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  font-size: 0.8rem;
}

.ribbon-index {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 2px 7px;
  border-radius: 5px;
}

.ribbon-part {
  color: var(--ink-primary);
  font-weight: 600;
}

.ribbon-sep {
  color: var(--ink-muted);
}

.ribbon-role {
  color: var(--ink-secondary);
}

.ribbon-click-hint {
  margin-left: auto;
  font-size: 0.72rem;
  color: var(--accent-primary);
}

.bench-telemetry-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.telemetry-cell {
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tele-label {
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  color: var(--ink-muted);
}

.tele-bar-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.tele-track {
  flex: 1;
  height: 5px;
  border-radius: 99px;
  background-color: var(--surface-muted);
  overflow: hidden;
}

.tele-fill {
  height: 100%;
  background-color: var(--accent-primary);
  transition: width 360ms cubic-bezier(0.32, 0.72, 0, 1);
}

.tele-val {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.tele-val.is-teal {
  color: var(--accent-primary);
}

.tele-val.is-warn {
  color: var(--risk-ink);
}

@media (max-width: 820px) {
  .bench-telemetry-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .bench-telemetry-strip {
    grid-template-columns: 1fr;
  }
}
</style>
