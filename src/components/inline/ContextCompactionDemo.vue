<script setup>
import { ref, computed } from 'vue'

const round = ref(4) // 1..6
const compactionOn = ref(true)
const thresholdPct = ref(80) // 60 | 70 | 80 | 90
const budgetTokens = ref(16000) // 8000 | 16000 | 32000

const THRESHOLD_OPTIONS = [60, 70, 80, 90]
const BUDGET_OPTIONS = [
  { value: 8000, label: '8k' },
  { value: 16000, label: '16k' },
  { value: 32000, label: '32k' },
]

const ROUND_TEMPLATES = [
  {
    r: 1,
    short: '读目录与定位',
    turnsDelta: 1600,
    logsOn: 640,
    logsOff: 640,
  },
  {
    r: 2,
    short: '局部修改源码',
    turnsDelta: 1760,
    logsOn: 480,
    logsOff: 640,
  },
  {
    r: 3,
    short: '跑测产出 3,200 行日志',
    turnsDelta: 1600,
    logsOn: 2560,
    logsOff: 4640,
  },
  {
    r: 4,
    short: '定位空指针并二次修改',
    turnsDelta: 2560,
    logsOn: 960,
    logsOff: 1600,
  },
  {
    r: 5,
    short: '边界复测与回归验证',
    turnsDelta: 1920,
    logsOn: 800,
    logsOff: 1280,
  },
  {
    r: 6,
    short: '终检放行并交付',
    turnsDelta: 1600,
    logsOn: 480,
    logsOff: 1440,
  },
]

const formatK = (tokens) => `${(tokens / 1000).toFixed(1)}k`

