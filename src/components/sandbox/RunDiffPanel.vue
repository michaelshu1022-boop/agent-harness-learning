<script setup>
import { computed } from 'vue'

const props = defineProps({
  baselineTrace: { type: Object, default: null },
  baselineLabel: { type: String, default: 'Baseline · 默认运行' },
  candidateTrace: { type: Object, default: null },
  candidateLabel: { type: String, default: 'Your Run · 当前运行' },
  comparison: { type: Object, default: null },
  currentStepIndex: { type: Number, default: 0 },
})

const emit = defineEmits(['close', 'jump-step', 'capture-baseline'])

// Extract normalized token curve (% of budget) with clean fallback to steps[]
const extractCurve = (trace) => {
  if (!trace) return []
  if (Array.isArray(trace.tokenCurve) && trace.tokenCurve.length > 0) {
    return trace.tokenCurve.map((pt, idx) => ({
      step: Number(pt.step ?? idx),
      used: Number(pt.used ?? 0),
      budget: Math.max(1, Number(pt.budget ?? trace.config?.contextBudget ?? 32000)),
      pct: Number(pt.pct ?? Math.round((Number(pt.used ?? 0) / Math.max(1, Number(pt.budget ?? 32000))) * 100)),
    }))
  }
  const list = trace.steps || []
  const fallbackBudget = Math.max(1, Number(trace.config?.contextBudget ?? 32000))
  return list.map((s, idx) => {
    const used = Number(s?.tokens?.contextUsed ?? s?.contextTokens ?? 0)
    const budget = Math.max(1, Number(s?.tokens?.contextBudget ?? s?.contextBudget ?? fallbackBudget))
    const pct = s?.contextPct !== undefined ? Number(s.contextPct) : Math.round((used / budget) * 100)
    return { step: idx, used, budget, pct }
  })
}

const baselineCurve = computed(() => extractCurve(props.baselineTrace))
const candidateCurve = computed(() => extractCurve(props.candidateTrace))

// Inline SVG Dual Token Curve Geometry
const SVG_W = 440
const SVG_H = 148
const PAD_L = 38
const PAD_R = 14
const PAD_T = 18
const PAD_B = 22

const totalCurveSteps = computed(() =>
  Math.max(1, baselineCurve.value.length, candidateCurve.value.length)
)

const maxCurvePct = computed(() => {
  const allPcts = [
    ...baselineCurve.value.map((p) => Math.max(0, Number(p.pct) || 0)),
    ...candidateCurve.value.map((p) => Math.max(0, Number(p.pct) || 0)),
  ]
  const peak = allPcts.length ? Math.max(100, ...allPcts) : 100
  if (peak <= 100) return 110
  return Math.ceil((peak + Math.max(10, peak * 0.08)) / 10) * 10
})

const mapX = (idx) => {
  const spanX = SVG_W - PAD_L - PAD_R
  if (totalCurveSteps.value <= 1) return PAD_L + spanX / 2
  return Number((PAD_L + (idx / (totalCurveSteps.value - 1)) * spanX).toFixed(1))
}

const mapY = (pct) => {
  const spanY = SVG_H - PAD_T - PAD_B
  const clamped = Math.max(0, Math.min(maxCurvePct.value, Number(pct) || 0))
  return Number((SVG_H - PAD_B - (clamped / maxCurvePct.value) * spanY).toFixed(1))
}

const baselinePoints = computed(() =>
  baselineCurve.value.map((pt, i) => ({
    idx: i,
    x: mapX(i),
    y: mapY(pt.pct),
    pct: pt.pct,
  }))
)

const candidatePoints = computed(() =>
  candidateCurve.value.map((pt, i) => ({
    idx: i,
    x: mapX(i),
    y: mapY(pt.pct),
    pct: pt.pct,
  }))
)

const toLinePath = (pts) =>
  pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ')

const baselinePath = computed(() => toLinePath(baselinePoints.value))
const candidatePath = computed(() => toLinePath(candidatePoints.value))

const candidateAreaPath = computed(() => {
  const pts = candidatePoints.value
  if (!pts.length) return ''
  const bottomY = SVG_H - PAD_B
  return `${candidatePath.value} L${pts[pts.length - 1].x} ${bottomY} L${pts[0].x} ${bottomY} Z`
})

