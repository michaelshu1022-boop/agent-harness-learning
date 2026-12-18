<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import * as k from '../../lib/anatomy/iso-kit.js'
import { stepSpring, settleSpring, prefersReducedMotion } from '../../lib/anatomy/physics.js'

const props = defineProps({
  nodes: { type: Array, required: true },
  selectedNodeId: { type: String, required: true },
  activeBranchPathIds: { type: Array, required: true },
})

const emit = defineEmits(['select-node'])

const WIDTH = 680
const HEIGHT = 336

const PLATE = { x: -162, y: -74, w: 324, d: 148, r: 8 }
const PLATE_H = 11
const FOOT_H = 4.5

// Map the 6 JSONL tree nodes onto a crisp isometric switchboard coordinates (x, y)
const NODE_COORDS = {
  root: { x: -124, y: 0, code: 'N1', kind: 'active' },
  diag: { x: -50, y: 0, code: 'N2', kind: 'active' },
  'fail-a': { x: 42, y: -42, code: 'N3a', kind: 'abandoned' },
  'fix-b': { x: 42, y: 0, code: 'N3b', kind: 'active' },
  verified: { x: 124, y: 0, code: 'N4', kind: 'active' },
  'side-quest': { x: 42, y: 42, code: 'N3c', kind: 'side' },
}

const EDGES = [
  { id: 'diag', from: 'root', to: 'diag', pts: [[-124, 0], [-50, 0]] },
  { id: 'fail-a', from: 'diag', to: 'fail-a', pts: [[-50, 0], [-14, 0], [8, -42], [42, -42]] },
  { id: 'fix-b', from: 'diag', to: 'fix-b', pts: [[-50, 0], [42, 0]] },
  { id: 'verified', from: 'fix-b', to: 'verified', pts: [[42, 0], [124, 0]] },
  { id: 'side-quest', from: 'diag', to: 'side-quest', pts: [[-50, 0], [-14, 0], [8, 42], [42, 42]] },
]

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [-140, -60, 26], [140, 60, 26]],
  WIDTH,
  HEIGHT,
  { pad: 22, azimuth: 42, elevation: 34 }
)

const at = (pt) => k.iso(pt, P)
const S = (paths, style) => k.solidSvg(paths, style)
const L = (d, style) => k.lineSvg(d, style)
const D = (pts, style) => k.dotsSvg(pts, style)
const byDepth = (pts) =>
  [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P))

