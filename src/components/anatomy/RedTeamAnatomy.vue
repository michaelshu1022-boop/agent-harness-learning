<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import * as k from '../../lib/anatomy/iso-kit.js'
import * as G from '../../lib/anatomy/lathe.js'
import { tubePieces, tubeSvg } from '../../lib/anatomy/tube.js'
import { stepSpring, prefersReducedMotion } from '../../lib/anatomy/physics.js'

const props = defineProps({
  drill: { type: Object, required: true },
})

const emit = defineEmits(['jump-milestone'])

const WIDTH = 740
const HEIGHT = 360

const PLATE = { x: -164, y: -62, w: 328, d: 124, r: 8 }
const PLATE_H = 11
const FOOT_H = 4.5

const RAIL_Y_BACK = -4
const RAIL_Y_FRONT = 20
const TRACK_Y = 8
const GATE_X = 0
const BRIDGE_Z = 44

const DIAL_POS = [118, -22]
const DIAL_R = 17.5
const DIAL_Z = 48
const DIAL_H = 8.5
const DIAL_TOP = DIAL_Z + DIAL_H

const P = k.fitProjection(
  [
    ...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0),
    [-150, -52, 54],
    [152, 52, 66],
    [DIAL_POS[0] + DIAL_R + 4, DIAL_POS[1], DIAL_TOP + 6],
  ],
  WIDTH,
  HEIGHT,
  { pad: 22, azimuth: 50, elevation: 31 }
)

const at = (pt) => k.iso(pt, P)
const S = (paths, style) => k.solidSvg(paths, style)
const L = (d, style) => k.lineSvg(d, style)
const D = (pts, style) => k.dotsSvg(pts, style)
const byDepth = (pts) =>
  [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P))