const simulation = computed(() => {
  const budget = budgetTokens.value
  const thresh = thresholdPct.value
  const enabled = compactionOn.value

  const systemTokens = 1280
  let summaryTokens = 0
  let turnsTokens = 0
  let logsTokens = 0
  let compactions = 0
  let hasOverflow = false
  let hasRot = false

  const rounds = []

  for (const tpl of ROUND_TEMPLATES) {
    if (hasOverflow) {
      // Once overflowed, subsequent rounds remain in aborted overflow state
      const prev = rounds[rounds.length - 1]
      rounds.push({
        ...prev,
        r: tpl.r,
        label: `第 ${tpl.r} 轮 · 任务已因溢出中断`,
        compactedHere: false,
        prePct: prev.totalPct,
        event: `上一轮已触发 HTTP 400 context_length_exceeded，主循环中止。需调低压缩阈值、开启治理或扩大至 ${budget === 8000 ? '16k' : '32k'} 预算后重跑。`,
      })
      continue
    }

    turnsTokens += tpl.turnsDelta
    logsTokens += enabled ? tpl.logsOn : tpl.logsOff

    const preTotal = systemTokens + summaryTokens + turnsTokens + logsTokens
    const prePct = Math.round((preTotal / budget) * 100)

    let compactedHere = false
    let status = 'HEALTHY'
    let tone = 'teal'
    let event = ''
    let survived = []

    if (prePct > 100) {
      hasOverflow = true
      status = 'OVERFLOW 400'
      tone = 'rose'
      if (enabled) {
        event = `单轮突发溢出（${formatK(preTotal)} / ${formatK(budget)}，${prePct}%）：上一轮未达 ${thresh}% 阈值未能提前压缩，本轮新增载荷直接冲破 ${formatK(budget)} 硬上限，返回 HTTP 400。`
      } else {
        event = `关闭治理导致窗口溢出（${formatK(preTotal)} / ${formatK(budget)}，${prePct}%）：未卸载的 3,200 行日志与旧轨迹持续堆积，触发 HTTP 400 context_length_exceeded。`
      }
      survived = [
        '任务中途中断 · 半成品残留在工作区',
        enabled ? `建议：将阈值降至 ≤ 70% 或扩大预算至 ${budget === 8000 ? '16k' : '32k'}` : '建议：开启自动压缩与大输出卸载',
      ]
    } else if (enabled && prePct >= thresh) {
      compactedHere = true
      compactions += 1
      // Deterministic compaction: fold older history into compact structured summary + keep recent turn
      summaryTokens = Math.min(2080, Math.round(budget * 0.14) + Math.min(compactions * 160, 480))
      turnsTokens = Math.round(tpl.turnsDelta * 0.65)
      logsTokens = 320

      const postTotal = systemTokens + summaryTokens + turnsTokens + logsTokens
      const postPct = Math.round((postTotal / budget) * 100)

      if (prePct >= 90) {
        hasRot = true
        status = 'LATE COMPACT · ROT'
        tone = 'rose'
        event = `触及 ${thresh}% 阈值（压缩前已飙至 ${prePct}%）：虽然紧急折叠回 ${postPct}%，但压缩前已进入 ≥90% 注意力衰退区（Context Rot），建议把阈值调低至 70%–80%。`
      } else {
        status = 'COMPACTED'
        tone = 'teal'
        event = `第 ${tpl.r} 轮组装前探测到水位 ${prePct}% ≥ ${thresh}% 阈值：Compactor 将旧轨迹折叠为结构化 Summary 块并保留 tool_use 配对边界，水位回落至 ${postPct}%（${formatK(postTotal)}）。`
      }
      survived = [
        'System 不可变护栏与任务契约（原样保留）',
        '已核实路径与行号：src/auth.ts:42、auth.spec.ts:67',
        '未解决失败项与 .harness-logs/step-03.log 指针',
        `累计压缩 ${compactions} 次`,
      ]
    } else {
      if (prePct >= 80) {
        hasRot = true
        status = !enabled && tpl.r === 3 ? 'NOISE SPIKE' : 'CONTEXT ROT'
        tone = 'rose'
        event = enabled
          ? `当前占用 ${prePct}%（${formatK(preTotal)} / ${formatK(budget)}）：虽尚未触及 ${thresh}% 压缩阈值，但已越过 80% 注意力甜点区，模型遗忘早期约束的风险显著上升。`
          : `关闭治理状态下占用升至 ${prePct}%（${formatK(preTotal)} / ${formatK(budget)}）：海量日志噪音稀释关键约束，模型出现 Context Rot 与重复修改倾向。`
        survived = [
          '注意力信噪比下降（≥ 80% 警戒区）',
          enabled ? `距 ${thresh}% 自动压缩仅差 ${Math.max(1, thresh - prePct)}%` : '无压缩保护 · 下一轮面临硬溢出',
        ]
      } else if (tpl.r === 3 && enabled) {
        status = 'OFFLOADED'
        tone = 'teal'
        event = `大输出卸载生效：3,200 行测试原文落盘至 .harness-logs/step-03.log，窗口仅回填头尾堆栈与指针，水位控制在 ${prePct}%（${formatK(preTotal)}）。`
        survived = ['System 约束', '日志指针 .harness-logs/step-03.log', '关键报错：auth.spec.ts:67 TypeError']
      } else if (tpl.r === 3 && !enabled) {
        status = 'NOISE SPIKE'
        tone = 'rose'
        event = `未启用大输出卸载：3,200 行日志直灌窗口，单轮暴增 ${formatK(tpl.logsOff)} tokens，总水位跃升至 ${prePct}%。`
        survived = ['被冗长日志淹没的 System 约束', '未裁剪原始堆栈']
      } else if (tpl.r === 6) {
        status = 'DELIVERED'
        tone = 'teal'
        event = `全流程未越过硬上限，第 6 轮稳定在 ${prePct}%（${formatK(preTotal)} / ${formatK(budget)}），累计压缩 ${compactions} 次，终检放行并干净交付。`
        survived = ['完整交付结论', '可回放 JSONL 轨迹与外部日志原文']
      } else {
        status = 'HEALTHY'
        tone = 'teal'
        event =
          tpl.r === 1
            ? `稳定前缀（System + 4 工具，${formatK(systemTokens)}）命中缓存；当前占用 ${prePct}%，窗口清爽。`
            : `第 ${tpl.r} 轮推进正常，当前水位 ${prePct}%（${formatK(preTotal)} / ${formatK(budget)}），处于高信噪比工作区间。`
        survived = ['System 约束与工具契约', '近期精准工具观察记录']
      }
    }

    const totalTokens = systemTokens + summaryTokens + turnsTokens + logsTokens
    const totalPct = Math.round((totalTokens / budget) * 100)

    rounds.push({
      r: tpl.r,
      short: tpl.short,
      label: `第 ${tpl.r} 轮 · ${tpl.short}`,
      systemTokens,
      summaryTokens,
      turnsTokens,
      logsTokens,
      totalTokens,
      totalPct,
      prePct,
      compactedHere,
      systemPct: Math.round((systemTokens / budget) * 100),
      summaryPct: Math.round((summaryTokens / budget) * 100),
      turnsPct: Math.round((turnsTokens / budget) * 100),
      logsPct: Math.round((logsTokens / budget) * 100),
      status,
      tone,
      event,
      survived,
    })
  }

  const peakPct = Math.max(...rounds.map((x) => Math.max(x.totalPct, x.prePct)))
  const outcomeKind = hasOverflow ? 'overflow' : hasRot ? 'rot' : 'healthy'
  const outcomeLabel = hasOverflow
    ? '窗口溢出 · HTTP 400'
    : hasRot
      ? '触发 Context Rot 告警'
      : '健康闭环 · 无溢出'

  return {
    rounds,
    compactions,
    peakPct,
    hasOverflow,
    hasRot,
    outcomeKind,
    outcomeLabel,
  }
})

