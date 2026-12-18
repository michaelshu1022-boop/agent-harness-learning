<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import * as k from '../../lib/anatomy/iso-kit.js'
import { stepSpring, prefersReducedMotion } from '../../lib/anatomy/physics.js'

const props = defineProps({
  selectedLayerId: { type: String, required: true },
  headlessMode: { type: Boolean, default: false },
})

const emit = defineEmits(['select-layer', 'toggle-headless'])

const WIDTH = 520
const HEIGHT = 386

const PLATE = { x: -102, y: -66, w: 204, d: 138, r: 8 }
const PLATE_H = 11
const FOOT_H = 4.5

const TRAY_PLAN = { x: -64, y: -34, w: 128, d: 64, r: 4 }
const LAYERS = [
  { id: 'pi-ai', code: 'L1', label: 'pi-ai', z: 5, h: 15, role: '多模型推理网关' },
  { id: 'pi-agent-core', code: 'L2', label: 'pi-agent-core', z: 24, h: 15, role: '事件循环与双队列' },
  { id: 'pi-tui', code: 'L3', label: 'pi-tui', z: 43, h: 15, role: '无闪烁终端视图' },
  { id: 'pi-coding-agent', code: 'L4', label: 'pi-coding-agent', z: 62, h: 16, role: '四工具与会话宿主' },
]

const P = k.fitProjection(
  [
    ...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0),
    [-82, -52, 92],
    [82, 86, 86],
  ],
  WIDTH,
  HEIGHT,
  { pad: 24, azimuth: 44, elevation: 30 }
)

const at = (pt) => k.iso(pt, P)
const S = (paths, style) => k.solidSvg(paths, style)
const L = (d, style) => k.lineSvg(d, style)
const D = (pts, style) => k.dotsSvg(pts, style)
const byDepth = (pts) =>
  [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P))