function buildSwitchboardBase() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`]
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(S(k.cylinder(x, y, 6.5, -PLATE_H - FOOT_H, 1.5, P, 24), { tone: 'lo' }))
    out.push(S(k.cylinder(x, y, 4.8, -PLATE_H - FOOT_H + 1.5, FOOT_H - 1.5, P, 24), { tone: 'mid' }))
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.4), { tone: 'mid' }))
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: 'faint' }))
  const screws = k.corners(PLATE, 10)
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.0, 0, P, 14)).join(''), { tone: 'lo' }))
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.45 }))

  // Raised machined track beds under the main & branch channels
  out.push(S(k.slabOf({ x: -134, y: -5.5, w: 268, d: 11, r: 3 }, 0, 2.2, P, 4, 0.3), { tone: 'lo' }))
  out.push(S(k.slabOf({ x: 8, y: -47, w: 46, d: 10, r: 2.5 }, 0, 2.2, P, 3, 0.3), { tone: 'lo' }))
  out.push(S(k.slabOf({ x: 8, y: 37, w: 46, d: 10, r: 2.5 }, 0, 2.2, P, 3, 0.3), { tone: 'lo' }))

  // Turnout junction collar at N2 (-50, 0)
  out.push(S(k.cylinder(-50, 0, 18, 0, 3.2, P, 40, 0.35), { tone: 'mid' }))
  out.push(L(k.ring(-50, 0, 15, 3.2, P, 32), { tone: 'faint' }))

  // Front calibration ruler strip
  const strip = { x: -120, y: 60, w: 240, d: 6.5, r: 1 }
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: 'lo', crease: 'none' }))
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 5, 5, strip.y + 0.8, 0.6, [1.8, 3.3], P)
  out.push(L(ticks.minor, { tone: 'lo' }), L(ticks.major, { tone: 'mid' }))
  return out.join('')
}

// Sort nodes back-to-front by depthOf for strict painter's order
const sortedNodes = computed(() => {
  return [...props.nodes]
    .filter((n) => NODE_COORDS[n.id])
    .sort((a, b) => {
      const ca = NODE_COORDS[a.id]
      const cb = NODE_COORDS[b.id]
      return k.depthOf([ca.x, ca.y, 0], P) - k.depthOf([cb.x, cb.y, 0], P)
    })
})

function buildNodeTurret(id) {
  const c = NODE_COORDS[id]
  const out = []
  const h = id === 'diag' ? 13 : 11
  out.push(S(k.cylinder(c.x, c.y, 13.5, 2.2, 3.2, P, 36, 0.35), { tone: 'mid' }))
  out.push(S(k.cylinder(c.x, c.y, 10.6, 5.4, h, P, 36, 0.5), { tone: 'hi', crease: 'lo' }))
  out.push(L(k.sideArc(c.x, c.y, 10.6, 5.4 + h * 0.5, P, 22), { tone: 'faint' }))
  out.push(L(k.ring(c.x, c.y, 7.6, 5.4 + h, P, 28), { tone: 'lo' }))
  out.push(
    k.faceTextSvg(k.topMatrix([c.x, c.y + 1.5], 5.4 + h, P, 'x'), c.code, {
      size: 4.4,
      tone: 'hi',
      anchor: 'middle',
    })
  )
  return out.join('')
}

function buildCursorPin() {
  // Built at (0,0), translated onto active node top with spring physics!
  return [
    S(k.cylinder(0, 0, 5.2, 18.5, 5.5, P, 28, 0.4), { tone: 'hi', lit: true }),
    L(k.knurl(0, 0, 5.2, 18.5, 24, 24, P), { tone: 'lit' }),
    D([at([0, 0, 24])], { size: 0.65, tone: 'hi' }),
  ].join('')
}

function turnoutArmAt(rad) {
  return k.lineOnTop(
    [-50, 0],
    [-50 + Math.cos(rad) * 16.5, Math.sin(rad) * 16.5],
    3.6,
    P
  )
}

const baseHtml = buildSwitchboardBase()
const nodeTurretHtml = Object.fromEntries(Object.keys(NODE_COORDS).map((id) => [id, buildNodeTurret(id)]))
const cursorPinHtml = buildCursorPin()
const edgePaths = EDGES.map((e) => ({
  ...e,
  d: k.onTop(e.pts, 2.5, P, false),
}))

const stageRef = ref(null)
const cursorRef = ref(null)
const turnoutRef = ref(null)
const hoveredId = ref(null)

const isOnPath = (id) => props.activeBranchPathIds.includes(id)
const selectedCoord = computed(() => NODE_COORDS[props.selectedNodeId] || NODE_COORDS.verified)

const readoutText = computed(() => {
  const pathCodes = props.activeBranchPathIds.map((id) => NODE_COORDS[id]?.code || id).join(' → ')
  return `LEAF ${selectedCoord.value.code} · PATH ${pathCodes}`
})

const curX = { x: selectedCoord.value.x, v: 0 }
const curY = { x: selectedCoord.value.y, v: 0 }
const turnoutAngle = { x: 0, v: 0 }

let rafId = 0
let lastTs = 0
let visible = true
let obs = null

function getTurnoutTarget() {
  if (props.selectedNodeId === 'fail-a') return -0.78
  if (props.selectedNodeId === 'side-quest') return 0.78
  return 0
}

function paint() {
  if (cursorRef.value) {
    const zLift = props.selectedNodeId === 'diag' ? 2 : 0
    cursorRef.value.setAttribute('transform', k.translateAlong(P, [curX.x, curY.x, zLift]))
  }
  if (turnoutRef.value) {
    turnoutRef.value.setAttribute('d', turnoutArmAt(turnoutAngle.x))
  }
}

function tick(now) {
  const dt = lastTs ? Math.min((now - lastTs) / 1000, 1 / 30) : 1 / 60
  lastTs = now
  const calm = prefersReducedMotion()
  const target = selectedCoord.value
  const d1 = stepSpring(curX, target.x, dt, 240, 22, calm)
  const d2 = stepSpring(curY, target.y, dt, 240, 22, calm)
  const m3 = settleSpring(turnoutAngle, getTurnoutTarget(), dt, 0.2, calm)
  paint()
  rafId = visible && (!d1 || !d2 || m3) ? requestAnimationFrame(tick) : 0
}

function kick() {
  if (!rafId && visible) {
    lastTs = 0
    rafId = requestAnimationFrame(tick)
  }
}

watch(
  () => props.selectedNodeId,
  () => kick()
)

onMounted(() => {
  paint()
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
  if (rafId) cancelAnimationFrame(rafId)
  if (obs) obs.disconnect()
})
</script>

<template>
  <div class="iso" data-theme="light">
    <div class="iso-plate iso-plate--embedded tree-plate">
      <div class="iso-plate-corners" aria-hidden="true">
        <span class="iso-plate-corner" data-corner="fig">FIG 03 · JSONL TREE</span>
        <span class="iso-plate-corner" data-corner="title">BRANCH SWITCHBOARD &amp; LEAF CURSOR</span>
        <span class="iso-plate-corner" data-corner="hint">CLICK ANY NODE PIN TO RE-ROUTE CONTEXT</span>
        <span class="iso-plate-corner" data-corner="readout">{{ readoutText }}</span>
      </div>

      <div ref="stageRef" class="iso-stage" role="group" aria-label="Pi JSONL 树状会话分支等轴测道岔切换台">
        <svg
          class="iso-svg"
          :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
          :data-focus="hoveredId !== null ? 'true' : 'false'"
          role="img"
          aria-label="Pi JSONL 树状会话等轴测道岔切换台：点击任意会话节点圆柱销，道岔机械臂自动对齐并仅连通根到当前叶节点的线性上下文路径"
        >
          <g v-html="baseHtml"></g>

          <!-- Track Conduits (only active root-to-leaf path flows!) -->
          <path
            v-for="edge in edgePaths"
            :key="edge.id"
            :d="edge.d"
            class="iso-line"
            :data-tone="
              isOnPath(edge.id)
                ? edge.id === 'fail-a'
                  ? 'red'
                  : 'lit'
                : 'faint'
            "
            :data-flow="isOnPath(edge.id) ? '' : null"
            :data-emphasis="isOnPath(edge.id) ? 'true' : 'false'"
          />

          <!-- Mechanical Turnout Pointer Arm at N2 -->
          <path
            ref="turnoutRef"
            class="iso-line"
            :data-tone="selectedNodeId === 'fail-a' ? 'red' : 'lit'"
            data-free="end"
            style="stroke-width: 1.5"
          />

          <!-- Six Session Node Turrets in painter's order -->
          <g
            v-for="node in sortedNodes"
            :key="node.id"
            class="iso-station"
            :data-active="isOnPath(node.id) ? 'true' : 'false'"
            :data-hover="hoveredId === node.id ? 'true' : 'false'"
            :data-alert="node.id === 'fail-a' && isOnPath('fail-a') ? 'true' : 'false'"
            @mouseenter="hoveredId = node.id"
            @mouseleave="hoveredId = null"
            @click="emit('select-node', node.id)"
          >
            <g v-html="nodeTurretHtml[node.id]"></g>
          </g>

          <!-- Sliding Lit Active Leaf Cursor Pin -->
          <g
            ref="cursorRef"
            :class="{ 'is-pin-alert': selectedNodeId === 'fail-a' }"
            style="pointer-events: none"
            v-html="cursorPinHtml"
          ></g>
        </svg>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tree-plate {
  padding: 40px 14px 42px;
}

.is-pin-alert :deep(.iso-solid[data-lit] > .iso-top) {
  fill: var(--anatomy-warn-top);
}
.is-pin-alert :deep(.iso-solid[data-lit] > .iso-shade) {
  fill: var(--anatomy-warn-shade);
}
.is-pin-alert :deep(.iso-solid[data-lit] > .iso-edge) {
  stroke: var(--anatomy-red);
}
</style>