const current = computed(() => simulation.value.rounds[round.value - 1] || simulation.value.rounds[0])

const displayPct = (tokens) => {
  const denom = Math.max(budgetTokens.value, current.value.totalTokens)
  return `${Math.max(0, (tokens / denom) * 100)}%`
}

const thresholdMarkerLeft = computed(() => {
  const denom = Math.max(budgetTokens.value, current.value.totalTokens)
  const pctOnBar = ((budgetTokens.value * (thresholdPct.value / 100)) / denom) * 100
  return `${Math.min(96, Math.max(10, pctOnBar))}%`
})

// SVG Sparkline coordinates (600 x 134, plotting 0%..130% vertically)
const CHART_W = 600
const CHART_H = 134
const PAD_L = 44
const PAD_R = 24
const PAD_T = 16
const PAD_B = 26
const Y_MAX = 130

const xForRound = (r) => PAD_L + ((r - 1) / 5) * (CHART_W - PAD_L - PAD_R)
const yForPct = (pct) => {
  const clamped = Math.min(Y_MAX, Math.max(0, pct))
  return PAD_T + (1 - clamped / Y_MAX) * (CHART_H - PAD_T - PAD_B)
}

const chartPoints = computed(() =>
  simulation.value.rounds.map((item) => ({
    r: item.r,
    x: xForRound(item.r),
    y: yForPct(item.totalPct),
    preY: yForPct(item.prePct),
    pct: item.totalPct,
    prePct: item.prePct,
    compactedHere: item.compactedHere,
    tone: item.tone,
  }))
)

const polylineStr = computed(() =>
  chartPoints.value.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')
)

const areaStr = computed(() => {
  const pts = chartPoints.value
  if (!pts.length) return ''
  const baseY = yForPct(0).toFixed(1)
  const firstX = pts[0].x.toFixed(1)
  const lastX = pts[pts.length - 1].x.toFixed(1)
  return `${firstX},${baseY} ${polylineStr.value} ${lastX},${baseY}`
})
</script>