const budgetLineY = computed(() => mapY(100))

const compactionThresholdPct = computed(() => {
  const raw = Number(props.candidateTrace?.config?.compactionThreshold)
  return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) : 78
})

const compactionEnabled = computed(() => props.candidateTrace?.config?.autoCompaction !== false)

const thresholdLineY = computed(() => mapY(compactionThresholdPct.value))

const divergenceX = computed(() => {
  const idx = props.comparison?.firstDivergenceStep
  if (idx === null || idx === undefined || idx < 0) return null
  return mapX(idx)
})

const hasOverflowPeak = computed(() =>
  candidateCurve.value.some((p) => p.pct > 100) || baselineCurve.value.some((p) => p.pct > 100)
)

const showTopTick = computed(() => maxCurvePct.value > 115)

const showFiftyTick = computed(
  () =>
    Math.abs(mapY(50) - mapY(0)) >= 14 &&
    Math.abs(mapY(50) - budgetLineY.value) >= 14
)

const budgetLabelY = computed(() => {
  const base = budgetLineY.value - 4
  if (compactionEnabled.value && Math.abs(thresholdLineY.value - budgetLineY.value) < 13) {
    return Math.max(PAD_T + 8, base)
  }
  return base
})

const thresholdLabelY = computed(() => {
  if (hasOverflowPeak.value && Math.abs(thresholdLineY.value - budgetLineY.value) < 13) {
    return Math.min(SVG_H - PAD_B - 3, thresholdLineY.value + 10)
  }
  return thresholdLineY.value - 4
})

const metricRows = computed(() => props.comparison?.metrics || [])
const stepDiffRows = computed(() => props.comparison?.stepDiff || [])
const firstDivergenceStep = computed(() => props.comparison?.firstDivergenceStep ?? null)
const candidateStepCount = computed(() => props.candidateTrace?.steps?.length || 0)

const METRIC_DIFF_LABELS = {
  totalSteps: '执行步数',
  modelCalls: '模型调用',
  toolCalls: '工具调用',
  peakContextTokens: '峰值上下文',
  peakContextPct: '峰值水位',
  totalCostUsd: '预估成本',
  totalDurationMs: '累计耗时',
  compactedSavedTokens: '压缩节省',
  retries: '重试次数',
  hitlInterventions: '护栏介入',
  outcome: '最终结局',
}

const localChangedMetricKeys = computed(() => {
  const keys = []
  for (const row of metricRows.value) {
    const key = String(row?.key || '')
    if (!key) continue
    if (key === 'outcome') {
      if (props.comparison?.outcomeChanged || row.baseline !== row.candidate) {
        keys.push(key)
      }
      continue
    }
    const delta = Number(row?.delta)
    if (Number.isFinite(delta)) {
      const eps = key.toLowerCase().includes('cost') ? 1e-6 : 0
      if (Math.abs(delta) > eps) {
        keys.push(key)
      }
    } else if (row?.baseline !== row?.candidate) {
      keys.push(key)
    }
  }
  return keys
})

const localCurveChanged = computed(() => {
  const b = baselineCurve.value
  const c = candidateCurve.value
  if (b.length !== c.length) return true
  for (let i = 0; i < b.length; i += 1) {
    if (Math.round(b[i].pct) !== Math.round(c[i].pct) || b[i].used !== c[i].used) {
      return true
    }
  }
  return false
})

const resolvedStepsIdentical = computed(() => {
  if (typeof props.comparison?.stepsIdentical === 'boolean') {
    return props.comparison.stepsIdentical
  }
  return firstDivergenceStep.value === null
})

const resolvedChangedMetricKeys = computed(() => {
  const merged = []
  const engineKeys = Array.isArray(props.comparison?.changedMetricKeys)
    ? props.comparison.changedMetricKeys
    : []
  for (const k of [...engineKeys, ...localChangedMetricKeys.value]) {
    if (k && !merged.includes(k)) merged.push(k)
  }
  return merged
})

const resolvedCurveChanged = computed(
  () => Boolean(props.comparison?.curveChanged) || localCurveChanged.value
)

const resolvedMetricsChanged = computed(
  () =>
    Boolean(props.comparison?.metricsChanged) ||
    resolvedChangedMetricKeys.value.length > 0 ||
    Boolean(props.comparison?.outcomeChanged)
)