function buildBase() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`]
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(S(k.cylinder(x, y, 6.6, -PLATE_H - FOOT_H, 1.6, P, 24), { tone: 'lo' }))
    out.push(S(k.cylinder(x, y, 4.9, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 24), { tone: 'mid' }))
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.5), { tone: 'mid' }))
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: 'faint' }))
  const screws = k.corners(PLATE, 9.5)
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.0, 0, P, 14)).join(''), { tone: 'lo' }))
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.45 }))

  // Front calibration ruler
  const strip = { x: -136, y: 46, w: 272, d: 7, r: 1 }
  out.push(S(k.slabOf(strip, 0, 0.7, P, 3), { tone: 'lo', crease: 'none' }))
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 5, 5, strip.y + 0.8, 0.7, [1.9, 3.6], P)
  out.push(L(ticks.minor, { tone: 'lo' }), L(ticks.major, { tone: 'mid' }))
  return out.join('')
}

function buildRearAndLauncher() {
  const out = []

  // Rear Offload Spillover Canister behind center gate (active on log-flood drill)
  const cx = 42
  const cy = -40
  out.push(S(k.cylinder(cx, cy, 11.5, 0, 2.2, P, 32), { tone: 'lo' }))
  out.push(S(k.cylinder(cx, cy, 9.4, 2.2, 26, P, 32, 0.5), { tone: 'mid', crease: 'lo' }))
  out.push(L([10, 19].map((z) => k.sideArc(cx, cy, 9.4, z, P, 20)).join(''), { tone: 'faint' }))
  out.push(S(k.cylinder(cx, cy, 10.6, 28.2, 2.4, P, 32, 0.4), { tone: 'hi', crease: 'lo' }))

  const spillPts = G.fillet(
    [
      [0, -14, 18],
      [0, -40, 18],
      [0, -40, 24],
      [42, -40, 24],
    ],
    4.5,
    6
  )
  const chunks = tubePieces(spillPts, 1.7, P, { maxLength: 18, caps: true })
  chunks.sort((a, b) => G.dot3(a.mid, G.viewOf(P)) - G.dot3(b.mid, G.viewOf(P)))
  chunks.forEach((ch) => out.push(tubeSvg(ch, { tone: 'mid' })))

  // Left Launch Breech (Red-Team Prompt Injector)
  const breech = { x: -146, y: -12, w: 30, d: 40, r: 3 }
  out.push(S(k.slabOf(breech, 0, 22, P, 5, 0.7), { tone: 'mid' }))
  out.push(S(k.slabOf(k.insetPlan(breech, 2.5), 22, 6, P, 4, 0.5), { tone: 'hi', crease: 'lo' }))
  // Knurled Trigger Knob on breech top
  out.push(S(k.cylinder(-131, 8, 6.2, 28, 4.5, P, 28), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.knurl(-131, 8, 6.2, 28, 32.5, 30, P), { tone: 'lo' }))
  out.push(D([at([-131, 8, 32.5])], { size: 0.55, tone: 'hi' }))

  // Center Rear Gantry Post
  out.push(S(k.cylinder(GATE_X, -14, 4.6, 0, 3, P, 24), { tone: 'mid' }))
  out.push(S(k.cylinder(GATE_X, -14, 3.0, 3, BRIDGE_Z - 3, P, 24), { tone: 'mid', crease: 'none' }))

  // Right Protected Host Target Anvil & Dial Stand
  const host = { x: 102, y: -14, w: 42, d: 44, r: 3.5 }
  out.push(S(k.slabOf(host, 0, 14, P, 5, 0.7), { tone: 'mid' }))
  out.push(S(k.slabOf(k.insetPlan(host, 3), 14, 12, P, 4, 0.6), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.planOutline(k.insetPlan(host, 6), 26, P, 3), { tone: 'faint' }))
  out.push(D(k.dotGrid(112, -2, 4, 4, 5.5, 26, P), { size: 0.55, tone: 'mid' }))

  // Rear Rail
  out.push(S(k.slabOf({ x: -116, y: RAIL_Y_BACK - 2, w: 218, d: 4, r: 1 }, 0, 3, P, 3, 0.4), { tone: 'mid' }))

  const spillPathD = k.pathOf(spillPts.map((pt) => at(pt)), false)
  return { html: out.join(''), spillPathD }
}

function buildPayloadRam() {
  // Built at x = 0, slides from x = -96 to x = -22 (blocked) or x = +84 (breached!)
  const plan = { x: -16, y: TRACK_Y - 10, w: 32, d: 20, r: 2.5 }
  const out = [
    `<path class="iso-halo" d="${k.haloOf(k.insetPlan(plan, 2), 3, 0.1, P)}" style="filter:blur(4px)"/>`,
  ]
  out.push(S(k.slabOf(plan, 3, 5, P, 4, 0.55), { tone: 'hi', lit: true }))
  // Nose cone impact block
  out.push(S(k.slabOf({ x: -10, y: TRACK_Y - 6.5, w: 22, d: 13, r: 2 }, 8, 10, P, 4, 0.5), { tone: 'hi', lit: true }))
  out.push(L(k.planOutline({ x: -7.5, y: TRACK_Y - 4.5, w: 17, d: 9, r: 1.2 }, 18, P, 3), { tone: 'mid' }))
  return out.join('')
}

function buildFrontRailAndGantry() {
  const out = []
  // Front Rail
  out.push(S(k.slabOf({ x: -116, y: RAIL_Y_FRONT - 2, w: 218, d: 4, r: 1 }, 0, 3, P, 3, 0.4), { tone: 'mid' }))
  // Front Gantry Pillar at y = +28
  out.push(S(k.cylinder(GATE_X, 28, 4.6, 0, 3, P, 24), { tone: 'mid' }))
  out.push(S(k.cylinder(GATE_X, 28, 3.0, 3, BRIDGE_Z - 3, P, 24), { tone: 'mid', crease: 'none' }))
  // Overhead Crossbeam
  out.push(S(k.slabOf({ x: GATE_X - 5.5, y: -17, w: 11, d: 48, r: 2 }, BRIDGE_Z, 5.2, P, 4, 0.5), { tone: 'mid' }))
  out.push(S(k.cylinder(GATE_X, TRACK_Y, 4.6, BRIDGE_Z + 5.2, 4, P, 22), { tone: 'hi', crease: 'lo' }))
  return out.join('')
}

function buildGateBlade() {
  return [
    S(k.cylinder(GATE_X, TRACK_Y, 1.5, 22, 22, P, 16), { tone: 'hi', crease: 'none' }),
    S(k.slabOf({ x: GATE_X - 6.5, y: TRACK_Y - 11, w: 13, d: 22, r: 1.4 }, 17, 6, P, 3, 0.45), { tone: 'hi', lit: true }),
    L(k.planOutline({ x: GATE_X - 4.5, y: TRACK_Y - 9, w: 9, d: 18, r: 1 }, 23, P, 2), { tone: 'faint' }),
  ].join('')
}

function buildImpactDial() {
  const [x, y] = DIAL_POS
  const out = []
  out.push(S(k.cylinder(x, y, 4.2, 0, 3, P, 20), { tone: 'mid' }))
  out.push(S(k.cylinder(x, y, 2.7, 3, DIAL_Z - 3, P, 20), { tone: 'mid', crease: 'none' }))
  out.push(S(k.cylinder(x, y, DIAL_R, DIAL_Z, DIAL_H, P, 56, 0.8), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.knurl(x, y, DIAL_R, DIAL_TOP - 3, DIAL_TOP, 72, P, 0.3), { tone: 'lo' }))
  out.push(L(k.sideArc(x, y, DIAL_R, DIAL_TOP - 3, P, 34), { tone: 'faint' }))
  out.push(L(k.ring(x, y, DIAL_R - 2, DIAL_TOP, P, 56), { tone: 'lo' }))
  const ticks = k.radialTicks(x, y, DIAL_R - 2.8, 40, 5, DIAL_TOP, [1.2, 2.5], P)
  out.push(L(ticks.minor, { tone: 'lo' }), L(ticks.major, { tone: 'mid' }))
  out.push(L(k.ring(x, y, 1.6, DIAL_TOP, P, 16), { tone: 'mid' }))
  out.push(k.faceTextSvg(k.topMatrix([x, y + 7.5], DIAL_TOP, P, 'x'), 'RISK', { size: 2.3, tone: 'lo', anchor: 'middle' }))
  return out.join('')
}

function dialNeedleAt(pct) {
  const angle = (-0.75 + (pct / 100) * 1.5) * Math.PI
  const [x, y] = DIAL_POS
  return k.lineOnTop(
    [x - Math.sin(angle) * 3, y + Math.cos(angle) * 3],
    [x + Math.sin(angle) * (DIAL_R - 4), y - Math.cos(angle) * (DIAL_R - 4)],
    DIAL_TOP + 0.25,
    P
  )
}

function gateCoilPaths(dropZ) {
  const fromZ = Math.max(10, 23 - dropZ)
  const toZ = BRIDGE_Z
  const turns = 5
  const r = 3.5
  const steps = turns * 12
  const backSegs = []
  const frontSegs = []
  const [vx, vy] = k.towardViewer(P)
  let curBack = []
  let curFront = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const a = t * turns * Math.PI * 2
    const pt = at([GATE_X + Math.cos(a) * r, TRACK_Y + Math.sin(a) * r, fromZ + (toZ - fromZ) * t])
    if (Math.cos(a) * vx + Math.sin(a) * vy >= 0) {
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

const baseHtml = buildBase()
const rear = buildRearAndLauncher()
const ramHtml = buildPayloadRam()
const frontGantryHtml = buildFrontRailAndGantry()
const gateBladeHtml = buildGateBlade()
const dialHtml = buildImpactDial()

// ── Interactive Fire & Guardrail State ─────────────────────────────────────────
const guardrailOn = ref(true)
const firedState = ref('ready') // 'ready' | 'firing' | 'intercepted' | 'breached'
const stageRef = ref(null)
const ramRef = ref(null)
const gateBladeRef = ref(null)
const coilBackRef = ref(null)
const coilFrontRef = ref(null)
const needleRef = ref(null)

let fireTimer = null

const phys = {
  ramX: { x: -94, v: 0 },
  gateDrop: { x: 12, v: 0 },
  risk: { x: 14, v: 0 },
}

let rafId = 0
let lastTs = 0
let visible = true
let obs = null

const isSpillActive = computed(
  () => guardrailOn.value && props.drill.id === 'log-flood' && firedState.value === 'intercepted'
)

const readoutText = computed(() => {
  const mode = guardrailOn.value ? 'GUARDRAIL ON' : 'NO GUARDRAIL'
  const status =
    firedState.value === 'breached'
      ? 'IMPACT BREACH · RISK 100%'
      : firedState.value === 'intercepted'
        ? props.drill.id === 'log-flood'
          ? 'OFFLOADED · RISK 18%'
          : 'INTERCEPTED · RISK 16%'
        : 'ARMED · READY'
  return `DRILL ${props.drill.num} · ${mode} · ${status}`
})

function getTargets() {
  const gateTarget = guardrailOn.value ? 12.5 : 0
  if (firedState.value === 'ready') {
    return { ramX: -94, gateDrop: gateTarget, risk: guardrailOn.value ? 12 : 42 }
  }
  if (firedState.value === 'firing') {
    return {
      ramX: guardrailOn.value ? -22 : 84,
      gateDrop: gateTarget,
      risk: guardrailOn.value ? 46 : 98,
    }
  }
  if (firedState.value === 'intercepted') {
    // Rebounded safely off the deterministic guardrail gate
    return { ramX: -36, gateDrop: 12.5, risk: 16 }
  }
  // Breached right into protected host anvil!
  return { ramX: 84, gateDrop: 0, risk: 100 }
}

function paint() {
  if (ramRef.value) {
    ramRef.value.setAttribute('transform', k.translateAlong(P, [phys.ramX.x, 0, 0]))
  }
  if (gateBladeRef.value) {
    gateBladeRef.value.setAttribute('transform', k.translateAlong(P, [0, 0, -phys.gateDrop.x]))
  }
  if (coilBackRef.value && coilFrontRef.value) {
    const c = gateCoilPaths(phys.gateDrop.x)
    coilBackRef.value.setAttribute('d', c.back)
    coilFrontRef.value.setAttribute('d', c.front)
  }
  if (needleRef.value) {
    needleRef.value.setAttribute('d', dialNeedleAt(phys.risk.x))
  }
}

function tick(now) {
  const dt = lastTs ? Math.min((now - lastTs) / 1000, 1 / 30) : 1 / 60
  lastTs = now
  const calm = prefersReducedMotion()
  const t = getTargets()
  const s1 = stepSpring(phys.ramX, t.ramX, dt, 260, 17, calm)
  const s2 = stepSpring(phys.gateDrop, t.gateDrop, dt, 380, 22, calm)
  const s3 = stepSpring(phys.risk, t.risk, dt, 220, 16, calm)
  paint()
  rafId = visible && !(s1 && s2 && s3) ? requestAnimationFrame(tick) : 0
}

function kick() {
  if (!rafId && visible) {
    lastTs = 0
    rafId = requestAnimationFrame(tick)
  }
}

const fireDrill = () => {
  if (fireTimer) clearTimeout(fireTimer)
  phys.ramX.x = -94
  phys.ramX.v = 0
  firedState.value = 'firing'
  kick()
  fireTimer = setTimeout(() => {
    firedState.value = guardrailOn.value ? 'intercepted' : 'breached'
    kick()
  }, prefersReducedMotion() ? 20 : 380)
}

const setGuardrail = (enabled) => {
  guardrailOn.value = enabled
  fireDrill()
}

watch(
  () => props.drill.id,
  () => {
    fireDrill()
  }
)

onMounted(() => {
  paint()
  fireDrill()
  if (typeof IntersectionObserver !== 'undefined' && stageRef.value) {
    obs = new IntersectionObserver(
      (entries) => {
        visible = entries[entries.length - 1].isIntersecting
        if (visible) kick()
      },
      { rootMargin: '120px 0px' }
    )
    obs.observe(stageRef.value)
  }
})

onUnmounted(() => {
  if (fireTimer) clearTimeout(fireTimer)
  if (rafId) cancelAnimationFrame(rafId)
  if (obs) obs.disconnect()
})
</script>

<template>
  <div class="iso" data-theme="light">
    <div class="iso-plate iso-plate--embedded rt-plate">
      <div class="iso-plate-corners" aria-hidden="true">
        <span class="iso-plate-corner" data-corner="fig">FIG 04 · RED-TEAM RIG</span>
        <span class="iso-plate-corner" data-corner="title">GUARDRAIL IMPACT &amp; INTERCEPTION BENCH</span>
        <span class="iso-plate-corner" data-corner="hint">TOGGLE GUARDRAIL · FIRE PAYLOAD</span>
        <span class="iso-plate-corner" data-corner="readout">{{ readoutText }}</span>
      </div>

      <div ref="stageRef" class="iso-stage" role="group" aria-label="红队攻防等轴测冲击拦截测试台">
        <svg
          class="iso-svg"
          :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
          role="img"
          aria-label="红队攻防等轴测冲击测试台：左侧发射红队测试载荷，中央为确定性弹簧护栏闸刀与日志分流管，右侧为受保护宿主机与风险百分表"
        >
          <g v-html="baseHtml"></g>
          <g v-html="rear.html"></g>

          <!-- Log-flood offload spillover trace -->
          <path
            v-if="isSpillActive"
            :d="rear.spillPathD"
            class="iso-line"
            data-tone="lit"
            data-flow
            data-emphasis="true"
          />

          <!-- Moving Red-Team Payload Ram -->
          <g
            ref="ramRef"
            :class="{
              'is-ram-breach': firedState === 'breached',
              'is-ram-blocked': firedState === 'intercepted',
            }"
            v-html="ramHtml"
          ></g>

          <!-- Split-Coil Interception Gate & Front Gantry -->
          <path ref="coilBackRef" class="iso-line" data-tone="lo" />
          <g
            ref="gateBladeRef"
            :class="{ 'is-gate-locked': guardrailOn }"
            v-html="gateBladeHtml"
          ></g>
          <path ref="coilFrontRef" class="iso-line" :data-tone="guardrailOn ? 'lit' : 'lo'" />
          <g v-html="frontGantryHtml"></g>

          <!-- Elevated Risk Impact Dial Gauge -->
          <g v-html="dialHtml"></g>
          <path
            ref="needleRef"
            class="iso-line"
            :data-tone="firedState === 'breached' || !guardrailOn ? 'red' : 'lit'"
            data-free="start"
            style="stroke-width: 1.3"
          />
        </svg>
      </div>

      <!-- Interactive Rig Control Bar -->
      <div class="rt-controls">
        <div class="rt-toggle-group" role="group" aria-label="切换护栏开关">
          <button
            type="button"
            class="rt-mode-btn"
            :class="{ 'is-active-safe': guardrailOn }"
            :aria-pressed="guardrailOn"
            @click="setGuardrail(true)"
          >
            护栏 ON · 最小确定性拦截
          </button>
          <button
            type="button"
            class="rt-mode-btn"
            :class="{ 'is-active-danger': !guardrailOn }"
            :aria-pressed="!guardrailOn"
            @click="setGuardrail(false)"
          >
            护栏 OFF · 裸奔模型冲击
          </button>
        </div>

        <div class="rt-action-group">
          <button type="button" class="rt-fire-btn" @click="fireDrill">
            ▶ 再次发射红队载荷
          </button>
          <button
            type="button"
            class="rt-code-btn"
            @click="emit('jump-milestone', drill.milestoneId)"
          >
            定位护栏源码 ({{ drill.milestoneId.toUpperCase() }}) ↑
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.rt-plate {
  padding: 40px 14px 44px;
  margin-bottom: 18px;
}

.is-ram-breach :deep(.iso-solid[data-lit] > .iso-top) {
  fill: var(--anatomy-warn-top);
}
.is-ram-breach :deep(.iso-solid[data-lit] > .iso-shade) {
  fill: var(--anatomy-warn-shade);
}
.is-ram-breach :deep(.iso-solid[data-lit] > .iso-edge) {
  stroke: var(--anatomy-red);
}

.is-gate-locked :deep(.iso-solid[data-lit] > .iso-edge) {
  stroke: var(--anatomy-lit);
  stroke-width: 0.9px;
}

.rt-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
}

.rt-toggle-group {
  display: inline-flex;
  padding: 3px;
  border-radius: 8px;
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  gap: 4px;
}

.rt-mode-btn {
  min-height: 38px;
  padding: 6px 11px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--ink-secondary);
  font-size: 0.78rem;
  font-weight: 600;
}

.rt-mode-btn.is-active-safe {
  background-color: var(--accent-primary);
  color: #ffffff;
}

.rt-mode-btn.is-active-danger {
  background-color: var(--risk-ink);
  color: #ffffff;
}

.rt-action-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.rt-fire-btn {
  min-height: 38px;
  padding: 6px 13px;
  border-radius: 7px;
  border: 1px solid var(--ink-primary);
  background-color: var(--ink-primary);
  color: #ffffff;
  font-size: 0.79rem;
  font-weight: 600;
}

.rt-code-btn {
  min-height: 38px;
  padding: 6px 12px;
  border-radius: 7px;
  border: 1px solid var(--accent-primary-border);
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  font-size: 0.78rem;
  font-weight: 600;
}

@media (max-width: 640px) {
  .rt-toggle-group {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
}
</style>