<template>
  <figure class="inline-lab compaction-lab" aria-label="交互演示：上下文窗口水位、可调压缩阈值与预算上限对比">
    <div class="lab-header">
      <div>
        <span class="editorial-kicker mono">INLINE LAB · CONTEXT WINDOW &amp; COMPACTION</span>
        <h4 class="lab-title">调节预算、压缩阈值与轮次：亲测水位曲线何时回落、何时溢出</h4>
      </div>

      <div class="toggle-group" role="group" aria-label="切换自动压缩与卸载开关">
        <button
          type="button"
          class="toggle-btn"
          :aria-pressed="compactionOn"
          :class="{ 'is-on': compactionOn }"
          @click="compactionOn = true"
        >
          自动压缩 &amp; 卸载 ON
        </button>
        <button
          type="button"
          class="toggle-btn"
          :aria-pressed="!compactionOn"
          :class="{ 'is-off': !compactionOn }"
          @click="compactionOn = false"
        >
          关闭治理 OFF
        </button>
      </div>
    </div>

    <!-- Adjustable Knobs: Budget + Compaction Threshold + Live Outcome Summary -->
    <div class="knobs-strip">
      <div class="knob-group">
        <span class="knob-label mono">上下文预算 · BUDGET</span>
        <div class="knob-pills" role="radiogroup" aria-label="选择上下文窗口预算">
          <button
            v-for="b in BUDGET_OPTIONS"
            :key="b.value"
            type="button"
            role="radio"
            :aria-checked="budgetTokens === b.value"
            class="k-pill mono"
            :class="{ 'is-active': budgetTokens === b.value }"
            @click="budgetTokens = b.value"
          >
            {{ b.label }}
          </button>
        </div>
      </div>

      <div class="knob-group">
        <span class="knob-label mono">压缩触发阈值 · THRESHOLD</span>
        <div class="knob-pills" role="radiogroup" aria-label="选择压缩触发阈值">
          <button
            v-for="th in THRESHOLD_OPTIONS"
            :key="th"
            type="button"
            role="radio"
            :aria-checked="thresholdPct === th"
            :disabled="!compactionOn"
            class="k-pill mono"
            :class="{
              'is-active': compactionOn && thresholdPct === th,
              'is-warn-sel': compactionOn && thresholdPct === th && th >= 90,
            }"
            @click="thresholdPct = th"
          >
            {{ th }}%
          </button>
        </div>
      </div>

      <div class="kpi-summary" :class="`is-${simulation.outcomeKind}`">
        <span class="kpi-badge mono">{{ simulation.outcomeLabel }}</span>
        <span class="kpi-meta mono">
          峰值 {{ simulation.peakPct }}% · 压缩 {{ simulation.compactions }} 次
        </span>
      </div>
    </div>

    <!-- Round Stepper + Range Slider -->
    <div class="round-controls">
      <div class="round-pills" role="tablist" aria-label="选择执行轮次">
        <button
          v-for="item in simulation.rounds"
          :key="item.r"
          type="button"
          role="tab"
          :aria-selected="round === item.r"
          class="r-pill mono"
          :class="{
            'is-active': round === item.r,
            'is-warn': item.tone === 'rose' && round === item.r,
            'has-dot-rose': item.tone === 'rose' && round !== item.r,
          }"
          @click="round = item.r"
        >
          R{{ item.r }}
        </button>
      </div>
      <label class="slider-wrap">
        <span class="sr-only">拖动选择轮次（第 1 轮到第 6 轮）</span>
        <input
          v-model.number="round"
          type="range"
          min="1"
          max="6"
          step="1"
          class="round-slider"
        />
      </label>
    </div>

    <!-- Dynamic 6-Round Waterline Curve SVG -->
    <div class="waterline-card">
      <div class="waterline-head">
        <span class="waterline-title mono">R1–R6 水位轨迹 · WATERLINE CURVE</span>
        <span class="waterline-sub mono">
          {{ compactionOn ? `阈值线 ${thresholdPct}% · 预算 ${formatK(budgetTokens)}` : `治理关闭 · 预算 ${formatK(budgetTokens)}` }}
        </span>
      </div>
      <svg
        :viewBox="`0 0 ${CHART_W} ${CHART_H}`"
        class="waterline-svg"
        role="img"
        :aria-label="`6 轮上下文水位曲线：峰值 ${simulation.peakPct}%，结局 ${simulation.outcomeLabel}`"
      >
        <!-- 100% hard overflow ceiling -->
        <line
          :x1="PAD_L"
          :y1="yForPct(100)"
          :x2="CHART_W - PAD_R"
          :y2="yForPct(100)"
          class="wl-ceiling"
        />
        <text :x="PAD_L - 6" :y="yForPct(100) + 3" text-anchor="end" class="wl-axis wl-axis--rose">
          100%
        </text>

        <!-- Dynamic compaction threshold line -->
        <line
          v-if="compactionOn"
          :x1="PAD_L"
          :y1="yForPct(thresholdPct)"
          :x2="CHART_W - PAD_R"
          :y2="yForPct(thresholdPct)"
          class="wl-threshold"
        />
        <text
          v-if="compactionOn"
          :x="PAD_L - 6"
          :y="yForPct(thresholdPct) + 3"
          text-anchor="end"
          class="wl-axis wl-axis--teal"
        >
          {{ thresholdPct }}%
        </text>

        <!-- 0% baseline -->
        <line
          :x1="PAD_L"
          :y1="yForPct(0)"
          :x2="CHART_W - PAD_R"
          :y2="yForPct(0)"
          class="wl-base"
        />
        <text :x="PAD_L - 6" :y="yForPct(0) + 3" text-anchor="end" class="wl-axis">0%</text>

        <!-- Shaded area + line -->
        <polygon
          :points="areaStr"
          class="wl-area"
          :class="simulation.outcomeKind === 'healthy' ? 'is-teal' : 'is-rose'"
        />
        <polyline
          :points="polylineStr"
          class="wl-line"
          :class="simulation.outcomeKind === 'healthy' ? 'is-teal' : 'is-rose'"
        />

        <!-- Compaction pre-drop vertical dashed cue + clickable nodes -->
        <g v-for="pt in chartPoints" :key="pt.r">
          <line
            v-if="pt.compactedHere"
            :x1="pt.x"
            :y1="pt.preY"
            :x2="pt.x"
            :y2="pt.y"
            class="wl-drop"
          />
          <circle
            v-if="pt.compactedHere"
            :cx="pt.x"
            :cy="pt.preY"
            r="3"
            class="wl-pre-dot"
          />
          <circle
            :cx="pt.x"
            :cy="pt.y"
            :r="round === pt.r ? 6 : 4"
            class="wl-dot"
            :class="{
              'is-rose': pt.tone === 'rose',
              'is-current': round === pt.r,
            }"
            @click="round = pt.r"
          />
          <text
            :x="pt.x"
            :y="Math.max(12, pt.y - 9)"
            text-anchor="middle"
            class="wl-val"
            :class="{ 'is-rose': pt.tone === 'rose', 'is-current': round === pt.r }"
          >
            {{ pt.pct }}%
          </text>
          <text
            :x="pt.x"
            :y="CHART_H - 7"
            text-anchor="middle"
            class="wl-x-label"
            :class="{ 'is-current': round === pt.r }"
          >
            R{{ pt.r }}
          </text>
        </g>
      </svg>
    </div>

    <!-- Context Window Bar Meter with Dynamic Threshold -->
    <div class="meter-panel">
      <div class="meter-top">
        <span class="meter-label">{{ current.label }}</span>
        <span
          class="meter-pct mono"
          :class="current.tone === 'rose' ? 'is-rose' : 'is-teal'"
        >
          {{ formatK(current.totalTokens) }} / {{ formatK(budgetTokens) }} · {{ current.totalPct }}% · {{ current.status }}
        </span>
      </div>

      <div class="bar-frame">
        <div class="bar-track" :class="{ 'is-overflow': current.totalPct > 100 }">
          <span
            class="seg seg--system"
            :style="{ width: displayPct(current.systemTokens) }"
            title="System + Tools 固定前缀"
          />
          <span
            v-if="current.summaryTokens > 0"
            class="seg seg--summary"
            :style="{ width: displayPct(current.summaryTokens) }"
            title="结构化压缩摘要 + 文件指针"
          />
          <span
            class="seg seg--turns"
            :style="{ width: displayPct(current.turnsTokens) }"
            title="对话轮次与工具轨迹"
          />
          <span
            class="seg seg--logs"
            :class="{ 'is-bloat': (!compactionOn && current.logsTokens >= 4000) || current.totalPct > 100 }"
            :style="{ width: displayPct(current.logsTokens) }"
            title="Shell / 测试输出日志"
          />
        </div>
        <!-- Dynamic threshold marker -->
        <div v-if="compactionOn" class="threshold-line" :style="{ left: thresholdMarkerLeft }">
          <span class="threshold-tag mono">{{ thresholdPct }}% 压缩阈值</span>
        </div>
      </div>

      <div class="meter-legend">
        <span class="lg-item"><i class="dot dot--sys" />System + Tools ({{ formatK(current.systemTokens) }})</span>
        <span v-if="current.summaryTokens > 0" class="lg-item">
          <i class="dot dot--sum" />压缩摘要块 ({{ formatK(current.summaryTokens) }})
        </span>
        <span class="lg-item"><i class="dot dot--turns" />历史轮次 ({{ formatK(current.turnsTokens) }})</span>
        <span class="lg-item">
          <i class="dot" :class="(!compactionOn && current.logsTokens >= 4000) || current.totalPct > 100 ? 'dot--bloat' : 'dot--logs'" />
          Shell 日志 ({{ formatK(current.logsTokens) }})
        </span>
      </div>
    </div>

    <!-- Live Explanation & What Survived Compaction -->
    <figcaption
      class="compaction-readout"
      :class="current.tone === 'rose' ? 'is-rose' : 'is-teal'"
      aria-live="polite"
    >
      <p class="event-text">{{ current.event }}</p>
      <div class="survived-strip">
        <span class="survived-kicker mono">
          {{ current.tone === 'rose' ? 'DIAGNOSTIC · 风险与补救诊断' : 'MUST SURVIVE · 当前窗口核心保活信息' }}
        </span>
        <ul class="survived-chips">
          <li v-for="(item, idx) in current.survived" :key="idx">{{ item }}</li>
        </ul>
      </div>
    </figcaption>
  </figure>