const diffState = computed(() => {
  if (!resolvedStepsIdentical.value && firstDivergenceStep.value !== null) return 'diverged'
  if (!resolvedStepsIdentical.value) return 'diverged'
  if (resolvedMetricsChanged.value || resolvedCurveChanged.value) return 'partial'
  return 'identical'
})

const changedDiffLabelsText = computed(() => {
  const labels = []
  const rowLabelByKey = {}
  for (const row of metricRows.value) {
    if (row?.key && row?.label) {
      rowLabelByKey[row.key] = String(row.label).replace(/\s*\(%\)\s*$/, '')
    }
  }
  for (const key of resolvedChangedMetricKeys.value) {
    const text = METRIC_DIFF_LABELS[key] || rowLabelByKey[key] || key
    if (text && !labels.includes(text)) labels.push(text)
  }
  if (resolvedCurveChanged.value) {
    labels.push('Token 水位曲线')
  }
  return labels.length > 0 ? labels.join(' / ') : '运行指标'
})

const deltaToneClass = (row) => {
  if (!row) return 'delta--neutral'
  if (row.delta === 0 || row.deltaText === '0' || row.deltaText === '无变化' || row.deltaText === '—') {
    return 'delta--neutral'
  }
  if (row.improved === true) return 'delta--good'
  if (row.improved === false) return 'delta--bad'
  if (row.better === 'lower' && typeof row.delta === 'number') {
    return row.delta < 0 ? 'delta--good' : 'delta--bad'
  }
  if (row.better === 'higher' && typeof row.delta === 'number') {
    return row.delta > 0 ? 'delta--good' : 'delta--bad'
  }
  return 'delta--neutral'
}

const formatDeltaDisplay = (row) => {
  if (row.deltaText !== undefined && row.deltaText !== null && row.deltaText !== '') {
    return row.deltaText
  }
  if (typeof row.delta === 'number') {
    if (row.delta === 0) return '0'
    return row.delta > 0 ? `+${row.delta}` : String(row.delta)
  }
  return row.delta ? String(row.delta) : '—'
}

const kindBadgeMeta = (kind) => {
  if (kind === 'changed') return { label: '变更', cls: 'kind--changed' }
  if (kind === 'added') return { label: '+ 新增', cls: 'kind--added' }
  if (kind === 'removed') return { label: '− 移除', cls: 'kind--removed' }
  return { label: '一致', cls: 'kind--same' }
}

const canJumpToRow = (row) =>
  row && row.kind !== 'removed' && row.index >= 0 && row.index < candidateStepCount.value

const handleRowClick = (row) => {
  if (canJumpToRow(row)) {
    emit('jump-step', row.index)
  }
}

const padIdx = (i) => String(i + 1).padStart(2, '0')
</script>

