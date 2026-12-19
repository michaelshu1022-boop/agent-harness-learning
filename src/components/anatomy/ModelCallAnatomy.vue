<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import * as k from '../../lib/anatomy/iso-kit.js'
import * as G from '../../lib/anatomy/lathe.js'
import { tubePieces, tubeSvg } from '../../lib/anatomy/tube.js'
import { stepSpring, settleSpring, clamp, prefersReducedMotion } from '../../lib/anatomy/physics.js'

const props = defineProps({
  step: { type: Object, required: true },
  config: { type: Object, required: true },
  selectedPart: { type: String, default: '' }, // 'hopper' | 'context' | 'core' | 'router' | 'guardrail' | ''
  isPlaying: { type: Boolean, default: false },
})

const emit = defineEmits(['select-part'])

// ── World Geometry & Camera Constants ──────────────────────────────────────────
const WIDTH = 660
const HEIGHT = 430

const PLATE = { x: -136, y: -96, w: 272, d: 192, r: 9 }
const PLATE_H = 12
const FOOT_H = 5

const HOPPER = [-98, -16]
const CTX = [-38, -60]
const CORE = [0, 0]
const CORE_TOP = 42
const DIAL_POS = [24, -22]
const DIAL_Z = 38
const DIAL_H = 6.5
const DIAL_R = 11.5
const DIAL_TOP = DIAL_Z + DIAL_H

const ROUTER = [68, -6]
const ROUTER_TOP = 23
const TOOLS = {
  search: [64, -64],
  file: [104, -44],
  shell: [110, -2],
  subagent: [88, 42],
}

const GUARD = [-14, 58]
const GUARD_BRIDGE_Z = 40
const CTX_YOKE_Z = 66

const P = k.fitProjection(
  [
    ...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0),
    [CTX[0] - 20, CTX[1] - 6, CTX_YOKE_Z + 11],
    [CTX[0] + 20, CTX[1] + 6, CTX_YOKE_Z + 11],
    [HOPPER[0] - 22, HOPPER[1], 44],
    [DIAL_POS[0] + DIAL_R + 4, DIAL_POS[1] - DIAL_R, DIAL_TOP + 6],
    [TOOLS.search[0], TOOLS.search[1], 46],
    [GUARD[0], GUARD[1] + 32, GUARD_BRIDGE_Z + 10],
  ],
  WIDTH,
  HEIGHT,
  { pad: 24, azimuth: 46, elevation: 32 }
)

const at = (pt) => k.iso(pt, P)
const S = (paths, style) => k.solidSvg(paths, style)
const L = (d, style) => k.lineSvg(d, style)
const D = (pts, style) => k.dotsSvg(pts, style)
const byDepth = (pts) =>
  [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P))

function buildFilletedPipe(waypoints, radius, bendRadius = 3.5, tone = 'mid') {
  const pts = G.fillet(waypoints, bendRadius, 6)
  const chunks = tubePieces(pts, radius, P, { maxLength: 18, caps: true })
  chunks.sort((a, b) => G.dot3(a.mid, G.viewOf(P)) - G.dot3(b.mid, G.viewOf(P)))
  const html = chunks.map((ch) => tubeSvg(ch, { tone })).join('')
  const pathD = k.pathOf(pts.map((pt) => at(pt)), false)
  return { html, pathD }
}