</template>

<style scoped>
.compaction-lab {
  margin: 24px 0 32px;
  padding: 20px 22px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  min-width: 0;
  max-width: 100%;
}

.lab-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  margin-bottom: 14px;
}

.lab-title {
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin: 4px 0 0;
}

.toggle-group {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  gap: 4px;
  max-width: 100%;
}

.toggle-btn {
  min-height: 44px;
  padding: 6px 12px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-secondary);
  font-size: 0.79rem;
  font-weight: 600;
}

.toggle-btn.is-on {
  background-color: var(--accent-primary);
  color: #ffffff;
}

.toggle-btn.is-off {
  background-color: #be123c;
  color: #ffffff;
}

/* Knobs Row */
.knobs-strip {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr);
  gap: 12px 16px;
  align-items: end;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 14px;
}

.knob-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.knob-label {
  font-size: 0.67rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: var(--ink-muted);
}

.knob-pills {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 5px;
}

.k-pill {
  min-width: 46px;
  min-height: 44px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-secondary);
  font-size: 0.78rem;
  font-weight: 700;
}

.k-pill:hover:not(:disabled) {
  color: var(--ink-primary);
  border-color: var(--ink-primary);
}

.k-pill:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.k-pill.is-active {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.k-pill.is-warn-sel {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
}

.kpi-summary {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 4px;
  padding: 8px 12px;
  border-radius: 6px;
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  min-height: 44px;
}

.kpi-summary.is-rot,
.kpi-summary.is-overflow {
  background-color: var(--risk-bg);
  border-color: var(--risk-border);
}

.kpi-badge {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--accent-primary);
}