<template>
  <section class="rd-root" role="region" aria-label="运行基线对比分析面板">
    <!-- Top Header Strip -->
    <div class="rd-head">
      <div class="rd-head-left">
        <span class="rd-kicker mono">RUN DIFF · 基线对比</span>
        <span
          v-if="diffState === 'diverged'"
          class="rd-div-pill mono"
        >
          第 {{ (firstDivergenceStep ?? 0) + 1 }} 步开始分叉
        </span>
        <span
          v-else-if="diffState === 'partial'"
          class="rd-partial-pill mono"
        >
          步骤序列相同，但 {{ changedDiffLabelsText }} 不同
        </span>
        <span v-else class="rd-same-pill mono">
          两条轨迹完全一致
        </span>
        <span v-if="comparison?.outcomeChanged" class="rd-outcome-pill mono">
          结局已改变
        </span>
      </div>

      <div class="rd-head-actions">
        <button
          type="button"
          class="rd-action-btn"
          @click="emit('capture-baseline')"
        >
          用当前覆盖基线
        </button>
        <button
          type="button"
          class="rd-close-btn mono"
          aria-label="关闭对比面板"
          @click="emit('close')"
        >
          关闭 (C)
        </button>
      </div>
    </div>

    <!-- Run Labels Strip -->
    <div class="rd-labels mono">
      <div class="rd-label-chip rd-label-chip--base">
        <i class="rd-swatch-base" aria-hidden="true"></i>
        <span>Baseline：{{ baselineLabel }}</span>
      </div>
      <div class="rd-label-chip rd-label-chip--cand">
        <i class="rd-swatch-cand" aria-hidden="true"></i>
        <span>Your Run：{{ candidateLabel }}</span>
      </div>
    </div>

    <!-- Main 2-Column Body (Stacks cleanly < 960px) -->
    <div class="rd-grid">
      <!-- Left Column: Metrics Table + Dual Inline SVG Token Curve -->
      <div class="rd-col">
        <!-- Metrics Diff Table -->
        <div class="rd-card">
          <div class="rd-card-head">
            <h3 class="rd-card-title">关键指标对比</h3>
            <span class="rd-card-sub mono">Baseline vs Your Run</span>
          </div>

          <div class="rd-table-wrap">
            <table class="rd-table">
              <thead>
                <tr>
                  <th>指标</th>
                  <th class="mono">Baseline</th>
                  <th class="mono">Your Run</th>
                  <th class="mono">差值</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in metricRows" :key="row.key || row.label">
                  <td class="rd-td-label">{{ row.label }}</td>
                  <td class="mono rd-td-base">{{ row.baselineText ?? row.baseline }}</td>
                  <td class="mono rd-td-cand">{{ row.candidateText ?? row.candidate }}</td>
                  <td class="mono">
                    <span class="rd-delta-chip" :class="deltaToneClass(row)">
                      {{ formatDeltaDisplay(row) }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Dual Inline SVG Token Curve -->
        <div class="rd-card">
          <div class="rd-card-head">
            <h3 class="rd-card-title">上下文水位双曲线（Token %）</h3>
            <div class="rd-curve-legend mono">
              <span class="rd-leg"><i class="rd-swatch-base"></i>Baseline</span>
              <span class="rd-leg"><i class="rd-swatch-cand"></i>Your Run</span>
            </div>
          </div>

          <div class="rd-svg-wrap">
            <svg
              :viewBox="`0 0 ${SVG_W} ${SVG_H}`"
              class="rd-svg"
              role="img"
              aria-label="Baseline 与 Your Run 上下文水位对比折线图"
            >
              <!-- Y-Axis Gridlines -->
              <line :x1="PAD_L" :x2="SVG_W - PAD_R" :y1="mapY(0)" :y2="mapY(0)" class="rd-grid-line" />
              <line v-if="showFiftyTick" :x1="PAD_L" :x2="SVG_W - PAD_R" :y1="mapY(50)" :y2="mapY(50)" class="rd-grid-line" />
              <line v-if="showTopTick" :x1="PAD_L" :x2="SVG_W - PAD_R" :y1="mapY(maxCurvePct)" :y2="mapY(maxCurvePct)" class="rd-grid-line" />

              <!-- 100% Budget Ceiling Hairline -->
              <line
                :x1="PAD_L"
                :x2="SVG_W - PAD_R"
                :y1="budgetLineY"
                :y2="budgetLineY"
                :class="['rd-budget-line', { 'is-alert': hasOverflowPeak }]"
              />
              <text v-if="showTopTick" :x="PAD_L - 4" :y="mapY(maxCurvePct) + 3" text-anchor="end" class="rd-axis-txt mono">
                {{ maxCurvePct }}%
              </text>
              <text :x="PAD_L - 4" :y="budgetLineY + 3" text-anchor="end" :class="['rd-axis-txt mono', { 'is-alert': hasOverflowPeak }]">100%</text>
              <text v-if="showFiftyTick" :x="PAD_L - 4" :y="mapY(50) + 3" text-anchor="end" class="rd-axis-txt mono">50%</text>
              <text :x="PAD_L - 4" :y="mapY(0) + 3" text-anchor="end" class="rd-axis-txt mono">0%</text>
              <text
                v-if="hasOverflowPeak"
                :x="SVG_W - PAD_R"
                :y="budgetLabelY"
                text-anchor="end"
                class="rd-budget-txt mono"
              >
                100% 预算上限
              </text>

              <!-- Compaction Threshold Hairline -->
              <line
                v-if="compactionEnabled"
                :x1="PAD_L"
                :x2="SVG_W - PAD_R"
                :y1="thresholdLineY"
                :y2="thresholdLineY"
                class="rd-thresh-line"
              />
              <text
                v-if="compactionEnabled"
                :x="SVG_W - PAD_R"
                :y="thresholdLabelY"
                text-anchor="end"
                class="rd-thresh-txt mono"
              >
                压缩阈值 {{ compactionThresholdPct }}%
              </text>

              <!-- First Divergence Vertical Marker -->
              <g v-if="divergenceX !== null">
                <line
                  :x1="divergenceX"
                  :x2="divergenceX"
                  :y1="PAD_T - 4"
                  :y2="SVG_H - PAD_B"
                  class="rd-div-line"
                />
                <text
                  :x="Math.min(SVG_W - 44, Math.max(PAD_L + 22, divergenceX))"
                  :y="PAD_T - 5"
                  text-anchor="middle"
                  class="rd-div-txt mono"
                >
                  分叉 S{{ firstDivergenceStep + 1 }}
                </text>
              </g>

              <!-- Candidate Shaded Area -->
              <path v-if="candidateAreaPath" :d="candidateAreaPath" class="rd-cand-area" />

              <!-- Baseline Dashed Zinc Line -->
              <path v-if="baselinePath" :d="baselinePath" class="rd-base-line" />

              <!-- Candidate Solid Deep Studio Teal Line -->
              <path v-if="candidatePath" :d="candidatePath" class="rd-cand-line" />

              <!-- Baseline Data Points (with exact uncapped tooltips) -->
              <circle
                v-for="pt in baselinePoints"
                :key="`b-${pt.idx}`"
                :cx="pt.x"
                :cy="pt.y"
                r="2.2"
                class="rd-base-pt"
              >
                <title>Baseline Step {{ pt.idx + 1 }}: {{ pt.pct }}%</title>
              </circle>

              <!-- Candidate Data Points -->
              <circle
                v-for="pt in candidatePoints"
                :key="`c-${pt.idx}`"
                :cx="pt.x"
                :cy="pt.y"
                :r="pt.idx === currentStepIndex ? 4.2 : 2.6"
                :class="['rd-cand-pt', { 'is-alert': pt.pct >= 100 }]"
              >
                <title>Your Run Step {{ pt.idx + 1 }}: {{ pt.pct }}%</title>
              </circle>

              <!-- X-Axis Step Labels -->
              <text :x="PAD_L" :y="SVG_H - 5" text-anchor="start" class="rd-axis-txt mono">S01</text>
              <text :x="SVG_W - PAD_R" :y="SVG_H - 5" text-anchor="end" class="rd-axis-txt mono">
                S{{ String(totalCurveSteps).padStart(2, '0') }}
              </text>
            </svg>
          </div>
        </div>
      </div>

      <!-- Right Column: Step-by-Step Diff List -->
      <div class="rd-col">
        <div class="rd-card rd-card--steps">
          <div class="rd-card-head">
            <h3 class="rd-card-title">步骤轨迹逐项对比</h3>
            <span class="rd-card-sub">点击任意步骤可立即跳转检视</span>
          </div>

          <div class="rd-step-list" role="list">
            <button
              v-for="row in stepDiffRows"
              :key="row.index"
              type="button"
              role="listitem"
              class="rd-step-row"
              :class="[
                `is-${row.kind}`,
                {
                  'is-divergence': firstDivergenceStep === row.index,
                  'is-current': canJumpToRow(row) && row.index === currentStepIndex,
                },
              ]"
              :disabled="!canJumpToRow(row)"
              @click="handleRowClick(row)"
            >
              <div class="rd-step-top">
                <span class="rd-step-idx mono">{{ padIdx(row.index) }}</span>
                <span class="rd-kind-pill mono" :class="kindBadgeMeta(row.kind).cls">
                  {{ kindBadgeMeta(row.kind).label }}
                </span>
                <span v-if="firstDivergenceStep === row.index" class="rd-first-tag mono">
                  首次分叉点
                </span>
              </div>

              <div class="rd-step-titles">
                <template v-if="row.kind === 'changed'">
                  <div class="rd-title-line rd-title-line--base">
                    <span class="mono">Base</span>
                    <span>{{ row.baselineTitle }}</span>
                  </div>
                  <div class="rd-title-line rd-title-line--cand">
                    <span class="mono">Run</span>
                    <span>{{ row.candidateTitle }}</span>
                  </div>
                </template>
                <template v-else-if="row.kind === 'removed'">
                  <div class="rd-title-line rd-title-line--removed">
                    {{ row.baselineTitle }}
                  </div>
                </template>
                <template v-else>
                  <div class="rd-title-line">
                    {{ row.candidateTitle || row.baselineTitle }}
                  </div>
                </template>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.rd-root {
  background-color: var(--surface-canvas, #f9fafb);
  border-bottom: 1px solid var(--border-strong, #d4d4d8);
  padding: 12px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.rd-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.rd-head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.rd-kicker {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--ink-primary, #18181b);
}

.rd-div-pill,
.rd-partial-pill {
  font-size: 0.69rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.32));
  color: var(--accent-primary, #0f766e);
}

.rd-partial-pill {
  background-color: var(--surface-card, #ffffff);
  border-color: var(--accent-primary, #0f766e);
}

.rd-same-pill {
  font-size: 0.69rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-muted, #71717a);
}

.rd-outcome-pill {
  font-size: 0.69rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background-color: var(--risk-bg, #fff1f2);
  border: 1px solid rgba(190, 18, 60, 0.3);
  color: #be123c;
}

.rd-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.rd-action-btn,
.rd-close-btn {
  min-height: 32px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-primary, #18181b);
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
}

.rd-action-btn:hover,
.rd-close-btn:hover {
  background-color: var(--surface-subtle, #f4f4f5);
}

/* Labels Strip */
.rd-labels {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  font-size: 0.71rem;
  color: var(--ink-secondary, #52525b);
}

.rd-label-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 6px;
  background-color: var(--surface-card, #ffffff);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.9));
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rd-swatch-base {
  display: inline-block;
  width: 14px;
  height: 0;
  border-top: 2px dashed #71717a;
  flex: none;
}

.rd-swatch-cand {
  display: inline-block;
  width: 14px;
  height: 2.5px;
  border-radius: 2px;
  background-color: #0f766e;
  flex: none;
}

/* 2-Column Layout */
.rd-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  gap: 12px;
  align-items: start;
  min-width: 0;
}

.rd-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.rd-card {
  border-radius: 10px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.92));
  background-color: var(--surface-card, #ffffff);
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
}

.rd-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.rd-card-title {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--ink-primary, #18181b);
  margin: 0;
}

.rd-card-sub {
  font-size: 0.69rem;
  color: var(--ink-muted, #71717a);
}

/* Metrics Table */
.rd-table-wrap {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.rd-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.75rem;
}

.rd-table th {
  text-align: left;
  padding: 5px 6px;
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--ink-muted, #71717a);
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.9));
  white-space: nowrap;
}

.rd-table td {
  padding: 6px 6px;
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.6));
  vertical-align: middle;
}

.rd-table tbody tr:last-child td {
  border-bottom: none;
}

.rd-td-label {
  font-weight: 600;
  color: var(--ink-primary, #18181b);
  white-space: nowrap;
}

.rd-td-base {
  color: var(--ink-muted, #71717a);
}

.rd-td-cand {
  color: var(--ink-primary, #18181b);
  font-weight: 700;
}

.rd-delta-chip {
  display: inline-block;
  font-size: 0.68rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 5px;
  white-space: nowrap;
}

.delta--good {
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
}

.delta--bad {
  background-color: var(--risk-bg, #fff1f2);
  color: #be123c;
}

.delta--neutral {
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-muted, #71717a);
}

/* Dual SVG Token Curve */
.rd-curve-legend {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 0.67rem;
  color: var(--ink-muted, #71717a);
}

.rd-leg {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.rd-svg-wrap {
  width: 100%;
  border-radius: 8px;
  background-color: var(--surface-canvas, #f9fafb);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  padding: 4px;
  overflow: hidden;
}

.rd-svg {
  width: 100%;
  height: auto;
  display: block;
}

.rd-grid-line {
  stroke: rgba(212, 212, 216, 0.65);
  stroke-width: 1;
}

.rd-budget-line {
  stroke: rgba(113, 113, 122, 0.55);
  stroke-width: 1.1;
  stroke-dasharray: 4 3;
}

.rd-budget-line.is-alert {
  stroke: rgba(190, 18, 60, 0.65);
}

.rd-thresh-line {
  stroke: rgba(15, 118, 110, 0.42);
  stroke-width: 1;
  stroke-dasharray: 2 3;
}

.rd-thresh-txt {
  font-size: 8.5px;
  fill: #0f766e;
  font-weight: 600;
}

.rd-axis-txt {
  font-size: 8.5px;
  fill: #71717a;
}

.rd-axis-txt.is-alert,
.rd-budget-txt {
  font-size: 8.5px;
  font-weight: 700;
  fill: #be123c;
}

.rd-div-line {
  stroke: rgba(190, 18, 60, 0.52);
  stroke-width: 1.2;
  stroke-dasharray: 2 2;
}

.rd-div-txt {
  font-size: 8.5px;
  font-weight: 700;
  fill: #be123c;
}

.rd-cand-area {
  fill: rgba(15, 118, 110, 0.08);
}

.rd-base-line {
  fill: none;
  stroke: #71717a;
  stroke-width: 1.7;
  stroke-dasharray: 5 3;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.rd-cand-line {
  fill: none;
  stroke: #0f766e;
  stroke-width: 2.1;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.rd-base-pt {
  fill: #71717a;
  stroke: #ffffff;
  stroke-width: 1;
}

.rd-cand-pt {
  fill: #0f766e;
  stroke: #ffffff;
  stroke-width: 1.2;
}

.rd-cand-pt.is-alert {
  fill: #be123c;
}

/* Step Diff List */
.rd-step-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-height: 368px;
  overflow-y: auto;
  padding-right: 2px;
  min-width: 0;
}

.rd-step-row {
  width: 100%;
  text-align: left;
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.85));
  background-color: var(--surface-canvas, #f9fafb);
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.rd-step-row:hover:not(:disabled) {
  border-color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
}

.rd-step-row:disabled {
  cursor: default;
  opacity: 0.72;
}

.rd-step-row.is-divergence {
  border-left: 3px solid #be123c;
}

.rd-step-row.is-added {
  border-left: 3px solid var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
}

.rd-step-row.is-removed {
  border-left: 3px solid #be123c;
  background-color: var(--risk-bg, #fff1f2);
}

.rd-step-row.is-current {
  border-color: var(--accent-primary, #0f766e);
  box-shadow: inset 0 0 0 1px rgba(15, 118, 110, 0.14);
}

.rd-step-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.rd-step-idx {
  font-size: 0.68rem;
  font-weight: 700;
  color: var(--ink-muted, #71717a);
}

.rd-kind-pill {
  font-size: 0.63rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
}

.kind--same {
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-muted, #71717a);
}

.kind--changed {
  background-color: #18181b;
  color: #ffffff;
}

.kind--added {
  background-color: var(--accent-primary, #0f766e);
  color: #ffffff;
}

.kind--removed {
  background-color: #be123c;
  color: #ffffff;
}

.rd-first-tag {
  font-size: 0.63rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
  background-color: var(--risk-bg, #fff1f2);
  border: 1px solid rgba(190, 18, 60, 0.28);
  color: #be123c;
}

.rd-step-titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.rd-title-line {
  font-size: 0.76rem;
  line-height: 1.42;
  color: var(--ink-primary, #18181b);
  word-break: break-word;
}

.rd-title-line--base {
  display: flex;
  align-items: baseline;
  gap: 6px;
  color: var(--ink-muted, #71717a);
  text-decoration: line-through;
}

.rd-title-line--cand {
  display: flex;
  align-items: baseline;
  gap: 6px;
  color: var(--accent-primary, #0f766e);
  font-weight: 600;
}

.rd-title-line--base .mono,
.rd-title-line--cand .mono {
  font-size: 0.64rem;
  font-weight: 700;
  flex: none;
}

.rd-title-line--removed {
  color: #be123c;
  text-decoration: line-through;
}

.rd-root button:focus-visible {
  outline: 2px solid var(--accent-primary, #0f766e);
  outline-offset: 2px;
}

@media (max-width: 959px) {
  .rd-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .rd-step-list {
    max-height: 300px;
  }
}

@media (max-width: 768px) {
  .rd-root {
    padding-left: 12px;
    padding-right: 12px;
  }

  .rd-action-btn,
  .rd-close-btn,
  .rd-step-row {
    min-height: 44px;
  }
}
</style>