function buildRackBase() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`]
  for (const [x, y] of byDepth(k.corners(PLATE, 18))) {
    out.push(S(k.cylinder(x, y, 6.2, -PLATE_H - FOOT_H, 1.5, P, 24), { tone: 'lo' }))
    out.push(S(k.cylinder(x, y, 4.6, -PLATE_H - FOOT_H + 1.5, FOOT_H - 1.5, P, 24), { tone: 'mid' }))
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.4), { tone: 'mid' }))
  out.push(L(k.planOutline(k.insetPlan(PLATE, 4.5), 0, P), { tone: 'faint' }))
  const screws = k.corners(PLATE, 9)
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.0, 0, P, 14)).join(''), { tone: 'lo' }))
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.45 }))

  // Front calibration ruler strip
  const strip = { x: -76, y: 56, w: 152, d: 7, r: 1 }
  out.push(S(k.slabOf(strip, 0, 0.7, P, 3), { tone: 'lo', crease: 'none' }))
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4.5, 5, strip.y + 0.8, 0.7, [1.8, 3.4], P)
  out.push(L(ticks.minor, { tone: 'lo' }), L(ticks.major, { tone: 'mid' }))

  // Rear precision backplane spine + 2 vertical guide columns (behind trays so trays slide cleanly forward!)
  out.push(S(k.slabOf({ x: -76, y: -50, w: 152, d: 12, r: 2.5 }, 0, 84, P, 5, 0.8), { tone: 'lo' }))
  out.push(L(k.planOutline({ x: -72, y: -47, w: 144, d: 6, r: 1.5 }, 84, P, 3), { tone: 'faint' }))
  for (const px of [-68, 68]) {
    out.push(S(k.cylinder(px, -37, 4.2, 0, 4, P, 22), { tone: 'mid' }))
    out.push(S(k.cylinder(px, -37, 2.6, 4, 83, P, 22), { tone: 'mid', crease: 'none' }))
    out.push(L([22, 41, 60].map((z) => k.sideArc(px, -37, 2.6, z, P, 14)).join(''), { tone: 'faint' }))
    out.push(S(k.cylinder(px, -37, 3.6, 87, 2.2, P, 22), { tone: 'hi' }))
  }
  // Vertical event bus trace along backplane center
  out.push(L(k.rise([0, -37.5], 6, 78, P), { tone: 'lit', flow: true }))
  return out.join('')
}

function buildTrayHtml(layer) {
  const { id, z, h } = layer
  const out = []
  // Main machined tray drawer body
  out.push(S(k.slabOf(TRAY_PLAN, z, h, P, 5, 0.65), { tone: 'hi', crease: 'lo' }))
  // Recessed top deck groove
  out.push(L(k.planOutline(k.insetPlan(TRAY_PLAN, 4), z + h, P, 4), { tone: 'faint' }))
  // Front brushed handle bar (2 posts + horizontal grip bar)
  const fy = TRAY_PLAN.y + TRAY_PLAN.d
  for (const hx of [-20, 20]) {
    out.push(S(k.slabOf({ x: hx - 2.2, y: fy - 0.5, w: 4.4, d: 4.5, r: 0.8 }, z + 4.5, 4, P, 2), { tone: 'mid', crease: 'none' }))
  }
  out.push(S(k.slabOf({ x: -24, y: fy + 3.2, w: 48, d: 3.6, r: 1.2 }, z + 4.2, 4.6, P, 3, 0.35), { tone: 'mid' }))

  // Layer-specific signature mechanical parts on top surface
  if (id === 'pi-ai') {
    // 3 multi-provider gateway coaxial ports + fin bank
    for (const px of [-36, -12, 12]) {
      out.push(S(k.cylinder(px, -6, 6.2, z + h, 3.6, P, 24), { tone: 'mid' }))
      out.push(L(k.ring(px, -6, 3.4, z + h + 3.6, P, 18), { tone: 'lo' }))
    }
    out.push(D(k.dotGrid(28, -16, 4, 4, 5, z + h, P), { size: 0.5, tone: 'mid' }))
  } else if (id === 'pi-agent-core') {
    // Event-driven Agent Loop flywheel + dual Steering/Follow-up slots
    out.push(S(k.cylinder(-18, -2, 14, z + h, 3.2, P, 40, 0.4), { tone: 'hi', crease: 'lo' }))
    const rt = k.radialTicks(-18, -2, 12.2, 24, 4, z + h + 3.2, [1.2, 2.5], P)
    out.push(L(rt.minor, { tone: 'lo' }), L(rt.major, { tone: 'mid' }))
    out.push(S(k.cylinder(-18, -2, 3.2, z + h + 3.2, 2.2, P, 18), { tone: 'mid' }))
    // Dual queue channels on right half
    out.push(S(k.slabOf({ x: 10, y: -18, w: 42, d: 10, r: 1.8 }, z + h, 3.4, P, 3, 0.3), { tone: 'mid' }))
    out.push(S(k.slabOf({ x: 10, y: 2, w: 42, d: 10, r: 1.8 }, z + h, 3.4, P, 3, 0.3), { tone: 'mid' }))
  } else if (id === 'pi-tui') {
    // Differential rendering bezel + pulsing scanline matrix
    out.push(S(k.slabOf({ x: -50, y: -22, w: 100, d: 40, r: 2.5 }, z + h, 2.2, P, 4, 0.3), { tone: 'mid' }))
    out.push(L(k.planOutline({ x: -45, y: -18, w: 90, d: 32, r: 1.8 }, z + h + 2.2, P, 3), { tone: 'lo' }))
    out.push(D(k.dotGrid(-36, -12, 10, 4, 7.5, z + h + 2.2, P), { size: 0.55, tone: 'hi', pulse: true }))
  } else if (id === 'pi-coding-agent') {
    // The Core 4 orthogonal tool keycaps: read / write / edit / bash + extension socket
    const keys = [
      { x: -50, y: -18, label: 'R' },
      { x: -24, y: -18, label: 'W' },
      { x: 2, y: -18, label: 'E' },
      { x: 28, y: -18, label: 'B' },
    ]
    keys.forEach((key) => {
      out.push(S(k.slabOf({ x: key.x, y: key.y, w: 20, d: 18, r: 2.2 }, z + h, 5.5, P, 4, 0.45), { tone: 'hi', crease: 'lo' }))
      out.push(
        k.faceTextSvg(k.topMatrix([key.x + 10, key.y + 11], z + h + 5.5, P, 'x'), key.label, {
          size: 4.5,
          tone: 'hi',
          anchor: 'middle',
        })
      )
    })
    // Extension hot-reload rail along front half
    out.push(S(k.slabOf({ x: -50, y: 6, w: 100, d: 12, r: 2 }, z + h, 3.2, P, 3, 0.35), { tone: 'mid' }))
    out.push(D(k.dotGrid(-42, 10, 9, 1, 10.5, z + h + 3.2, P), { size: 0.48, tone: 'mid' }))
  }

  // Engraved layer code on front-left top corner
  out.push(
    k.faceTextSvg(k.topMatrix([-54, 24], z + h, P, 'x'), layer.code, {
      size: 3.4,
      tone: 'mid',
      anchor: 'start',
    })
  )
  return out.join('')
}

const rackBaseHtml = buildRackBase()
const trayHtmlMap = Object.fromEntries(LAYERS.map((l) => [l.id, buildTrayHtml(l)]))

const stageRef = ref(null)
const trayRefs = ref({})
const hoveredId = ref(null)

const setTrayRef = (id) => (el) => {
  if (el) trayRefs.value[id] = el
}

const activeInspectId = computed(() => hoveredId.value || props.selectedLayerId)
const activeInspectLayer = computed(
  () => LAYERS.find((l) => l.id === activeInspectId.value) || LAYERS[1]
)

const readoutText = computed(() => {
  const l = activeInspectLayer.value
  const modeTag = props.headlessMode ? 'HEADLESS (NO TUI)' : 'INTERACTIVE 4-TIER'
  return `${l.code} ${l.label} · ${modeTag}`
})

// Spring offset per tray along +y (pull out toward viewer)
const trayPos = Object.fromEntries(LAYERS.map((l) => [l.id, { x: 0, v: 0 }]))
let rafId = 0
let lastTs = 0
let visible = true
let obs = null

function targets() {
  return Object.fromEntries(
    LAYERS.map((l) => {
      if (l.id === 'pi-tui' && props.headlessMode) return [l.id, 38]
      if (l.id === props.selectedLayerId) return [l.id, 17]
      if (l.id === hoveredId.value) return [l.id, 9]
      return [l.id, 0]
    })
  )
}

function paint() {
  LAYERS.forEach((l) => {
    const el = trayRefs.value[l.id]
    if (!el) return
    const dy = trayPos[l.id].x
    el.setAttribute('transform', k.translateAlong(P, [0, dy, 0]))
  })
}

function tick(now) {
  const dt = lastTs ? Math.min((now - lastTs) / 1000, 1 / 30) : 1 / 60
  lastTs = now
  const calm = prefersReducedMotion()
  const t = targets()
  let allDone = true
  LAYERS.forEach((l) => {
    const done = stepSpring(trayPos[l.id], t[l.id], dt, 220, 21, calm)
    if (!done) allDone = false
  })
  paint()
  rafId = visible && !allDone ? requestAnimationFrame(tick) : 0
}

function kick() {
  if (!rafId && visible) {
    lastTs = 0
    rafId = requestAnimationFrame(tick)
  }
}

watch(
  () => [props.selectedLayerId, props.headlessMode, hoveredId.value],
  () => kick()
)

onMounted(() => {
  paint()
  kick()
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
    <div class="iso-plate iso-plate--embedded pi-rack-plate">
      <div class="iso-plate-corners" aria-hidden="true">
        <span class="iso-plate-corner" data-corner="fig">FIG 02 · PI-MONO</span>
        <span class="iso-plate-corner" data-corner="title">4-TIER MODULAR CHASSIS</span>
        <span class="iso-plate-corner" data-corner="hint">CLICK TRAY TO EXTRACT</span>
        <span class="iso-plate-corner" data-corner="readout">{{ readoutText }}</span>
      </div>

      <div ref="stageRef" class="iso-stage" role="group" aria-label="Pi Agent 四层解耦等轴测机箱">
        <svg
          class="iso-svg"
          :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
          :data-focus="hoveredId !== null ? 'true' : 'false'"
          role="img"
          aria-label="Pi Agent 四层解耦等轴测模块化机箱：pi-ai、pi-agent-core、pi-tui 与 pi-coding-agent 抽屉可独立抽拉，无头模式下 pi-tui 可干净剥离"
        >
          <g v-html="rackBaseHtml"></g>

          <!-- Four stacked modular trays painted bottom-to-top -->
          <g
            v-for="layer in LAYERS"
            :key="layer.id"
            :ref="setTrayRef(layer.id)"
            class="iso-station"
            :class="{ 'is-detached': layer.id === 'pi-tui' && headlessMode }"
            :data-active="selectedLayerId === layer.id ? 'true' : 'false'"
            :data-hover="hoveredId === layer.id ? 'true' : 'false'"
            @mouseenter="hoveredId = layer.id"
            @mouseleave="hoveredId = null"
            @click="emit('select-layer', layer.id)"
          >
            <g v-html="trayHtmlMap[layer.id]"></g>
          </g>
        </svg>
      </div>

      <div class="rack-toolbar">
        <span class="rack-part-label">
          <strong class="mono">{{ activeInspectLayer.label }}</strong> · {{ activeInspectLayer.role }}
        </span>
        <button
          type="button"
          class="headless-toggle"
          :class="{ 'is-on': headlessMode }"
          :aria-pressed="headlessMode"
          @click="emit('toggle-headless')"
        >
          {{ headlessMode ? '已剥离 pi-tui（Print/RPC/SDK 无头态）' : '实验：剥离 pi-tui（切换无头模式）' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pi-rack-plate {
  padding: 40px 14px 44px;
}

.is-detached :deep(.iso-solid > .iso-edge) {
  stroke: var(--anatomy-lo);
  stroke-dasharray: 3 2.5;
}
.is-detached :deep(.iso-solid > .iso-top) {
  fill: var(--anatomy-shade-3);
}

.rack-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
}

.rack-part-label {
  font-size: 0.78rem;
  color: var(--ink-secondary);
}

.rack-part-label strong {
  color: var(--ink-primary);
}

.headless-toggle {
  min-height: 36px;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-primary);
  font-size: 0.75rem;
  font-weight: 600;
}

.headless-toggle:hover {
  border-color: var(--accent-primary);
  color: var(--accent-primary);
}

.headless-toggle.is-on {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}
</style>