.kpi-summary.is-rot .kpi-badge,
.kpi-summary.is-overflow .kpi-badge {
  color: var(--risk-ink);
}

.kpi-meta {
  font-size: 0.69rem;
  color: var(--ink-secondary);
}

/* Round controls */
.round-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.round-pills {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}

.r-pill {
  position: relative;
  min-width: 44px;
  min-height: 44px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.78rem;
  font-weight: 700;
}

.r-pill.has-dot-rose::after {
  content: '';
  position: absolute;
  top: 5px;
  right: 5px;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background-color: #be123c;
}

.r-pill.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
}

.r-pill.is-warn {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
}

.slider-wrap {
  flex: 1 1 180px;
  display: flex;
  align-items: center;
  min-width: 0;
}

.round-slider {
  width: 100%;
  accent-color: var(--accent-primary);
  cursor: pointer;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

/* Waterline Sparkline */
.waterline-card {
  padding: 12px 14px 8px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 12px;
}

.waterline-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.waterline-title {
  font-size: 0.69rem;
  font-weight: 700;
  color: var(--ink-primary);
  letter-spacing: 0.04em;
}

.waterline-sub {
  font-size: 0.69rem;
  color: var(--ink-muted);
}

.waterline-svg {
  width: 100%;
  height: auto;
  display: block;
}

.wl-ceiling {
  stroke: #be123c;
  stroke-width: 1.2;
  stroke-dasharray: 4 3;
}

.wl-threshold {
  stroke: #0f766e;
  stroke-width: 1.2;
  stroke-dasharray: 3 3;
}

.wl-base {
  stroke: #d4d4d8;
  stroke-width: 1;
}

.wl-area.is-teal {
  fill: rgba(15, 118, 110, 0.09);
}

.wl-area.is-rose {
  fill: rgba(190, 18, 60, 0.09);
}

.wl-line {
  fill: none;
  stroke-width: 2.3;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.wl-line.is-teal {
  stroke: #0f766e;
}

.wl-line.is-rose {
  stroke: #be123c;
}

.wl-drop {
  stroke: #0f766e;
  stroke-width: 1.3;
  stroke-dasharray: 2 2;
}

.wl-pre-dot {
  fill: #ffffff;
  stroke: #0f766e;
  stroke-width: 1.4;
}

.wl-dot {
  fill: #0f766e;
  stroke: #ffffff;
  stroke-width: 2;
  cursor: pointer;
}

.wl-dot.is-rose {
  fill: #be123c;
}

.wl-dot.is-current {
  stroke: #18181b;
  stroke-width: 2.2;
}

.wl-axis {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  fill: #71717a;
}

.wl-axis--rose {
  fill: #be123c;
  font-weight: 700;
}

.wl-axis--teal {
  fill: #0f766e;
  font-weight: 700;
}

.wl-val {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9.5px;
  font-weight: 600;
  fill: #52525b;
}

.wl-val.is-rose {
  fill: #be123c;
  font-weight: 700;
}

.wl-val.is-current {
  fill: #18181b;
  font-weight: 700;
}

.wl-x-label {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9.5px;
  fill: #71717a;
}

.wl-x-label.is-current {
  fill: #18181b;
  font-weight: 700;
}

/* Stacked Meter */
.meter-panel {
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 14px;
}

.meter-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 24px;
}

.meter-label {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.meter-pct {
  font-size: 0.74rem;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: var(--radius-pill);
}

.meter-pct.is-teal {
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
}

.meter-pct.is-rose {
  color: var(--risk-ink);
  background-color: var(--risk-bg);
  border: 1px solid var(--risk-border);
}

.bar-frame {
  position: relative;
  margin-bottom: 12px;
}

.bar-track {
  display: flex;
  width: 100%;
  height: 26px;
  border-radius: 6px;
  overflow: hidden;
  background-color: #e4e4e7;
  border: 1px solid var(--border-strong);
}

.bar-track.is-overflow {
  border-color: #be123c;
  box-shadow: 0 0 0 2px rgba(190, 18, 60, 0.16);
}

.seg {
  height: 100%;
  transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.seg--system {
  background-color: #18181b;
}

.seg--summary {
  background-color: #0f766e;
}

.seg--turns {
  background-color: #71717a;
}

.seg--logs {
  background-color: #5eead4;
}

.seg--logs.is-bloat {
  background-color: #be123c;
}

.threshold-line {
  position: absolute;
  top: -18px;
  bottom: -4px;
  width: 0;
  border-left: 1.5px dashed #be123c;
  pointer-events: none;
  transition: left 0.22s ease;
}

.threshold-tag {
  position: absolute;
  top: -2px;
  right: 4px;
  font-size: 0.66rem;
  font-weight: 700;
  color: #be123c;
  white-space: nowrap;
}

.meter-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  font-size: 0.77rem;
  color: var(--ink-secondary);
}

.lg-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dot {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  display: inline-block;
}

.dot--sys {
  background-color: #18181b;
}

.dot--sum {
  background-color: #0f766e;
}

.dot--turns {
  background-color: #71717a;
}

.dot--logs {
  background-color: #5eead4;
}

.dot--bloat {
  background-color: #be123c;
}

.compaction-readout {
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  border-left: 3px solid var(--accent-primary);
  background-color: var(--accent-primary-soft);
}

.compaction-readout.is-rose {
  border-left-color: #be123c;
  background-color: var(--risk-bg);
}

.event-text {
  font-size: 0.87rem;
  line-height: 1.7;
  color: var(--ink-primary);
  margin-bottom: 10px;
}

.survived-strip {
  padding-top: 9px;
  border-top: 1px solid rgba(15, 118, 110, 0.18);
}

.compaction-readout.is-rose .survived-strip {
  border-top-color: rgba(190, 18, 60, 0.18);
}

.survived-kicker {
  display: block;
  font-size: 0.68rem;
  font-weight: 700;
  color: var(--accent-primary);
  margin-bottom: 6px;
}

.compaction-readout.is-rose .survived-kicker {
  color: var(--risk-ink);
}

.survived-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.survived-chips li {
  font-size: 0.78rem;
  color: var(--ink-primary);
  background-color: rgba(255, 255, 255, 0.86);
  border: 1px solid var(--border-subtle);
  padding: 3px 9px;
  border-radius: 5px;
}

@media (max-width: 860px) {
  .knobs-strip {
    grid-template-columns: 1fr;
  }

  .kpi-summary {
    align-items: flex-start;
  }
}

@media (max-width: 720px) {
  .compaction-lab {
    padding: 16px 14px;
  }

  .toggle-group {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .round-pills {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .r-pill {
    min-width: 0;
    padding: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .seg,
  .threshold-line {
    transition: none;
  }
}
</style>