function verticalCoilPaths(cx, cy, fromZ, toZ, r, turns = 5) {
  const z0 = Math.min(fromZ, toZ - 1.5)
  const z1 = Math.max(toZ, z0 + 1.5)
  const steps = turns * 14
  const backSegs = []
  const frontSegs = []
  const [vx, vy] = k.towardViewer(P)
  let curBack = []
  let curFront = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const a = t * turns * Math.PI * 2
    const px = cx + Math.cos(a) * r
    const py = cy + Math.sin(a) * r
    const pz = z0 + (z1 - z0) * t
    const pt = at([px, py, pz])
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

// ── Static Precomputed Bench Art (Built Once) ──────────────────────────────────
function buildBasePlate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`]

  // 4 Stepped leveling feet (strict back-to-front)
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(S(k.cylinder(x, y, 7.2, -PLATE_H - FOOT_H, 1.8, P, 24), { tone: 'lo' }))
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.8, FOOT_H - 1.8, P, 24), { tone: 'mid' }))
  }

  // Heavy machined surface plate
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: 'mid' }))
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: 'faint' }))

  // 4 Recessed corner screws
  const screws = k.corners(PLATE, 10)
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.3, 0, P, 16)).join(''), { tone: 'lo' }))
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }))

  // Engraved datum grid lines under central reactor bay
  out.push(
    L(
      [
        k.lineOnTop([-32, 0], [32, 0], 0.1, P),
        k.lineOnTop([0, -32], [0, 32], 0.1, P),
        k.ring(0, 0, 29, 0.1, P, 40),
      ].join(''),
      { tone: 'faint' }
    )
  )

  // Front-right calibration ruler strip
  const strip = { x: 18, y: 80, w: 104, d: 8.5, r: 1.4 }
  out.push(S(k.slabOf(strip, 0, 0.9, P, 3), { tone: 'lo', crease: 'none' }))
  const ticks = k.topTicks(strip.x + 5, strip.x + strip.w - 5, 4.5, 5, strip.y + 0.9, 0.9, [2.1, 4.1], P)
  out.push(L(ticks.minor, { tone: 'lo' }), L(ticks.major, { tone: 'mid' }))
  out.push(
    D(
      [at([strip.x + 2.5, strip.y + 4.2, 0.9]), at([strip.x + strip.w - 2.5, strip.y + 4.2, 0.9])],
      { size: 0.45 }
    )
  )

  // Front-left machined spec plate
  const spec = { x: -124, y: 74, w: 24, d: 13, r: 1.2 }
  out.push(S(k.slabOf(spec, 0, 0.9, P, 3), { tone: 'lo', crease: 'none' }))
  out.push(L(k.planOutline(k.insetPlan(spec, 1.5), 0.9, P, 2), { tone: 'faint' }))
  out.push(
    L(
      [
        k.lineOnTop([-120.5, 77.8], [-104.5, 77.8], 0.9, P),
        k.lineOnTop([-120.5, 80.8], [-108, 80.8], 0.9, P),
        k.lineOnTop([-120.5, 83.8], [-106, 83.8], 0.9, P),
      ].join(''),
      { tone: 'lo', free: true }
    )
  )

  // Rear pipe support stanchions along y = -84 for Tool Result Return Pipe
  for (const sx of [-12, 22]) {
    out.push(S(k.cylinder(sx, -84, 3.2, 0, 2.2, P, 20), { tone: 'lo' }))
    out.push(S(k.cylinder(sx, -84, 1.8, 2.2, 11.2, P, 18), { tone: 'mid', crease: 'none' }))
    out.push(S(k.cylinder(sx, -84, 2.8, 12.6, 2.8, P, 18), { tone: 'mid' }))
  }

  return out.join('')
}

function buildRetryTrack() {
  const out = []
  // Recessed track slabs along front-left apron: GUARD -> HOPPER/CTX return
  out.push(S(k.slabOf({ x: -102, y: 55, w: 68, d: 6, r: 2 }, 0, 1.3, P, 3), { tone: 'lo', crease: 'none' }))
  out.push(S(k.slabOf({ x: -102, y: 6, w: 6, d: 55, r: 2 }, 0, 1.3, P, 3), { tone: 'lo', crease: 'none' }))
  // End detent pins
  for (const [px, py] of [
    [-36, 58],
    [-99, 58],
    [-99, 8],
  ]) {
    out.push(S(k.cylinder(px, py, 2.8, 1.3, 2.8, P, 18), { tone: 'mid' }))
    out.push(D([at([px, py, 4.1])], { size: 0.42, tone: 'hi' }))
  }
  const pathD = k.onTop(
    [
      [-36, 58],
      [-99, 58],
      [-99, 8],
    ],
    1.6,
    P,
    false
  )
  return { html: out.join(''), pathD }
}

// ── Assembly 1: Ingress Hopper & Schema Rack (hopper) ──────────────────────────
function buildHopperStatic() {
  const [hx, hy] = HOPPER
  const out = []

  // Stepped machined pedestal
  const plinth = { x: hx - 22, y: hy - 18, w: 44, d: 36, r: 3.5 }
  out.push(S(k.slabOf(plinth, 0, 10, P, 5, 0.7), { tone: 'mid' }))
  const bed = { x: hx - 18, y: hy - 14, w: 36, d: 28, r: 2.5 }
  out.push(S(k.slabOf(bed, 10, 5, P, 4, 0.5), { tone: 'hi', crease: 'lo' }))
  out.push(D(k.corners(plinth, 3.5).map(([x, y]) => at([x, y, 10])), { size: 0.45 }))

  // Back-left vertical guide post
  out.push(S(k.cylinder(hx - 14, hy - 10, 2.2, 15, 22, P, 18), { tone: 'mid', crease: 'none' }))
  out.push(S(k.cylinder(hx - 14, hy - 10, 3.1, 36.5, 2.4, P, 18), { tone: 'hi', crease: 'lo' }))

  // 3 Visibly stacked physical token cartridges (System / Tool Schemas / User Prompt)
  const c1 = { x: hx - 11, y: hy - 10, w: 24, d: 19, r: 1.8 }
  const c2 = { x: hx - 10, y: hy - 9, w: 22, d: 17, r: 1.6 }
  const c3 = { x: hx - 9, y: hy - 8, w: 20, d: 15, r: 1.5 }
  out.push(S(k.slabOf(c1, 15, 5.2, P, 4, 0.4), { tone: 'mid' }))
  out.push(L(k.planOutline(k.insetPlan(c1, 2), 20.2, P, 3), { tone: 'faint' }))
  out.push(S(k.slabOf(c2, 21.0, 5.0, P, 4, 0.4), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.planOutline(k.insetPlan(c2, 2), 26.0, P, 3), { tone: 'faint' }))
  out.push(S(k.slabOf(c3, 26.8, 4.8, P, 4, 0.45), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.planOutline(k.insetPlan(c3, 2), 31.6, P, 3), { tone: 'lo' }))

  // Tiny engraved face code SYS
  out.push(
    k.faceTextSvg(k.topMatrix([hx + 1, hy - 0.5], 31.6, P, 'x'), 'SYS', {
      size: 3.1,
      tone: 'mid',
      anchor: 'middle',
    })
  )

  // Front-left vertical guide post (drawn after cartridges for crisp occlusion)
  out.push(S(k.cylinder(hx - 14, hy + 10, 2.2, 15, 22, P, 18), { tone: 'mid', crease: 'none' }))
  out.push(S(k.cylinder(hx - 14, hy + 10, 3.1, 36.5, 2.4, P, 18), { tone: 'hi', crease: 'lo' }))

  // Feeder rail track extending toward Context Cylinder
  out.push(S(k.slabOf({ x: hx + 18, y: hy - 14, w: 14, d: 16, r: 1.6 }, 0, 5, P, 3, 0.4), { tone: 'mid' }))
  out.push(L(k.lineOnTop([hx + 20, hy - 6], [hx + 30, hy - 6], 5, P), { tone: 'lo' }))

  return out.join('')
}

function buildHopperShuttle() {
  const [hx, hy] = HOPPER
  const plan = { x: hx + 17, y: hy - 11, w: 10, d: 10, r: 1.4 }
  return [
    S(k.slabOf(plan, 5.2, 6.2, P, 3, 0.4), { tone: 'hi', lit: true }),
    S(k.cylinder(hx + 22, hy - 6, 2.4, 11.4, 2.8, P, 18), { tone: 'hi', lit: true }),
    L(k.knurl(hx + 22, hy - 6, 2.4, 11.4, 14.2, 14, P), { tone: 'lo' }),
  ].join('')
}

// ── Assembly 2: Context Window Cylinder & Compactor Piston (context) ───────────
function buildContextBack() {
  const [cx, cy] = CTX
  const out = []

  // Base flange + bolts
  out.push(S(k.cylinder(cx, cy, 21.2, 0, 4.5, P, 48, 0.6), { tone: 'mid' }))
  const bolts = []
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.3
    bolts.push(at([cx + Math.cos(a) * 19.2, cy + Math.sin(a) * 19.2, 4.5]))
  }
  out.push(D(bolts, { size: 0.45, tone: 'mid' }))

  // Rear guide rod (x = cx - 18.5, lower depth -> drawn before barrel)
  out.push(S(k.cylinder(cx - 18.5, cy, 3.2, 4.5, 2.5, P, 20), { tone: 'mid' }))
  out.push(S(k.cylinder(cx - 18.5, cy, 2.1, 7, CTX_YOKE_Z - 7, P, 20), { tone: 'mid', crease: 'none' }))

  // Main cylindrical pressure vessel
  out.push(S(k.cylinder(cx, cy, 17.4, 4.5, 35.5, P, 52, 0.6), { tone: 'hi', crease: 'lo' }))
  out.push(
    L([12, 20, 28, 36].map((z) => k.sideArc(cx, cy, 17.4, z, P, 30)).join(''), { tone: 'faint' })
  )

  // Machined front sight-gauge ruler ticks along viewer-facing wall
  const [vx, vy] = k.towardViewer(P)
  const gx = cx + vx * 17.6
  const gy = cy + vy * 17.6
  const tx = -vy
  const ty = vx
  out.push(L(k.segment([gx, gy, 8], [gx, gy, 37], P), { tone: 'mid' }))
  const tickSegs = []
  for (let i = 0; i <= 10; i++) {
    const z = 9 + i * 2.7
    const len = i % 5 === 0 ? 3.2 : 1.7
    tickSegs.push(
      k.segment([gx - tx * len, gy - ty * len, z], [gx + tx * len, gy + ty * len, z], P)
    )
  }
  out.push(L(tickSegs.join(''), { tone: 'lo' }))

  // Upper machined flange collar + bore opening
  out.push(S(k.cylinder(cx, cy, 18.8, 40, 3.6, P, 52, 0.6), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.ring(cx, cy, 14.5, 43.6, P, 40), { tone: 'mid' }))

  // Tiny engraved face code CTX on front flange apron
  out.push(
    k.faceTextSvg(k.topMatrix([cx, cy + 23.5], 0.3, P, 'x'), 'CTX', {
      size: 3.1,
      tone: 'mid',
      anchor: 'middle',
    })
  )

  return out.join('')
}

function buildContextLevelPlunger() {
  // Built at 0% (base z = 11), translated upward by 0..24 world Z units via translateAlong
  const [cx, cy] = CTX
  const [vx, vy] = k.towardViewer(P)
  const gx = cx + vx * 18.4
  const gy = cy + vy * 18.4
  return [
    S(k.cylinder(cx, cy, 15.6, 10, 3.4, P, 44, 0.4), { tone: 'hi', lit: true }),
    L(k.sideArc(cx, cy, 17.7, 11.7, P, 26), { tone: 'lit' }),
    S(k.cylinder(gx, gy, 2.1, 10.3, 2.8, P, 16), { tone: 'hi', lit: true }),
  ].join('')
}

function buildCompactorPiston() {
  // Built at retracted top rest (head z = 49..54, ram rod z = 54..66), translated downward on compacting
  const [cx, cy] = CTX
  return [
    S(k.cylinder(cx, cy, 12.6, 48.5, 4.8, P, 40, 0.5), { tone: 'hi', lit: true }),
    L(k.ring(cx, cy, 9.5, 53.3, P, 32), { tone: 'lo' }),
    S(k.cylinder(cx, cy, 2.2, 53.3, CTX_YOKE_Z - 53.3 + 2, P, 18), { tone: 'mid', crease: 'none' }),
  ].join('')
}

function buildContextFrontGantry() {
  const [cx, cy] = CTX
  const out = []
  // Front guide rod (x = cx + 18.5, higher depth -> drawn after barrel & piston)
  out.push(S(k.cylinder(cx + 18.5, cy, 3.2, 4.5, 2.5, P, 20), { tone: 'mid' }))
  out.push(S(k.cylinder(cx + 18.5, cy, 2.1, 7, CTX_YOKE_Z - 7, P, 20), { tone: 'mid', crease: 'none' }))
  // Overhead gantry yoke spanning both guide rods
  out.push(
    S(
      k.slabOf({ x: cx - 22.5, y: cy - 4.2, w: 45, d: 8.4, r: 2.2 }, CTX_YOKE_Z, 5.2, P, 4, 0.5),
      { tone: 'mid' }
    )
  )
  out.push(
    D([at([cx - 18.5, cy, CTX_YOKE_Z + 5.2]), at([cx + 18.5, cy, CTX_YOKE_Z + 5.2])], { size: 0.48 })
  )
  // Top actuator cap cylinder
  out.push(S(k.cylinder(cx, cy, 5.2, CTX_YOKE_Z + 5.2, 4.4, P, 28, 0.4), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.knurl(cx, cy, 5.2, CTX_YOKE_Z + 5.2, CTX_YOKE_Z + 9.6, 22, P), { tone: 'lo' }))
  return out.join('')
}

// ── Assembly 3: LLM Inference Core (core) ──────────────────────────────────────
function buildCoreStatic() {
  const [mx, my] = CORE
  const out = []

  // Heavy square machined plinth with bevel & corner screws
  const plinth = { x: mx - 24, y: my - 24, w: 48, d: 48, r: 6 }
  out.push(S(k.slabOf(plinth, 0, 4.2, P, 6, 0.6), { tone: 'mid' }))
  out.push(D(k.corners(plinth, 4.5).map(([x, y]) => at([x, y, 4.2])), { size: 0.48 }))

  // Flanged lower ring + 8 bolts
  out.push(S(k.cylinder(mx, my, 22.2, 4.2, 4.0, P, 52, 0.6), { tone: 'mid' }))
  const flangeBolts = []
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.2
    flangeBolts.push(at([mx + Math.cos(a) * 20.1, my + Math.sin(a) * 20.1, 8.2]))
  }
  out.push(D(flangeBolts, { size: 0.45, tone: 'mid' }))

  // Turned cylindrical reactor drum with cooling knurl
  out.push(S(k.cylinder(mx, my, 18.6, 8.2, 29.0, P, 56, 0.6), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.knurl(mx, my, 18.6, 10.5, 34.8, 48, P, 0.35), { tone: 'lo' }))
  out.push(L([10.5, 34.8].map((z) => k.sideArc(mx, my, 18.6, z, P, 34)).join(''), { tone: 'faint' }))

  // Beveled upper crown ring
  out.push(S(k.cylinder(mx, my, 20.2, 37.2, 4.8, P, 56, 0.8), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.ring(mx, my, 16.2, CORE_TOP, P, 48), { tone: 'lo' }))
  out.push(L(k.ring(mx, my, 12.2, CORE_TOP, P, 40), { tone: 'faint' }))

  // Center turret spindle cap
  out.push(S(k.cylinder(mx, my, 2.6, CORE_TOP, 2.2, P, 20), { tone: 'mid' }))

  // Side-mounted precision Utilization / TTFT Mini Dial Gauge on cantilever bracket
  const [dx, dy] = DIAL_POS
  // Cantilever support post & collar from Core shoulder
  out.push(S(k.cylinder(dx, dy, 2.3, 24, DIAL_Z - 24, P, 18), { tone: 'mid', crease: 'none' }))
  out.push(
    S(
      k.slabOf({ x: mx + 12, y: my - 24, w: 14, d: 5.5, r: 1.4 }, 25, 3.6, P, 3, 0.35),
      { tone: 'mid' }
    )
  )
  // Dial puck bezel
  out.push(S(k.cylinder(dx, dy, DIAL_R, DIAL_Z, DIAL_H, P, 48, 0.6), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.knurl(dx, dy, DIAL_R, DIAL_TOP - 2.4, DIAL_TOP, 48, P, 0.25), { tone: 'lo' }))
  out.push(L(k.ring(dx, dy, DIAL_R - 1.8, DIAL_TOP, P, 44), { tone: 'lo' }))
  const dTicks = k.radialTicks(dx, dy, DIAL_R - 2.3, 36, 6, DIAL_TOP, [1.0, 2.2], P)
  out.push(L(dTicks.minor, { tone: 'lo' }), L(dTicks.major, { tone: 'mid' }))
  out.push(L(k.ring(dx, dy, 1.3, DIAL_TOP, P, 14), { tone: 'mid' }))

  // Tiny engraved face code LLM on front plinth
  out.push(
    k.faceTextSvg(k.topMatrix([mx, my + 20.5], 4.2, P, 'x'), 'LLM', {
      size: 3.2,
      tone: 'mid',
      anchor: 'middle',
    })
  )

  return out.join('')
}

const coreDotsPts = k.dotGrid(CORE[0] - 6.6, CORE[1] - 6.6, 4, 4, 4.4, CORE_TOP, P)
const coreDotsStaticHtml = D(coreDotsPts, { size: 0.72, tone: 'mid', pulse: false })
const coreDotsPulseHtml = D(coreDotsPts, { size: 0.78, tone: 'hi', pulse: true })

function coreTurretPointerAt(rad) {
  const [mx, my] = CORE
  return k.lineOnTop(
    [mx - Math.cos(rad) * 3.2, my - Math.sin(rad) * 3.2],
    [mx + Math.cos(rad) * 14.5, my + Math.sin(rad) * 14.5],
    CORE_TOP + 2.3,
    P
  )
}

function coreDialNeedleAt(pct) {
  const clamped = clamp(pct, 0, 100)
  const angle = (-0.75 + (clamped / 100) * 1.5) * Math.PI
  const [dx, dy] = DIAL_POS
  return k.lineOnTop(
    [dx - Math.sin(angle) * 2.2, dy + Math.cos(angle) * 2.2],
    [dx + Math.sin(angle) * (DIAL_R - 3.0), dy - Math.cos(angle) * (DIAL_R - 3.0)],
    DIAL_TOP + 0.25,
    P
  )
}

// ── Assembly 4: Tool Router Manifold & 4 Stations (router) ─────────────────────
function buildRouterHub() {
  const [rx, ry] = ROUTER
  const out = []
  out.push(S(k.cylinder(rx, ry, 14.6, 0, 4.0, P, 40, 0.5), { tone: 'mid' }))
  out.push(S(k.cylinder(rx, ry, 11.4, 4.0, 14.0, P, 40, 0.5), { tone: 'hi', crease: 'lo' }))
  out.push(L([8.5, 13.5].map((z) => k.sideArc(rx, ry, 11.4, z, P, 24)).join(''), { tone: 'faint' }))
  // Knurled indexing turret crown
  out.push(S(k.cylinder(rx, ry, 12.2, 18.0, 5.0, P, 44, 0.5), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.knurl(rx, ry, 12.2, 18.2, 22.8, 36, P, 0.25), { tone: 'lo' }))
  out.push(L(k.ring(rx, ry, 9.2, ROUTER_TOP, P, 36), { tone: 'lo' }))
  const ticks = k.radialTicks(rx, ry, 8.8, 16, 4, ROUTER_TOP, [0.9, 1.8], P)
  out.push(L(ticks.minor, { tone: 'lo' }), L(ticks.major, { tone: 'mid' }))
  out.push(S(k.cylinder(rx, ry, 2.2, ROUTER_TOP, 2.0, P, 18), { tone: 'mid' }))
  return out.join('')
}

function routerArmAt(rad) {
  const [rx, ry] = ROUTER
  return k.lineOnTop(
    [rx - Math.cos(rad) * 2.5, ry - Math.sin(rad) * 2.5],
    [rx + Math.cos(rad) * 10.2, ry + Math.sin(rad) * 10.2],
    ROUTER_TOP + 2.1,
    P
  )
}

function buildToolStation(id) {
  const [tx, ty] = TOOLS[id]
  const out = []
  if (id === 'search') {
    // WEB: Tall scanner mast with collector dish ring
    const base = { x: tx - 12, y: ty - 10, w: 24, d: 20, r: 2.5 }
    out.push(S(k.slabOf(base, 0, 9, P, 4, 0.5), { tone: 'mid' }))
    out.push(D(k.corners(base, 3).map(([x, y]) => at([x, y, 9])), { size: 0.4 }))
    out.push(S(k.cylinder(tx, ty - 1, 4.2, 9, 3, P, 22), { tone: 'mid' }))
    out.push(S(k.cylinder(tx, ty - 1, 2.1, 12, 22, P, 20), { tone: 'mid', crease: 'none' }))
    out.push(L([19, 26].map((z) => k.sideArc(tx, ty - 1, 2.1, z, P, 12)).join(''), { tone: 'faint' }))
    // Collector dish ring + feed horn
    out.push(S(k.cylinder(tx, ty - 1, 8.2, 34, 3.2, P, 36, 0.5), { tone: 'hi', crease: 'lo' }))
    out.push(L(k.ring(tx, ty - 1, 5.4, 37.2, P, 28), { tone: 'lo' }))
    out.push(S(k.cylinder(tx, ty - 1, 2.0, 37.2, 4.2, P, 16), { tone: 'hi', crease: 'none' }))
    out.push(
      k.faceTextSvg(k.topMatrix([tx, ty + 6.8], 9, P, 'x'), 'WEB', {
        size: 2.8,
        tone: 'mid',
        anchor: 'middle',
      })
    )
  } else if (id === 'file') {
    // FS: Dual-slot file cartridge dock
    const base = { x: tx - 12, y: ty - 11, w: 24, d: 22, r: 2.5 }
    out.push(S(k.slabOf(base, 0, 9.5, P, 4, 0.5), { tone: 'mid' }))
    // Dual parallel cartridge slots
    out.push(S(k.slabOf({ x: tx - 9, y: ty - 7.5, w: 18, d: 5.5, r: 1.2 }, 9.5, 11.5, P, 3, 0.35), { tone: 'hi', crease: 'lo' }))
    out.push(S(k.slabOf({ x: tx - 9, y: ty + 0.5, w: 18, d: 5.5, r: 1.2 }, 9.5, 9.5, P, 3, 0.35), { tone: 'hi', crease: 'lo' }))
    out.push(L(k.lineOnTop([tx - 6.5, ty - 4.8], [tx + 6.5, ty - 4.8], 21, P), { tone: 'lo' }))
    out.push(L(k.lineOnTop([tx - 6.5, ty + 3.2], [tx + 6.5, ty + 3.2], 19, P), { tone: 'lo' }))
    out.push(
      k.faceTextSvg(k.topMatrix([tx, ty + 8.6], 9.5, P, 'x'), 'FS', {
        size: 2.8,
        tone: 'mid',
        anchor: 'middle',
      })
    )
  } else if (id === 'shell') {
    // SH: Terminal anvil & punch block
    const base = { x: tx - 13, y: ty - 11, w: 26, d: 22, r: 2.5 }
    out.push(S(k.slabOf(base, 0, 9.5, P, 4, 0.5), { tone: 'mid' }))
    out.push(S(k.slabOf({ x: tx - 9, y: ty - 7, w: 18, d: 14, r: 1.8 }, 9.5, 6.5, P, 4, 0.4), { tone: 'hi', crease: 'lo' }))
    out.push(S(k.cylinder(tx + 2, ty - 1, 4.4, 16, 7.2, P, 26, 0.4), { tone: 'hi', crease: 'lo' }))
    out.push(L(k.knurl(tx + 2, ty - 1, 4.4, 17, 22, 20, P), { tone: 'lo' }))
    out.push(D(k.corners(base, 3).map(([x, y]) => at([x, y, 9.5])), { size: 0.4 }))
    out.push(
      k.faceTextSvg(k.topMatrix([tx - 3, ty + 8.2], 9.5, P, 'x'), 'SH', {
        size: 2.8,
        tone: 'mid',
        anchor: 'middle',
      })
    )
  } else if (id === 'subagent') {
    // SWM: Twin parallel Worker Pods (both illuminate during Swarm fan-out)
    const base = { x: tx - 18, y: ty - 11, w: 36, d: 22, r: 3 }
    out.push(S(k.slabOf(base, 0, 8, P, 5, 0.5), { tone: 'mid' }))
    out.push(D(k.corners(base, 3.2).map(([x, y]) => at([x, y, 8])), { size: 0.42 }))
    for (const dx of [-9, 9]) {
      out.push(S(k.cylinder(tx + dx, ty - 1, 6.6, 8, 2.5, P, 28), { tone: 'mid' }))
      out.push(S(k.cylinder(tx + dx, ty - 1, 5.6, 10.5, 13.5, P, 32, 0.45), { tone: 'hi', crease: 'lo' }))
      out.push(L(k.sideArc(tx + dx, ty - 1, 5.6, 17, P, 18), { tone: 'faint' }))
      out.push(L(k.ring(tx + dx, ty - 1, 3.6, 24, P, 20), { tone: 'lo' }))
    }
    out.push(
      k.faceTextSvg(k.topMatrix([tx, ty + 8.0], 8, P, 'x'), 'SWM', {
        size: 2.8,
        tone: 'mid',
        anchor: 'middle',
      })
    )
  }
  return out.join('')
}

const swarmPodDotsPts = [
  ...k.dotGrid(TOOLS.subagent[0] - 11, TOOLS.subagent[1] - 3, 2, 2, 4, 24, P),
  ...k.dotGrid(TOOLS.subagent[0] + 7, TOOLS.subagent[1] - 3, 2, 2, 4, 24, P),
]
const swarmDotsStaticHtml = D(swarmPodDotsPts, { size: 0.6, tone: 'mid', pulse: false })
const swarmDotsPulseHtml = D(swarmPodDotsPts, { size: 0.72, tone: 'hi', pulse: true })

// ── Assembly 5: Guardrail Valve & Verifier Gate (guardrail) ────────────────────
function buildGuardrailBack() {
  const [gx, gy] = GUARD
  const out = []

  // Main Verifier inspection platen
  const platen = { x: gx - 20, y: gy - 14, w: 40, d: 28, r: 3 }
  out.push(S(k.slabOf(platen, 0, 9, P, 5, 0.6), { tone: 'mid' }))
  out.push(S(k.slabOf({ x: gx - 13, y: gy - 10, w: 26, d: 20, r: 2 }, 9, 2.2, P, 4, 0.3), { tone: 'hi', crease: 'lo' }))
  out.push(D(k.corners(platen, 3.5).map(([x, y]) => at([x, y, 9])), { size: 0.45 }))

  // Output delivery chute extending toward front edge
  const chute = { x: gx - 10, y: gy + 14, w: 20, d: 18, r: 2 }
  out.push(S(k.slabOf(chute, 0, 6.2, P, 4, 0.45), { tone: 'mid' }))
  out.push(L(k.planOutline(k.insetPlan(chute, 2.4), 6.2, P, 3), { tone: 'faint' }))

  // Engraved tiny face code GATE on front apron beside chute
  out.push(
    k.faceTextSvg(k.topMatrix([gx - 17.5, gy + 21], 0.3, P, 'x'), 'GATE', {
      size: 2.9,
      tone: 'mid',
      anchor: 'middle',
    })
  )

  // Rear-left gantry pillar (gx - 16, gy -> lower depth, drawn before blade & coil)
  out.push(S(k.cylinder(gx - 16, gy, 3.8, 9, 2.8, P, 22), { tone: 'mid' }))
  out.push(S(k.cylinder(gx - 16, gy, 2.4, 11.8, GUARD_BRIDGE_Z - 11.8, P, 22), { tone: 'mid', crease: 'none' }))

  const outChutePathD = k.onTop(
    [
      [gx, gy - 4],
      [gx, gy + 30],
    ],
    6.8,
    P,
    false
  )
  return { html: out.join(''), outChutePathD }
}

function buildGuardrailBlade() {
  // Built at open/lifted rest (blade z = 23..28.5, rod z = 28.5..40)
  const [gx, gy] = GUARD
  return [
    S(k.cylinder(gx, gy, 1.6, 28.5, GUARD_BRIDGE_Z - 28.5 + 1.5, P, 16), { tone: 'mid', crease: 'none' }),
    S(
      k.slabOf({ x: gx - 12.5, y: gy - 3.6, w: 25, d: 7.2, r: 1.3 }, 23, 5.5, P, 3, 0.45),
      { tone: 'hi', lit: true }
    ),
    L(k.planOutline({ x: gx - 10, y: gy - 2, w: 20, d: 4, r: 0.8 }, 28.5, P, 2), { tone: 'faint' }),
  ].join('')
}

function buildGuardrailFront() {
  const [gx, gy] = GUARD
  const out = []
  // Front-right gantry pillar (gx + 16, gy -> higher depth, drawn after blade & coil)
  out.push(S(k.cylinder(gx + 16, gy, 3.8, 9, 2.8, P, 22), { tone: 'mid' }))
  out.push(S(k.cylinder(gx + 16, gy, 2.4, 11.8, GUARD_BRIDGE_Z - 11.8, P, 22), { tone: 'mid', crease: 'none' }))
  // Overhead gantry crossbeam
  out.push(
    S(
      k.slabOf({ x: gx - 20, y: gy - 4.2, w: 40, d: 8.4, r: 2 }, GUARD_BRIDGE_Z, 5.0, P, 4, 0.5),
      { tone: 'mid' }
    )
  )
  out.push(D([at([gx - 16, gy, GUARD_BRIDGE_Z + 5]), at([gx + 16, gy, GUARD_BRIDGE_Z + 5])], { size: 0.45 }))
  // Top valve spring cap
  out.push(S(k.cylinder(gx, gy, 4.6, GUARD_BRIDGE_Z + 5, 4.2, P, 24, 0.4), { tone: 'hi', crease: 'lo' }))
  return out.join('')
}

// ── Precomputed Static HTML & Pipes ────────────────────────────────────────────
const basePlateHtml = buildBasePlate()
const retryTrack = buildRetryTrack()

const hopperStaticHtml = buildHopperStatic()
const hopperShuttleHtml = buildHopperShuttle()

const ctxBackHtml = buildContextBack()
const ctxLevelPlungerHtml = buildContextLevelPlunger()
const compactorPistonHtml = buildCompactorPiston()
const ctxFrontGantryHtml = buildContextFrontGantry()

const coreStaticHtml = buildCoreStatic()

const routerHubHtml = buildRouterHub()
const routerHitAreaD = k.planOutline({ x: 53, y: -74, w: 71, d: 128, r: 8 }, 0, P, 6)
const toolStationHtmls = {
  search: buildToolStation('search'),
  file: buildToolStation('file'),
  shell: buildToolStation('shell'),
  subagent: buildToolStation('subagent'),
}

const guardrailBack = buildGuardrailBack()
const guardrailBladeHtml = buildGuardrailBlade()
const guardrailFrontHtml = buildGuardrailFront()

// Filleted 3D Pipe Network
const pipeIngressToCtx = buildFilletedPipe(
  [
    [-78, -24, 12],
    [-66, -34, 12],
    [-66, -56, 16],
    [-55, -56, 16],
  ],
  1.8,
  3.5
)

const pipeCtxToCore = buildFilletedPipe(
  [
    [-38, -42, 16],
    [-38, -24, 16],
    [-16, -24, 16],
    [-10, -14, 16],
  ],
  2.0,
  4.0
)

const pipeCoreToRouter = buildFilletedPipe(
  [
    [18, -4, 16],
    [38, -4, 16],
    [46, -6, 14],
    [57, -6, 14],
  ],
  1.9,
  3.2
)

const pipeCoreToGuardrail = buildFilletedPipe(
  [
    [-4, 18, 16],
    [-4, 34, 16],
    [-14, 34, 14],
    [-14, 46, 12],
  ],
  1.9,
  3.5
)

const pipeToolToCtx = buildFilletedPipe(
  [
    [68, -16, 14],
    [46, -34, 14],
    [46, -84, 14],
    [-38, -84, 14],
    [-38, -74, 16],
  ],
  1.65,
  4.2
)

const toolPipes = {
  search: buildFilletedPipe(
    [
      [68, -16, 11],
      [68, -38, 11],
      [64, -46, 10],
      [64, -55, 10],
    ],
    1.5,
    3.0
  ),
  file: buildFilletedPipe(
    [
      [78, -11, 11],
      [92, -20, 11],
      [104, -20, 10],
      [104, -33, 10],
    ],
    1.5,
    3.2
  ),
  shell: buildFilletedPipe(
    [
      [79, -4, 11],
      [90, -2, 11],
      [98, -2, 10],
    ],
    1.5,
    2.8
  ),
  subagent: buildFilletedPipe(
    [
      [73, 4, 11],
      [84, 18, 11],
      [88, 22, 10],
      [88, 32, 10],
    ],
    1.5,
    2.4
  ),
}

// ── Reactive Derived State ─────────────────────────────────────────────────────
const PART_ORDER = ['hopper', 'context', 'core', 'router', 'guardrail']

const PART_META = {
  hopper: { num: '01', short: '料斗', code: 'SYS', name: '输入料斗 & Prompt 拼装台' },
  context: { num: '02', short: '气缸', code: 'CTX', name: '上下文气缸 & 压缩活塞' },
  core: { num: '03', short: '反应炉', code: 'LLM', name: 'LLM 推理反应炉' },
  router: { num: '04', short: '路由', code: 'TOOL', name: '工具路由转盘 & 4 工具工位' },
  guardrail: { num: '05', short: '护栏', code: 'GATE', name: '护栏闸门 & 校验器' },
}

const TOOL_ANGLES = {
  search: Math.atan2(TOOLS.search[1] - ROUTER[1], TOOLS.search[0] - ROUTER[0]),
  file: Math.atan2(TOOLS.file[1] - ROUTER[1], TOOLS.file[0] - ROUTER[0]),
  shell: Math.atan2(TOOLS.shell[1] - ROUTER[1], TOOLS.shell[0] - ROUTER[0]),
  subagent: Math.atan2(TOOLS.subagent[1] - ROUTER[1], TOOLS.subagent[0] - ROUTER[0]),
}

const hoveredPart = ref(null)

const tokensObj = computed(() => props.step?.tokens || {})
const activeToolsList = computed(() =>
  Array.isArray(props.step?.activeTools) ? props.step.activeTools : []
)

const isToolActive = (id) => activeToolsList.value.includes(id)

const isContextAlert = computed(
  () => (props.step?.contextPct ?? 0) >= 92 || props.step?.faultTriggered === 'contextOverflow'
)

const isContextWarnBar = computed(
  () => (props.step?.contextPct ?? 0) >= 90 || props.step?.faultTriggered === 'contextOverflow'
)

const isGuardrailAlert = computed(() => {
  const gs = props.step?.guardrailState
  return (
    gs === 'blocked' ||
    gs === 'rejected' ||
    gs === 'fault' ||
    Boolean(props.step?.requiresApproval)
  )
})

const isCoreAlert = computed(
  () => props.step?.coreState === 'blocked' || props.step?.faultTriggered === 'modelTimeout'
)

const isCorePulsing = computed(() => {
  const cs = props.step?.coreState
  return cs === 'reasoning' || cs === 'streaming' || cs === 'fanout'
})

const isStageAlert = computed(
  () => isGuardrailAlert.value || isContextAlert.value || isCoreAlert.value
)

const isPartActive = (id) => props.step?.activePart === id
const isPartSelected = (id) => props.selectedPart === id
const isPartAlert = (id) => {
  if (id === 'context') return isContextAlert.value
  if (id === 'guardrail') return isGuardrailAlert.value
  if (id === 'core') return isCoreAlert.value
  return false
}

const inspectedPartId = computed(
  () => hoveredPart.value || props.selectedPart || props.step?.activePart || 'core'
)

const inspectedPartMeta = computed(() => PART_META[inspectedPartId.value] || PART_META.core)

const partLiveStatus = computed(() => {
  const s = props.step || {}
  const id = inspectedPartId.value
  if (id === 'hopper') {
    const sys = formatTokens(tokensObj.value.system ?? 0)
    const tools = formatTokens(tokensObj.value.tools ?? 0)
    return `System ${sys} + Tools ${tools} 装填${
      s.stage === 'ingress' || s.stage === 'prompt_assemble' ? ' · 送料中' : ' · 就绪'
    }`
  }
  if (id === 'context') {
    if (isContextAlert.value) return `窗口水位 ${s.contextPct ?? 0}% · 触及上限告警`
    if (s.compacting) return `活塞下压压缩中 · 当前水位 ${s.contextPct ?? 0}%`
    return `窗口水位 ${s.contextPct ?? 0}% (${formatTokens(s.contextTokens ?? 0)} / ${formatTokens(
      s.contextBudget ?? 0
    )})`
  }
  if (id === 'core') {
    const map = {
      idle: '待命空转',
      reasoning: '深度推理脉冲中',
      streaming: '流式输出 Token',
      fanout: 'Swarm 并行扇出调度',
      blocked: '熔断挂起',
    }
    return `${map[s.coreState] || '就绪'} · TTFT ${s.ttftMs ?? 0}ms`
  }
  if (id === 'router') {
    if (!activeToolsList.value.length) return '转盘待命 · 4 通道空闲'
    const labelMap = { shell: 'SH 终端', file: 'FS 文件', search: 'WEB 检索', subagent: 'SWM 子智能体' }
    return `活跃工位：${activeToolsList.value.map((t) => labelMap[t] || t).join(' + ')}`
  }
  const gMap = {
    open: '闸门常开通行',
    checking: '校验器半落核验中',
    passed: '校验绿灯放行',
    blocked: '护栏落锁拦截',
    rejected: '校验打回重试',
    fault: '故障熔断落锁',
  }
  return s.requiresApproval ? '高危操作 · 等待人工审批落锁' : gMap[s.guardrailState] || '就绪'
})

const modelBenchTitle = computed(() => {
  const tier = props.config?.modelTier
  if (tier === 'fast') return 'FAST-8B · INFERENCE BENCH'
  if (tier === 'deep') return 'REASON-MAX · INFERENCE BENCH'
  if (tier === 'balanced') return 'SONNET-PRO · INFERENCE BENCH'
  return props.config?.model || 'HARNESS INFERENCE BENCH'
})

const liveReadoutText = computed(() => {
  const s = props.step || {}
  const gateTag = isGuardrailAlert.value
    ? 'GATE LOCKED'
    : s.guardrailState === 'checking'
      ? 'CHECKING'
      : s.guardrailState === 'passed'
        ? 'PASS'
        : 'OPEN'
  return `T${s.turn ?? 1} · CALL ${s.modelCallsTotal ?? 0} · CTX ${s.contextPct ?? 0}% · ${gateTag}`
})

// Token distribution percentages
const tokenMix = computed(() => {
  const t = tokensObj.value
  const input = Math.max(0, Number(t.totalInput ?? 0))
  const reasoning = Math.max(0, Number(t.totalReasoning ?? 0))
  const output = Math.max(0, Number(t.totalOutput ?? 0))
  const total = input + reasoning + output
  if (total <= 0) {
    return { input: 0, reasoning: 0, output: 0, inputPct: 34, reasoningPct: 33, outputPct: 33 }
  }
  return {
    input,
    reasoning,
    output,
    inputPct: (input / total) * 100,
    reasoningPct: (reasoning / total) * 100,
    outputPct: (output / total) * 100,
  }
})

function formatTokens(n) {
  const val = Number(n)
  if (!Number.isFinite(val)) return '0'
  if (val >= 1000000) return `${(val / 1000000).toFixed(2)}M`
  if (val >= 1000) return `${(val / 1000).toFixed(1)}k`
  return String(Math.round(val))
}

function formatCost(c) {
  const val = Number(c)
  if (!Number.isFinite(val) || val <= 0) return '$0.000'
  if (val < 0.01) return `$${val.toFixed(4)}`
  return `$${val.toFixed(3)}`
}

// ── Spring Physics Loop & SVG DOM Handles ──────────────────────────────────────
const stageRef = ref(null)
const hopperShuttleRef = ref(null)
const ctxLevelRef = ref(null)
const compactorPistonRef = ref(null)
const compactorCoilBackRef = ref(null)
const compactorCoilFrontRef = ref(null)
const coreTurretRef = ref(null)
const coreDialNeedleRef = ref(null)
const routerArmRef = ref(null)
const gateBladeRef = ref(null)
const gateCoilBackRef = ref(null)
const gateCoilFrontRef = ref(null)

function computeTargets() {
  const s = props.step || {}
  const t = tokensObj.value
  const tools = activeToolsList.value

  // 1. Hopper feeder shuttle slides toward Context during ingress/assembly
  const hopperFeed =
    s.stage === 'ingress' ||
    s.stage === 'prompt_assemble' ||
    s.stage === 'context_pack' ||
    s.pipeFlow === 'ingress_to_ctx'
      ? 1
      : 0

  // 2. Context plunger level (0..100% -> 0..24 world Z units)
  const ctxZ = (clamp(Number(s.contextPct ?? 0), 0, 100) / 100) * 24

  // 3. Compactor piston plunge
  const compDrop = s.compacting ? 17.5 : 0

  // 4. Core phase turret angle
  const turnBias = ((Number(s.turn ?? 1) - 1) % 4) * 0.16
  let turret = -1.05
  if (s.coreState === 'reasoning') turret = -0.15 + turnBias
  else if (s.coreState === 'streaming') turret = 0.72 + turnBias
  else if (s.coreState === 'fanout') turret = 1.48
  else if (s.coreState === 'blocked') turret = -2.25

  // 5. Core side dial gauge (Utilization / TTFT load 0..100)
  let dial = 12
  if (s.coreState === 'blocked') dial = 94
  else if (s.coreState === 'fanout') dial = 88
  else if (s.coreState === 'reasoning') {
    dial = clamp(50 + Number(t.reasoningThisCall ?? 0) / 45 + Number(s.ttftMs ?? 0) / 45, 52, 92)
  } else if (s.coreState === 'streaming') {
    dial = clamp(38 + Number(t.outputThisCall ?? 0) / 28, 40, 78)
  } else if (s.activePart === 'core') {
    dial = 32
  }

  // 6. Router rotary diverter arm pointing toward active tool channel
  let routerAngle = -2.65
  if (tools.length === 1 && TOOL_ANGLES[tools[0]] !== undefined) {
    routerAngle = TOOL_ANGLES[tools[0]]
  } else if (tools.length > 1) {
    // Point toward subagent/fanout midpoint
    const sum = tools.reduce((acc, id) => acc + (TOOL_ANGLES[id] ?? 0), 0)
    routerAngle = sum / tools.length
  } else if (s.pipeFlow === 'core_to_router') {
    routerAngle = -2.95
  }

  // 7. Guardrail guillotine blade drop
  let gateDrop = 0
  if (isGuardrailAlert.value) gateDrop = 13.0
  else if (s.guardrailState === 'checking') gateDrop = 6.2

  return { hopperFeed, ctxZ, compDrop, turret, dial, routerAngle, gateDrop }
}

const initT = computeTargets()
const phys = {
  hopperFeed: { x: initT.hopperFeed, v: 0 },
  ctxZ: { x: initT.ctxZ, v: 0 },
  compDrop: { x: initT.compDrop, v: 0 },
  turret: { x: initT.turret, v: 0 },
  dial: { x: initT.dial, v: 0 },
  routerAngle: { x: initT.routerAngle, v: 0 },
  gateDrop: { x: initT.gateDrop, v: 0 },
}

let rafId = 0
let lastTs = 0
let isVisible = true
let observer = null

function paintPhysics() {
  if (hopperShuttleRef.value) {
    const f = phys.hopperFeed.x
    hopperShuttleRef.value.setAttribute('transform', k.translateAlong(P, [f * 9, -f * 4, 0]))
  }
  if (ctxLevelRef.value) {
    ctxLevelRef.value.setAttribute('transform', k.translateAlong(P, [0, 0, phys.ctxZ.x]))
  }
  if (compactorPistonRef.value) {
    compactorPistonRef.value.setAttribute('transform', k.translateAlong(P, [0, 0, -phys.compDrop.x]))
  }
  if (compactorCoilBackRef.value && compactorCoilFrontRef.value) {
    const fromZ = Math.max(35, 53.3 - phys.compDrop.x)
    const c = verticalCoilPaths(CTX[0], CTX[1], fromZ, CTX_YOKE_Z, 4.4, 5)
    compactorCoilBackRef.value.setAttribute('d', c.back)
    compactorCoilFrontRef.value.setAttribute('d', c.front)
  }
  if (coreTurretRef.value) {
    coreTurretRef.value.setAttribute('d', coreTurretPointerAt(phys.turret.x))
  }
  if (coreDialNeedleRef.value) {
    coreDialNeedleRef.value.setAttribute('d', coreDialNeedleAt(phys.dial.x))
  }
  if (routerArmRef.value) {
    routerArmRef.value.setAttribute('d', routerArmAt(phys.routerAngle.x))
  }
  if (gateBladeRef.value) {
    gateBladeRef.value.setAttribute('transform', k.translateAlong(P, [0, 0, -phys.gateDrop.x]))
  }
  if (gateCoilBackRef.value && gateCoilFrontRef.value) {
    const fromZ = Math.max(15, 28.5 - phys.gateDrop.x)
    const c = verticalCoilPaths(GUARD[0], GUARD[1], fromZ, GUARD_BRIDGE_Z, 3.4, 5)
    gateCoilBackRef.value.setAttribute('d', c.back)
    gateCoilFrontRef.value.setAttribute('d', c.front)
  }
}

function tick(now) {
  const dt = lastTs ? Math.min((now - lastTs) / 1000, 1 / 30) : 1 / 60
  lastTs = now
  const calm = prefersReducedMotion()
  const t = computeTargets()

  const s1 = stepSpring(phys.hopperFeed, t.hopperFeed, dt, 220, 21, calm)
  const s2 = !settleSpring(phys.ctxZ, t.ctxZ, dt, 0.28, calm)
  const s3 = stepSpring(phys.compDrop, t.compDrop, dt, 380, 22, calm)
  const s4 = !settleSpring(phys.turret, t.turret, dt, 0.22, calm)
  const s5 = stepSpring(phys.dial, t.dial, dt, 240, 19, calm)
  const s6 = stepSpring(phys.routerAngle, t.routerAngle, dt, 250, 20, calm)
  const s7 = stepSpring(phys.gateDrop, t.gateDrop, dt, 440, 23, calm)

  paintPhysics()

  const settled = s1 && s2 && s3 && s4 && s5 && s6 && s7
  rafId = isVisible && !settled ? requestAnimationFrame(tick) : 0
}

function kick() {
  if (!rafId && isVisible) {
    lastTs = 0
    rafId = requestAnimationFrame(tick)
  }
}

watch(
  () => props.step,
  () => {
    kick()
  },
  { deep: true }
)

// ── Interaction & Keyboard Accessibility ───────────────────────────────────────
function selectPart(id) {
  emit('select-part', id)
}

function onKeyDown(e) {
  if (e.key >= '1' && e.key <= '5') {
    e.preventDefault()
    selectPart(PART_ORDER[Number(e.key) - 1])
    return
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    const current = props.selectedPart || props.step?.activePart || PART_ORDER[0]
    const idx = Math.max(0, PART_ORDER.indexOf(current))
    const delta = e.key === 'ArrowRight' ? 1 : -1
    const next = PART_ORDER[(idx + delta + PART_ORDER.length) % PART_ORDER.length]
    selectPart(next)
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
  <div class="iso mca-root" data-theme="light">
    <div class="iso-plate iso-plate--embedded mca-plate">
      <div class="iso-plate-corners" aria-hidden="true">
        <span class="iso-plate-corner" data-corner="fig">FIG 05 · MODEL CALL ANATOMY</span>
        <span class="iso-plate-corner" data-corner="title">
          {{ modelBenchTitle }}
        </span>
        <span class="iso-plate-corner" data-corner="hint">CLICK PART · 1-5 / ←→ INSPECT</span>
        <span class="iso-plate-corner" data-corner="readout">{{ liveReadoutText }}</span>
      </div>

      <div
        ref="stageRef"
        class="iso-stage"
        tabindex="0"
        role="group"
        aria-label="Model Call 精密等轴测解剖机台：点击或使用 1-5 与左右方向键检视输入料斗、上下文气缸、LLM 推理反应炉、工具路由转盘与护栏闸门"
        @keydown="onKeyDown"
      >
        <svg
          class="iso-svg"
          :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
          :data-focus="hoveredPart !== null ? 'true' : 'false'"
          role="img"
          aria-label="Agent Harness 单次模型调用内部等轴测机械解剖图：包含输入料斗、上下文窗口气缸与压缩活塞、LLM 推理反应炉与负载表、工具路由转盘与四工位管道、护栏闸门与校验器"
        >
          <!-- 1. Heavy Machined Surface Plate, Feet, Ruler & Rear Stanchions (non-interactive) -->
          <g pointer-events="none" v-html="basePlateHtml"></g>

          <!-- 2. Rear Perimeter Tool Result Return Pipe (tool_to_ctx) -->
          <g pointer-events="none" v-html="pipeToolToCtx.html"></g>
          <path
            v-if="step.pipeFlow === 'tool_to_ctx'"
            :d="pipeToolToCtx.pathD"
            class="iso-line"
            pointer-events="none"
            data-tone="lit"
            data-flow
            data-emphasis="true"
          />

          <!-- 3. Recessed Front-Left Retry Feedback Track (retry_return) -->
          <g pointer-events="none" v-html="retryTrack.html"></g>
          <path
            :d="retryTrack.pathD"
            class="iso-line"
            pointer-events="none"
            :data-tone="step.pipeFlow === 'retry_return' ? 'red' : 'faint'"
            :data-flow="step.pipeFlow === 'retry_return' ? '' : null"
            :data-emphasis="step.pipeFlow === 'retry_return' ? 'true' : 'false'"
          />

          <!-- 4. Assembly 1 (Back-Left): Ingress Hopper & Schema Rack -->
          <g
            class="iso-station"
            data-part="hopper"
            :data-active="isPartActive('hopper') ? 'true' : 'false'"
            :data-selected="isPartSelected('hopper') ? 'true' : 'false'"
            :data-hover="hoveredPart === 'hopper' ? 'true' : 'false'"
            @mouseenter="hoveredPart = 'hopper'"
            @mouseleave="hoveredPart = null"
            @click="selectPart('hopper')"
          >
            <g v-html="hopperStaticHtml"></g>
            <g ref="hopperShuttleRef" v-html="hopperShuttleHtml"></g>
          </g>

          <!-- Feed Pipe: ingress_to_ctx -->
          <g pointer-events="none" v-html="pipeIngressToCtx.html"></g>
          <path
            v-if="step.pipeFlow === 'ingress_to_ctx'"
            :d="pipeIngressToCtx.pathD"
            class="iso-line"
            pointer-events="none"
            data-tone="lit"
            data-flow
            data-emphasis="true"
          />

          <!-- 5. Assembly 2 (Back-Center): Context Window Cylinder & Compactor Piston -->
          <g
            class="iso-station"
            data-part="context"
            :data-active="isPartActive('context') ? 'true' : 'false'"
            :data-selected="isPartSelected('context') ? 'true' : 'false'"
            :data-hover="hoveredPart === 'context' ? 'true' : 'false'"
            :data-alert="isContextAlert ? 'true' : 'false'"
            @mouseenter="hoveredPart = 'context'"
            @mouseleave="hoveredPart = null"
            @click="selectPart('context')"
          >
            <g v-html="ctxBackHtml"></g>
            <g ref="ctxLevelRef" v-html="ctxLevelPlungerHtml"></g>
            <path ref="compactorCoilBackRef" class="iso-line" data-tone="lo" />
            <g ref="compactorPistonRef" v-html="compactorPistonHtml"></g>
            <path
              ref="compactorCoilFrontRef"
              class="iso-line"
              :data-tone="isContextAlert ? 'red' : step.compacting ? 'lit' : 'mid'"
            />
            <g v-html="ctxFrontGantryHtml"></g>
          </g>

          <!-- Intake Manifold Pipe: ctx_to_core -->
          <g pointer-events="none" v-html="pipeCtxToCore.html"></g>
          <path
            v-if="step.pipeFlow === 'ctx_to_core'"
            :d="pipeCtxToCore.pathD"
            class="iso-line"
            pointer-events="none"
            data-tone="lit"
            data-flow
            data-emphasis="true"
          />

          <!-- 6. Assembly 3 (Center Hero): LLM Inference Core & Side Mini Dial Gauge -->
          <g
            class="iso-station"
            data-part="core"
            :data-active="isPartActive('core') ? 'true' : 'false'"
            :data-selected="isPartSelected('core') ? 'true' : 'false'"
            :data-hover="hoveredPart === 'core' ? 'true' : 'false'"
            :data-alert="isCoreAlert ? 'true' : 'false'"
            @mouseenter="hoveredPart = 'core'"
            @mouseleave="hoveredPart = null"
            @click="selectPart('core')"
          >
            <g v-html="coreStaticHtml"></g>
            <g v-html="isCorePulsing ? coreDotsPulseHtml : coreDotsStaticHtml"></g>
            <path
              ref="coreTurretRef"
              class="iso-line"
              :data-tone="isCoreAlert ? 'red' : 'lit'"
              data-free="start"
              style="stroke-width: 1.35"
            />
            <path
              ref="coreDialNeedleRef"
              class="iso-line"
              :data-tone="isCoreAlert || step.coreState === 'fanout' ? 'red' : 'lit'"
              data-free="start"
              style="stroke-width: 1.2"
            />
          </g>

          <!-- Discharge Pipes from Core: core_to_router & core_to_guardrail -->
          <g pointer-events="none" v-html="pipeCoreToRouter.html"></g>
          <path
            v-if="step.pipeFlow === 'core_to_router'"
            :d="pipeCoreToRouter.pathD"
            class="iso-line"
            pointer-events="none"
            data-tone="lit"
            data-flow
            data-emphasis="true"
          />

          <g pointer-events="none" v-html="pipeCoreToGuardrail.html"></g>
          <path
            v-if="step.pipeFlow === 'core_to_guardrail'"
            :d="pipeCoreToGuardrail.pathD"
            class="iso-line"
            pointer-events="none"
            :data-tone="isGuardrailAlert ? 'red' : 'lit'"
            data-flow
            data-emphasis="true"
          />

          <!-- 7. Assembly 5 (Front-Left): Guardrail Valve & Verifier Gate -->
          <g
            class="iso-station"
            data-part="guardrail"
            :data-active="isPartActive('guardrail') ? 'true' : 'false'"
            :data-selected="isPartSelected('guardrail') ? 'true' : 'false'"
            :data-hover="hoveredPart === 'guardrail' ? 'true' : 'false'"
            :data-alert="isGuardrailAlert ? 'true' : 'false'"
            @mouseenter="hoveredPart = 'guardrail'"
            @mouseleave="hoveredPart = null"
            @click="selectPart('guardrail')"
          >
            <g v-html="guardrailBack.html"></g>
            <path
              v-if="step.pipeFlow === 'guardrail_to_out'"
              :d="guardrailBack.outChutePathD"
              class="iso-line"
              data-tone="lit"
              data-flow
              data-emphasis="true"
            />
            <path ref="gateCoilBackRef" class="iso-line" data-tone="lo" />
            <g ref="gateBladeRef" v-html="guardrailBladeHtml"></g>
            <path
              ref="gateCoilFrontRef"
              class="iso-line"
              :data-tone="isGuardrailAlert ? 'red' : 'mid'"
            />
            <g v-html="guardrailFrontHtml"></g>
          </g>

          <!-- 8. Assembly 4 (Front-Right): Tool Router Manifold & 4 Tool Stations (strict back-to-front) -->
          <g
            class="iso-station"
            data-part="router"
            :data-active="isPartActive('router') ? 'true' : 'false'"
            :data-selected="isPartSelected('router') ? 'true' : 'false'"
            :data-hover="hoveredPart === 'router' ? 'true' : 'false'"
            @mouseenter="hoveredPart = 'router'"
            @mouseleave="hoveredPart = null"
            @click="selectPart('router')"
          >
            <!-- Continuous transparent manifold hit surface so clicking center between hub & docks selects router -->
            <path
              :d="routerHitAreaD"
              fill="transparent"
              stroke="none"
              pointer-events="all"
            />
            <!-- Station WEB (back-most tool dock) -->
            <g
              class="mca-tool-dock"
              :data-active="isToolActive('search') ? 'true' : 'false'"
              v-html="toolStationHtmls.search"
            ></g>
            <g v-html="toolPipes.search.html"></g>
            <path
              v-if="isToolActive('search')"
              :d="toolPipes.search.pathD"
              class="iso-line"
              data-tone="lit"
              data-flow
              data-emphasis="true"
            />

            <!-- Station FS -->
            <g
              class="mca-tool-dock"
              :data-active="isToolActive('file') ? 'true' : 'false'"
              v-html="toolStationHtmls.file"
            ></g>
            <g v-html="toolPipes.file.html"></g>
            <path
              v-if="isToolActive('file')"
              :d="toolPipes.file.pathD"
              class="iso-line"
              data-tone="lit"
              data-flow
              data-emphasis="true"
            />

            <!-- Central Rotary Indexing Distributor Hub + Diverter Arm -->
            <g v-html="routerHubHtml"></g>
            <path
              ref="routerArmRef"
              class="iso-line"
              data-tone="lit"
              data-free="start"
              style="stroke-width: 1.35"
            />

            <!-- Station SH -->
            <g v-html="toolPipes.shell.html"></g>
            <path
              v-if="isToolActive('shell')"
              :d="toolPipes.shell.pathD"
              class="iso-line"
              data-tone="lit"
              data-flow
              data-emphasis="true"
            />
            <g
              class="mca-tool-dock"
              :data-active="isToolActive('shell') ? 'true' : 'false'"
              v-html="toolStationHtmls.shell"
            ></g>

            <!-- Station SWM (Twin Parallel Worker Pods, front-most) -->
            <g v-html="toolPipes.subagent.html"></g>
            <path
              v-if="isToolActive('subagent')"
              :d="toolPipes.subagent.pathD"
              class="iso-line"
              data-tone="lit"
              data-flow
              data-emphasis="true"
            />
            <g
              class="mca-tool-dock"
              :data-active="isToolActive('subagent') ? 'true' : 'false'"
            >
              <g v-html="toolStationHtmls.subagent"></g>
              <g v-html="isToolActive('subagent') ? swarmDotsPulseHtml : swarmDotsStaticHtml"></g>
            </g>
          </g>
        </svg>
      </div>

      <!-- Synchronized Mechanical Part Ribbon Strip inside the plate -->
      <div class="mca-part-ribbon" aria-live="polite">
        <span class="mca-ribbon-code mono">{{ inspectedPartMeta.num }} · {{ inspectedPartMeta.code }}</span>
        <strong class="mca-ribbon-name">{{ inspectedPartMeta.name }}</strong>
        <span class="mca-ribbon-sep" aria-hidden="true">·</span>
        <span class="mca-ribbon-status" :class="{ 'is-alert': isPartAlert(inspectedPartId) }">
          {{ partLiveStatus }}
        </span>
        <span class="mca-ribbon-hint mono">点击检视 Payload ↵</span>
      </div>
    </div>

    <!-- Compact Engineering Telemetry Plate -->
    <div class="mca-telemetry" aria-label="模型调用实时遥测面板">
      <!-- Row 1: Stage & Calls -->
      <div class="mca-tele-row mca-stage-row">
        <div class="mca-stage-badge" :class="{ 'is-alert': isStageAlert }">
          <span class="mca-stage-dot" :class="{ 'is-pulsing': isPlaying }"></span>
          <span class="mca-stage-code mono">{{ step.stageCode || 'IDLE' }}</span>
          <span class="mca-stage-label">{{ step.stageLabel || '待命' }}</span>
        </div>
        <div class="mca-call-counters mono">
          <span class="mca-counter">
            <span class="mca-counter-k">Model Calls</span>
            <strong class="mca-counter-v">{{ step.modelCallsTotal ?? 0 }}</strong>
          </span>
          <span class="mca-counter">
            <span class="mca-counter-k">Tool Calls</span>
            <strong class="mca-counter-v">{{ step.toolCallsTotal ?? 0 }}</strong>
          </span>
          <span class="mca-counter">
            <span class="mca-counter-k">Turn</span>
            <strong class="mca-counter-v">#{{ step.turn ?? 1 }}</strong>
          </span>
        </div>
      </div>

      <!-- Row 2: Context Cylinder Gauge -->
      <div class="mca-tele-row mca-ctx-row">
        <div class="mca-ctx-head">
          <span class="mca-field-label mono">CTX CYLINDER</span>
          <div class="mca-ctx-numbers mono">
            <span class="mca-ctx-ratio" :class="{ 'is-alert': isContextWarnBar }">
              {{ formatTokens(step.contextTokens ?? 0) }} / {{ formatTokens(step.contextBudget ?? 0) }}
              ({{ step.contextPct ?? 0 }}%)
            </span>
            <span v-if="(step.compactedSavedTokens ?? 0) > 0" class="mca-compacted-chip">
              -{{ formatTokens(step.compactedSavedTokens) }} compacted
            </span>
          </div>
        </div>
        <div class="mca-progress-track" role="progressbar" :aria-valuenow="step.contextPct ?? 0" aria-valuemin="0" aria-valuemax="100">
          <div
            class="mca-progress-fill"
            :class="{ 'is-alert': isContextWarnBar }"
            :style="{ width: `${clamp(step.contextPct ?? 0, 0, 100)}%` }"
          ></div>
        </div>
      </div>

      <!-- Row 3: Token Distribution Mini-Bar & Latency/Cost -->
      <div class="mca-tele-row mca-token-row">
        <div class="mca-token-bar" aria-label="Token 构成比例：输入、推理、输出">
          <span class="mca-seg mca-seg--in" :style="{ width: `${tokenMix.inputPct}%` }"></span>
          <span class="mca-seg mca-seg--reason" :style="{ width: `${tokenMix.reasoningPct}%` }"></span>
          <span class="mca-seg mca-seg--out" :style="{ width: `${tokenMix.outputPct}%` }"></span>
        </div>
        <div class="mca-token-stats mono">
          <span class="mca-tok-item">
            <i class="mca-swatch mca-swatch--in" aria-hidden="true"></i>
            IN <strong>{{ formatTokens(tokenMix.input) }}</strong>
          </span>
          <span class="mca-tok-item">
            <i class="mca-swatch mca-swatch--reason" aria-hidden="true"></i>
            RSN <strong>{{ formatTokens(tokenMix.reasoning) }}</strong>
          </span>
          <span class="mca-tok-item">
            <i class="mca-swatch mca-swatch--out" aria-hidden="true"></i>
            OUT <strong>{{ formatTokens(tokenMix.output) }}</strong>
          </span>
          <span class="mca-tok-sep" aria-hidden="true">|</span>
          <span class="mca-tok-item">
            TTFT <strong>{{ step.ttftMs ?? 0 }}ms</strong>
          </span>
          <span class="mca-tok-item">
            Est. <strong>{{ formatCost(step.costUsd ?? 0) }}</strong>
          </span>
        </div>
      </div>

      <!-- Row 4: Quick Part Selector Pills (Synchronized with SVG clicks, >= 44px touch target) -->
      <div class="mca-part-pills" role="tablist" aria-label="解剖部件快捷切换">
        <button
          v-for="id in PART_ORDER"
          :key="id"
          type="button"
          role="tab"
          class="mca-part-pill"
          :class="{
            'is-selected': isPartSelected(id),
            'is-active': isPartActive(id),
            'is-alert': isPartAlert(id),
          }"
          :aria-selected="isPartSelected(id) ? 'true' : 'false'"
          @mouseenter="hoveredPart = id"
          @mouseleave="hoveredPart = null"
          @click="selectPart(id)"
        >
          <span class="mca-pill-dot" aria-hidden="true"></span>
          <span class="mca-pill-text">{{ PART_META[id].short }}</span>
          <span class="mca-pill-code mono">{{ PART_META[id].code }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mca-root {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mca-plate {
  padding: 40px 14px 44px;
}

/* Selected station & active tool dock highlighting inside SVG */
.mca-root :deep(.iso-station[data-selected='true'] .iso-solid > .iso-edge) {
  stroke: var(--anatomy-lit);
  stroke-width: 1.05px;
}

.mca-root :deep(.iso-station[data-selected='true'][data-alert='true'] .iso-solid > .iso-edge) {
  stroke: var(--anatomy-red);
  stroke-width: 1.15px;
}

.mca-root :deep(.mca-tool-dock[data-active='true'] .iso-solid > .iso-top) {
  fill: var(--anatomy-lit-top);
}

.mca-root :deep(.mca-tool-dock[data-active='true'] .iso-solid > .iso-shade) {
  fill: var(--anatomy-lit-shade);
}

.mca-root :deep(.mca-tool-dock[data-active='true'] .iso-solid > .iso-edge) {
  stroke: var(--anatomy-lit);
  stroke-width: 0.9px;
}

/* Synchronized Part Ribbon inside Plate */
.mca-part-ribbon {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  margin-top: 8px;
  padding: 8px 11px;
  border-radius: var(--radius-sm, 8px);
  background-color: var(--surface-canvas, #f9fafb);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  font-size: 0.78rem;
  line-height: 1.4;
}

.mca-ribbon-code {
  font-size: 0.69rem;
  font-weight: 700;
  color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.24));
  padding: 2px 6px;
  border-radius: 5px;
}

.mca-ribbon-name {
  color: var(--ink-primary, #18181b);
  font-weight: 600;
}

.mca-ribbon-sep {
  color: var(--ink-muted, #71717a);
}

.mca-ribbon-status {
  color: var(--ink-secondary, #52525b);
}

.mca-ribbon-status.is-alert {
  color: var(--risk-ink, #be123c);
  font-weight: 600;
}

.mca-ribbon-hint {
  margin-left: auto;
  font-size: 0.68rem;
  color: var(--accent-primary, #0f766e);
}

/* Compact Engineering Telemetry Plate */
.mca-telemetry {
  background-color: var(--surface-card, #ffffff);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  border-radius: var(--radius-md, 14px);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 8px 24px -14px rgba(24, 24, 27, 0.06);
}

.mca-tele-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.mca-stage-row {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
}

.mca-stage-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 10px;
  border-radius: var(--radius-pill, 9999px);
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.24));
  color: var(--accent-primary, #0f766e);
  font-size: 0.76rem;
}

.mca-stage-badge.is-alert {
  background-color: var(--risk-bg, #fff1f2);
  border-color: var(--risk-border, rgba(190, 18, 60, 0.22));
  color: var(--risk-ink, #be123c);
}

.mca-stage-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: currentColor;
  flex: none;
}

.mca-stage-dot.is-pulsing {
  animation: mca-dot-pulse 1.3s ease-in-out infinite;
}

@keyframes mca-dot-pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.35;
    transform: scale(0.8);
  }
}

.mca-stage-code {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.mca-stage-label {
  font-weight: 600;
  color: var(--ink-primary, #18181b);
}

.mca-stage-badge.is-alert .mca-stage-label {
  color: var(--risk-ink, #be123c);
}

.mca-call-counters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
}

.mca-counter {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
}

.mca-counter-k {
  color: var(--ink-muted, #71717a);
}

.mca-counter-v {
  color: var(--ink-primary, #18181b);
  font-weight: 700;
}

/* Context Cylinder Gauge */
.mca-ctx-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.mca-field-label {
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--ink-muted, #71717a);
}

.mca-ctx-numbers {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 0.74rem;
  font-variant-numeric: tabular-nums;
}

.mca-ctx-ratio {
  font-weight: 600;
  color: var(--ink-primary, #18181b);
}

.mca-ctx-ratio.is-alert {
  color: var(--risk-ink, #be123c);
}

.mca-compacted-chip {
  font-size: 0.67rem;
  font-weight: 600;
  color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.24));
  padding: 1px 6px;
  border-radius: 999px;
}

.mca-progress-track {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background-color: var(--surface-subtle, #f4f4f5);
  overflow: hidden;
}

.mca-progress-fill {
  height: 100%;
  border-radius: 999px;
  background-color: var(--accent-primary, #0f766e);
  transition: width 360ms cubic-bezier(0.32, 0.72, 0, 1), background-color 220ms ease;
}

.mca-progress-fill.is-alert {
  background-color: #be123c;
}

/* Token Distribution Mini-Bar */
.mca-token-bar {
  display: flex;
  width: 100%;
  height: 5px;
  border-radius: 999px;
  overflow: hidden;
  background-color: var(--surface-subtle, #f4f4f5);
  gap: 1px;
}

.mca-seg {
  height: 100%;
  transition: width 360ms cubic-bezier(0.32, 0.72, 0, 1);
}

.mca-seg--in {
  background-color: #0f766e;
}

.mca-seg--reason {
  background-color: #52525b;
}

.mca-seg--out {
  background-color: #a1a1aa;
}

.mca-token-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 10px;
  font-size: 0.71rem;
  color: var(--ink-secondary, #52525b);
  font-variant-numeric: tabular-nums;
}

.mca-tok-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.mca-tok-item strong {
  color: var(--ink-primary, #18181b);
  font-weight: 600;
}

.mca-tok-sep {
  color: var(--border-strong, #d4d4d8);
}

.mca-swatch {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 2px;
}

.mca-swatch--in {
  background-color: #0f766e;
}

.mca-swatch--reason {
  background-color: #52525b;
}

.mca-swatch--out {
  background-color: #a1a1aa;
}

/* Quick Part Selector Pills */
.mca-part-pills {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
  padding-top: 2px;
}

.mca-part-pill {
  min-height: 44px;
  padding: 6px 6px;
  border-radius: var(--radius-sm, 8px);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-canvas, #f9fafb);
  color: var(--ink-secondary, #52525b);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-size: 0.74rem;
  font-weight: 600;
  line-height: 1.15;
  position: relative;
}

.mca-part-pill:hover {
  border-color: var(--border-strong, #d4d4d8);
  color: var(--ink-primary, #18181b);
  background-color: var(--surface-subtle, #f4f4f5);
}

.mca-part-pill.is-active {
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.28));
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
}

.mca-part-pill.is-selected {
  border-color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
  box-shadow: inset 0 0 0 1px var(--accent-primary, #0f766e);
}

.mca-part-pill.is-alert {
  border-color: var(--risk-border, rgba(190, 18, 60, 0.28));
  background-color: var(--risk-bg, #fff1f2);
  color: var(--risk-ink, #be123c);
}

.mca-part-pill.is-alert.is-selected {
  border-color: #be123c;
  box-shadow: inset 0 0 0 1px #be123c;
}

.mca-pill-dot {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: transparent;
}

.mca-part-pill.is-active .mca-pill-dot {
  background-color: var(--accent-primary, #0f766e);
}

.mca-part-pill.is-alert .mca-pill-dot {
  background-color: #be123c;
}

.mca-pill-text {
  white-space: nowrap;
}

.mca-pill-code {
  font-size: 0.62rem;
  font-weight: 600;
  opacity: 0.72;
}

.mono {
  font-family: var(--font-mono, 'JetBrains Mono', ui-monospace, monospace);
}

@media (max-width: 560px) {
  .mca-part-pills {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .mca-ribbon-hint {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mca-stage-dot.is-pulsing {
    animation: none;
  }
  .mca-progress-fill,
  .mca-seg {
    transition: none;
  }
}
</style>
