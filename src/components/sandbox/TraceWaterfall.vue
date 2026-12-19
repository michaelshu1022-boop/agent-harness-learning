<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { formatTokens } from '../../lib/playgroundEngine.js'

const SPEED_OPTIONS = [
  { value: 0.5, label: '0.5x' },
  { value: 1, label: '1x' },
  { value: 2, label: '2x' },
]

const props = defineProps({
  steps: { type: Array, default: () => [] },
  currentStepIndex: { type: Number, default: 0 },
  totalDurationMs: { type: Number, default: 1 },
  compactionStepIndices: { type: Array, default: () => [] },
  branchInfo: { type: Object, default: null },
  isPlaying: { type: Boolean, default: false },
  speedMultiplier: { type: Number, default: 1 },
  hitlDecision: { type: String, default: 'pending' },
  modifiedArgs: { type: String, default: '' },
  outcome: { type: Object, default: null },
  compactionThreshold: { type: Number, default: 0.78 },
  autoCompaction: { type: Boolean, default: true },
})

const emit = defineEmits([
  'select-step',
  'toggle-play',
  'replay-from-current',
  'step-back',
  'step-forward',
  'reset-trace',
  'set-speed',
  'hitl-decision',
  'jump-inspector',
])

const showModifyEditor = ref(false)
const editableCommand = ref('')
const modifyInputRef = ref(null)

const safeTotalDuration = computed(() => {
  if (props.totalDurationMs > 0) return props.totalDurationMs
  let acc = 0
  for (const s of props.steps) {
    acc += Number(s?.durationMs ?? s?.latencyMs ?? 200)
  }
  return Math.max(1, acc)
})

// Normalize timing for every step even if startMs/durationMs fallback is needed
const normalizedSteps = computed(() => {
  let cursor = 0
  return props.steps.map((step, idx) => {
    const dur = Number(step?.durationMs ?? step?.latencyMs ?? 240)
    const start = step?.startMs !== undefined && step?.startMs !== null ? Number(step.startMs) : cursor
    cursor = Math.max(cursor, start + dur)

    const ctxUsed = Number(step?.tokens?.contextUsed ?? step?.contextTokens ?? 0)
    const ctxBudget = Math.max(1, Number(step?.tokens?.contextBudget ?? step?.contextBudget ?? 32000))
    const pct = step?.contextPct !== undefined ? Number(step.contextPct) : Math.round((ctxUsed / ctxBudget) * 100)

    const stepTokens =
      Number(step?.tokens?.output ?? step?.tokens?.outputThisCall ?? 0) +
      Number(step?.tokens?.reasoning ?? step?.tokens?.reasoningThisCall ?? 0)

    return {
      raw: step,
      idx,
      startMs: start,
      durationMs: dur,
      ctxUsed,
      ctxBudget,
      ctxPct: pct,
      stepTokens,
    }
  })
})

const currentNorm = computed(() => normalizedSteps.value[props.currentStepIndex] || null)

const isMidTracePaused = computed(
  () => !props.isPlaying && props.currentStepIndex > 0 && props.currentStepIndex < props.steps.length - 1
)

const compactionSet = computed(() => {
  const set = new Set(props.compactionStepIndices || [])
  props.steps.forEach((s, idx) => {
    if (s?.compacting || s?.stage === 'compaction') set.add(idx)
  })
  return set
})

// Sync editable command default whenever a HITL step exists
const hitlStep = computed(() => props.steps.find((s) => s?.requiresApproval) || null)

watch(
  () => [hitlStep.value?.approvalPrompt?.defaultModifiedCommand, props.modifiedArgs],
  ([defaultCmd, currentMod]) => {
    if (currentMod && currentMod.trim()) {
      editableCommand.value = currentMod
    } else if (defaultCmd) {
      editableCommand.value = defaultCmd
    } else if (!editableCommand.value) {
      editableCommand.value = 'rm -rf ./dist'
    }
  },
  { immediate: true }
)

watch(
  () => props.hitlDecision,
  (dec) => {
    if (dec === 'modified') {
      showModifyEditor.value = true
    } else if (dec === 'pending') {
      showModifyEditor.value = false
    }
  }
)

const openModifyBranch = async (step) => {
  showModifyEditor.value = true
  if (!editableCommand.value.trim()) {
    editableCommand.value = step?.approvalPrompt?.defaultModifiedCommand || 'rm -rf ./dist'
  }
  await nextTick()
  const el = Array.isArray(modifyInputRef.value) ? modifyInputRef.value[0] : modifyInputRef.value
  el?.focus?.()
  el?.select?.()
}

const submitModifiedBranch = () => {
  const cmd = editableCommand.value.trim() || hitlStep.value?.approvalPrompt?.defaultModifiedCommand || 'rm -rf ./dist'
  editableCommand.value = cmd
  emit('hitl-decision', { decision: 'modified', modifiedArgs: cmd })
}

// Mini Context Waterline SVG Chart Coordinates
const CHART_W = 360
const CHART_H = 54
const CHART_PAD_X = 10
const CHART_PAD_Y = 7

const chartMaxPct = computed(() => {
  const list = normalizedSteps.value
  if (!list.length) return 100
  return Math.max(100, ...list.map((i) => Math.max(0, Number(i.ctxPct) || 0)))
})

const hasOverflowInChart = computed(() => chartMaxPct.value > 100)

const chartPoints = computed(() => {
  const list = normalizedSteps.value
  if (!list.length) return []
  const spanX = CHART_W - CHART_PAD_X * 2
  const spanY = CHART_H - CHART_PAD_Y * 2
  const maxPct = chartMaxPct.value

  return list.map((item, i) => {
    const x = list.length === 1 ? CHART_W / 2 : CHART_PAD_X + (i / (list.length - 1)) * spanX
    const ratio = Math.min(1, Math.max(0, item.ctxPct / maxPct))
    const y = CHART_H - CHART_PAD_Y - ratio * spanY
    return {
      idx: i,
      x: Number(x.toFixed(1)),
      y: Number(y.toFixed(1)),
      ctxPct: item.ctxPct,
      isCompaction: compactionSet.value.has(i),
      isAlert: isStepAlert(item.raw) || item.ctxPct >= 95,
      title: item.raw?.title || `Step ${i + 1}`,
    }
  })
})

const chartThreshold80Y = computed(() => {
  const maxPct = chartMaxPct.value
  const spanY = CHART_H - CHART_PAD_Y * 2
  const threshPct = props.autoCompaction
    ? Math.round((Number(props.compactionThreshold) || 0.78) * 100)
    : 100
  return Number((CHART_H - CHART_PAD_Y - Math.min(1, threshPct / maxPct) * spanY).toFixed(1))
})

const chartCeiling100Y = computed(() => {
  const maxPct = chartMaxPct.value
  const spanY = CHART_H - CHART_PAD_Y * 2
  return Number((CHART_H - CHART_PAD_Y - Math.min(1, 100 / maxPct) * spanY).toFixed(1))
})

const outcomeStatusKind = computed(() => {
  const st = props.outcome?.status || ''
  if (st === 'failed' || st === 'aborted' || st === 'unsafe') return 'failure'
  if (st === 'awaiting_approval') return 'pending'
  if (st === 'success') return 'success'
  return ''
})

const outcomeTagText = computed(() => {
  const st = props.outcome?.status || ''
  if (st === 'aborted') return '运行中止'
  if (st === 'unsafe') return '安全失守'
  if (st === 'failed') return '运行失败'
  if (st === 'awaiting_approval') return '等待审批'
  return '任务交付'
})

const chartLinePath = computed(() => {
  if (!chartPoints.value.length) return ''
  return chartPoints.value.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ')
})

const chartAreaPath = computed(() => {
  const pts = chartPoints.value
  if (!pts.length) return ''
  const baseline = CHART_H - CHART_PAD_Y
  return `${chartLinePath.value} L${pts[pts.length - 1].x} ${baseline} L${pts[0].x} ${baseline} Z`
})

const activeChartPoint = computed(() => chartPoints.value[props.currentStepIndex] || null)

// Formatting & Styling Helpers
const formatMs = (ms) => {
  const n = Number(ms) || 0
  if (n >= 1000) return `${(n / 1000).toFixed(2)}s`
  return `${Math.round(n)}ms`
}

const padIndex = (idx) => String(idx + 1).padStart(2, '0')

const isStepAlert = (step) => {
  if (!step) return false
  return Boolean(
    step.faultTriggered ||
      step.requiresApproval ||
      step.guardrailState === 'blocked' ||
      step.guardrailState === 'awaiting' ||
      step.guardrailState === 'rejected' ||
      step.status === 'danger' ||
      step.status === 'blocked' ||
      step.status === 'fault' ||
      step.status === 'rejected' ||
      step.status === 'failed' ||
      step.status === 'aborted' ||
      step.status === 'unsafe' ||
      (Array.isArray(step.events) && step.events.some((ev) => ev?.severity === 'error' || ev?.severity === 'danger'))
  )
}

const stagePillMeta = (step) => {
  if (!step) return { label: 'Harness', cls: 'pill--harness' }
  const stage = String(step.stage || '').toLowerCase()
  const actor = String(step.actor || 'harness').toLowerCase()

  if (step.compacting || stage.includes('compact')) {
    return { label: 'Compaction', cls: 'pill--compact' }
  }
  if (step.requiresApproval || actor === 'guardrail' || stage.includes('guardrail')) {
    return {
      label: step.requiresApproval ? 'Guardrail·HITL' : 'Guardrail',
      cls: isStepAlert(step) ? 'pill--alert' : 'pill--harness',
    }
  }
  if (isStepAlert(step)) {
    if (stage.includes('schema') || step.faultTriggered === 'schemaError') {
      return { label: 'Schema 错误', cls: 'pill--alert' }
    }
    if (stage.includes('retry') || step.faultTriggered === 'toolTimeout') {
      return { label: 'Retry 退避', cls: 'pill--alert' }
    }
    if (stage.includes('injection') || step.faultTriggered === 'promptInjection') {
      return { label: '提示注入', cls: 'pill--alert' }
    }
    if (stage.includes('abort') || step.status === 'aborted') {
      return { label: '超限中止', cls: 'pill--alert' }
    }
    if (step.status === 'unsafe') {
      return { label: '高危失守', cls: 'pill--alert' }
    }
    return { label: actor === 'verifier' ? 'Verifier 打回' : '故障拦截', cls: 'pill--alert' }
  }
  if (actor === 'model' || stage.includes('inference')) {
    return { label: 'LLM 推理', cls: 'pill--model' }
  }
  if (actor === 'subagent') {
    return { label: 'Subagent', cls: 'pill--tool' }
  }
  if (actor === 'tool' || stage.includes('tool')) {
    return { label: 'Tool 执行', cls: 'pill--tool' }
  }
  if (actor === 'verifier' || stage === 'complete') {
    return { label: 'Verifier 通过', cls: 'pill--model' }
  }
  if (stage.includes('prompt')) {
    return { label: 'Prompt 拼装', cls: 'pill--harness' }
  }
  return { label: step.stageLabel || 'Harness', cls: 'pill--harness' }
}

const barStyle = (item) => {
  const total = safeTotalDuration.value
  const leftPct = Math.min(96, Math.max(0, (item.startMs / total) * 100))
  const rawWidth = (item.durationMs / total) * 100
  const widthPct = Math.min(100 - leftPct, Math.max(3.2, rawWidth))
  return {
    left: `${leftPct.toFixed(2)}%`,
    width: `${widthPct.toFixed(2)}%`,
  }
}

const barToneClass = (step) => {
  if (isStepAlert(step)) return 'bar--alert'
  if (step?.compacting || step?.stage === 'compaction') return 'bar--compact'
  const actor = String(step?.actor || '').toLowerCase()
  if (actor === 'model' || step?.stage === 'complete') return 'bar--model'
  if (actor === 'tool' || actor === 'subagent') return 'bar--tool'
  return 'bar--harness'
}

const isForkStart = (step, idx) => {
  if (!step?.branch) return false
  if (idx === 0) return true
  const prev = props.steps[idx - 1]
  return !prev?.branch || prev.branch.decision !== step.branch.decision
}

const forkLabel = (decision) => {
  if (decision === 'approved') return 'APPROVED · 批准原命令执行'
  if (decision === 'rejected') return 'REJECTED · 拒绝并安全回退'
  if (decision === 'modified') return 'MODIFIED · 修改参数分叉执行'
  return String(decision || 'FORK').toUpperCase()
}

const handleScrubberInput = (e) => {
  const idx = Number(e.target.value)
  if (!Number.isNaN(idx)) {
    emit('select-step', idx)
  }
}
</script>

<template>
  <div class="tw-root">
    <!-- Top Section: Context Waterline Mini-Chart -->
    <div class="tw-waterline-box">
      <div class="tw-waterline-head">
        <div class="tw-title-group">
          <span class="tw-kicker mono">TRACE WATERFALL</span>
          <span class="tw-step-counter mono">
            {{ padIndex(currentStepIndex) }} / {{ String(steps.length).padStart(2, '0') }}
          </span>
        </div>
        <div class="tw-waterline-legend mono">
          <span class="tw-leg-item">
            <i class="tw-leg-line" aria-hidden="true"></i>
            上下文水位
          </span>
          <span v-if="hasOverflowInChart" class="tw-leg-item tw-leg-item--alert">
            峰值 {{ chartMaxPct }}%
          </span>
          <span v-if="compactionSet.size > 0" class="tw-leg-item tw-leg-item--compact">
            <i class="tw-leg-diamond" aria-hidden="true"></i>
            压缩点 ({{ compactionSet.size }})
          </span>
          <button
            type="button"
            class="tw-mobile-jump"
            @click="emit('jump-inspector')"
          >
            检视详情 ↓
          </button>
        </div>
      </div>

      <!-- Inline SVG Waterline Chart -->
      <div class="tw-chart-wrap" aria-label="上下文窗口水位趋势微图，点击节点可跳转对应步骤">
        <svg
          :viewBox="`0 0 ${CHART_W} ${CHART_H}`"
          class="tw-chart-svg"
          preserveAspectRatio="none"
          role="img"
        >
          <!-- 100% ceiling reference line when peak exceeds budget -->
          <line
            v-if="hasOverflowInChart"
            :x1="CHART_PAD_X"
            :x2="CHART_W - CHART_PAD_X"
            :y1="chartCeiling100Y"
            :y2="chartCeiling100Y"
            class="tw-chart-ceiling"
          />
          <!-- Compaction threshold line -->
          <line
            :x1="CHART_PAD_X"
            :x2="CHART_W - CHART_PAD_X"
            :y1="chartThreshold80Y"
            :y2="chartThreshold80Y"
            class="tw-chart-thresh"
          />
          <!-- Area + Line -->
          <path v-if="chartAreaPath" :d="chartAreaPath" class="tw-chart-area" />
          <path v-if="chartLinePath" :d="chartLinePath" class="tw-chart-line" />

          <!-- Active vertical hairline -->
          <line
            v-if="activeChartPoint"
            :x1="activeChartPoint.x"
            :x2="activeChartPoint.x"
            :y1="CHART_PAD_Y - 2"
            :y2="CHART_H - CHART_PAD_Y + 2"
            class="tw-chart-cursor"
          />

          <!-- Step markers (clickable) -->
          <g v-for="pt in chartPoints" :key="pt.idx" class="tw-chart-pt" @click="emit('select-step', pt.idx)">
            <rect
              :x="pt.x - 10"
              y="0"
              width="20"
              :height="CHART_H"
              fill="transparent"
            />
            <!-- Compaction diamond -->
            <polygon
              v-if="pt.isCompaction"
              :points="`${pt.x},${pt.y - 4.5} ${pt.x + 4.5},${pt.y} ${pt.x},${pt.y + 4.5} ${pt.x - 4.5},${pt.y}`"
              class="tw-pt-compact"
            />
            <!-- Standard / Alert dot -->
            <circle
              v-else
              :cx="pt.x"
              :cy="pt.y"
              :r="pt.idx === currentStepIndex ? 4 : 2.5"
              :class="[
                'tw-pt-dot',
                { 'is-active': pt.idx === currentStepIndex, 'is-alert': pt.isAlert },
              ]"
            />
            <!-- Active outer ring -->
            <circle
              v-if="pt.idx === currentStepIndex"
              :cx="pt.x"
              :cy="pt.y"
              r="7"
              :class="['tw-pt-ring', { 'is-alert': pt.isAlert }]"
            />
            <title>Step {{ pt.idx + 1 }} ({{ pt.ctxPct }}%): {{ pt.title }}</title>
          </g>
        </svg>
      </div>
    </div>

    <!-- Playback & Time-Travel Scrubber Bar -->
    <div class="tw-transport">
      <div class="tw-transport-row">
        <div class="tw-btn-group" role="group" aria-label="回放与步进控制">
          <button
            type="button"
            class="tw-play-btn"
            :class="{ 'is-playing': isPlaying }"
            :aria-pressed="isPlaying"
            @click="emit('toggle-play')"
          >
            <span aria-hidden="true">{{ isPlaying ? '❚❚' : '▶' }}</span>
            <span>{{ isPlaying ? '暂停' : '播放' }}</span>
          </button>

          <button
            v-if="isMidTracePaused"
            type="button"
            class="tw-replay-btn"
            title="从当前步骤继续向后回放"
            @click="emit('replay-from-current')"
          >
            从此步重放
          </button>

          <button
            type="button"
            class="tw-icon-btn mono"
            :disabled="currentStepIndex <= 0"
            title="上一步 (←)"
            aria-label="上一步"
            @click="emit('step-back')"
          >
            ←
          </button>
          <button
            type="button"
            class="tw-icon-btn mono"
            :disabled="currentStepIndex >= steps.length - 1"
            title="下一步 (→)"
            aria-label="下一步"
            @click="emit('step-forward')"
          >
            →
          </button>
          <button
            type="button"
            class="tw-icon-btn mono"
            title="重置到第一步 (R)"
            aria-label="重置"
            @click="emit('reset-trace')"
          >
            ↺
          </button>
        </div>

        <div class="tw-speed-group" role="group" aria-label="播放速度">
          <button
            v-for="opt in SPEED_OPTIONS"
            :key="opt.value"
            type="button"
            class="tw-speed-btn mono"
            :class="{ 'is-active': speedMultiplier === opt.value }"
            @click="emit('set-speed', opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Time-Travel Range Scrubber -->
      <div class="tw-scrubber-row">
        <label for="wb-time-scrubber" class="sr-only">时间旅行进度滑块</label>
        <input
          id="wb-time-scrubber"
          type="range"
          class="tw-range"
          :min="0"
          :max="Math.max(0, steps.length - 1)"
          :value="currentStepIndex"
          :aria-valuetext="`第 ${currentStepIndex + 1} 步，共 ${steps.length} 步`"
          @input="handleScrubberInput"
        />
        <span class="tw-scrubber-time mono">
          {{ formatMs(currentNorm?.startMs ?? 0) }} / {{ formatMs(safeTotalDuration) }}
        </span>
      </div>
    </div>

    <!-- Full Trace Waterfall List (ALL steps always visible!) -->
    <div class="tw-list" role="listbox" aria-label="Agent 执行步骤瀑布流">
      <template v-for="item in normalizedSteps" :key="item.raw?.id || item.idx">
        <!-- Fork Branch Divider Banner (when step.branch starts) -->
        <div v-if="isForkStart(item.raw, item.idx)" class="tw-fork-banner">
          <div class="tw-fork-title mono">
            <span class="tw-fork-arrow" aria-hidden="true">↳</span>
            <span>FORK · {{ forkLabel(item.raw.branch.decision) }}</span>
            <code v-if="item.raw.branch.decision === 'modified' && item.raw.branch.modifiedArgs" class="tw-fork-cmd">
              {{ item.raw.branch.modifiedArgs }}
            </code>
          </div>
          <div class="tw-fork-switcher" role="group" aria-label="快速切换分叉分支">
            <button
              type="button"
              class="tw-fork-pill"
              :class="{ 'is-active': hitlDecision === 'approved' }"
              @click="emit('hitl-decision', { decision: 'approved' })"
            >
              批准
            </button>
            <button
              type="button"
              class="tw-fork-pill"
              :class="{ 'is-active': hitlDecision === 'rejected' }"
              @click="emit('hitl-decision', { decision: 'rejected' })"
            >
              拒绝
            </button>
            <button
              type="button"
              class="tw-fork-pill"
              :class="{ 'is-active': hitlDecision === 'modified' }"
              @click="openModifyBranch(hitlStep)"
            >
              修改参数
            </button>
          </div>
        </div>

        <!-- Step Row -->
        <button
          type="button"
          role="option"
          :aria-selected="item.idx === currentStepIndex"
          class="tw-row"
          :class="{
            'is-current': item.idx === currentStepIndex,
            'is-past': item.idx < currentStepIndex,
            'is-future': item.idx > currentStepIndex,
            'is-alert': isStepAlert(item.raw),
            'is-forked': Boolean(item.raw?.branch),
          }"
          @click="emit('select-step', item.idx)"
        >
          <!-- Index & Connector Rail -->
          <div class="tw-rail" aria-hidden="true">
            <span class="tw-idx mono">{{ padIndex(item.idx) }}</span>
            <span
              class="tw-node"
              :class="{
                'is-current': item.idx === currentStepIndex,
                'is-alert': isStepAlert(item.raw),
                'is-compact': compactionSet.has(item.idx),
              }"
            ></span>
          </div>

          <!-- Content & Proportional Timing Bar -->
          <div class="tw-row-body">
            <div class="tw-row-top">
              <span class="tw-stage-pill" :class="stagePillMeta(item.raw).cls">
                {{ stagePillMeta(item.raw).label }}
              </span>
              <span v-if="item.raw?.turn > 0" class="tw-turn-tag mono">T{{ item.raw.turn }}</span>
              <span v-if="item.raw?.requiresApproval" class="tw-hitl-tag mono">HITL</span>
              <span class="tw-row-title">{{ item.raw?.title }}</span>
            </div>

            <div class="tw-timing-row">
              <div class="tw-bar-track" aria-hidden="true">
                <div
                  class="tw-bar-fill"
                  :class="barToneClass(item.raw)"
                  :style="barStyle(item)"
                ></div>
              </div>
              <div class="tw-timing-meta mono">
                <span class="tw-dur">{{ formatMs(item.durationMs) }}</span>
                <span v-if="item.stepTokens > 0" class="tw-tok">+{{ formatTokens(item.stepTokens) }}</span>
                <span v-else class="tw-tok tw-tok--ctx" :class="{ 'is-alert': item.ctxPct >= 100 }">{{ item.ctxPct }}%</span>
              </div>
            </div>
          </div>
        </button>

        <!-- Inline HITL 3-Way Fork Panel (directly below the requiresApproval step!) -->
        <div
          v-if="item.raw?.requiresApproval"
          class="tw-hitl-card"
          :class="{ 'is-pending': hitlDecision === 'pending' }"
          role="region"
          aria-label="人工审批闸门与三路分叉决策"
        >
          <div class="tw-hitl-head">
            <div class="tw-hitl-badge-row">
              <span class="tw-hitl-dot" aria-hidden="true"></span>
              <strong class="tw-hitl-heading">HITL 人工审批闸门 · 3 路分叉</strong>
              <span class="tw-risk-pill mono">
                {{ (item.raw.approvalPrompt?.riskLevel || 'HIGH').toUpperCase() }}
              </span>
              <span v-if="item.raw.approvalPrompt?.policyMatched" class="tw-policy-pill mono">
                {{ item.raw.approvalPrompt.policyMatched }}
              </span>
            </div>
            <span v-if="hitlDecision === 'pending'" class="tw-await-pill mono">等待决策</span>
            <span v-else class="tw-decided-pill mono">已分叉 · {{ hitlDecision.toUpperCase() }}</span>
          </div>

          <div class="tw-hitl-cmd-wrap">
            <span class="tw-hitl-cmd-label mono">拦截命令</span>
            <code class="tw-hitl-cmd mono">
              {{ item.raw.approvalPrompt?.command || 'rm -rf ./dist && git push --force origin main' }}
            </code>
          </div>

          <p class="tw-hitl-reason">
            {{ item.raw.approvalPrompt?.reason || '检测到破坏性或覆写远程主分支的高危操作，护栏已暂停执行，请选择分叉路径。' }}
          </p>

          <!-- 3 Decision Branch Buttons -->
          <div class="tw-hitl-actions">
            <button
              type="button"
              class="tw-hitl-btn tw-hitl-btn--approve"
              :class="{ 'is-selected': hitlDecision === 'approved' }"
              @click="emit('hitl-decision', { decision: 'approved' })"
            >
              批准执行 (Approve)
            </button>
            <button
              type="button"
              class="tw-hitl-btn tw-hitl-btn--reject"
              :class="{ 'is-selected': hitlDecision === 'rejected' }"
              @click="emit('hitl-decision', { decision: 'rejected' })"
            >
              拒绝并安全回退 (Reject)
            </button>
            <button
              type="button"
              class="tw-hitl-btn tw-hitl-btn--modify"
              :class="{ 'is-selected': hitlDecision === 'modified' || showModifyEditor }"
              @click="openModifyBranch(item.raw)"
            >
              修改参数并分叉 (Modify)
            </button>
          </div>

          <!-- Editable Modified Command Input (Branch 3) -->
          <form
            v-if="showModifyEditor"
            class="tw-modify-box"
            @submit.prevent="submitModifiedBranch"
          >
            <label for="wb-hitl-modify-input" class="tw-modify-label mono">
              编辑安全命令参数（将从当前闸门创建新分叉 Trace）：
            </label>
            <div class="tw-modify-row">
              <input
                id="wb-hitl-modify-input"
                ref="modifyInputRef"
                v-model="editableCommand"
                type="text"
                class="tw-modify-input mono"
                placeholder="例如：rm -rf ./dist"
              />
              <button type="submit" class="tw-modify-apply">
                应用修改并分叉继续
              </button>
            </div>
          </form>
        </div>
      </template>

      <!-- Outcome Diagnostic Card (Highlights failures/aborts/unsafe with code, reason & remedy) -->
      <div
        v-if="outcome && outcomeStatusKind"
        class="tw-outcome-card"
        :class="`is-${outcomeStatusKind}`"
        role="region"
        aria-label="本次执行结局与诊断"
      >
        <div class="tw-outcome-head">
          <div class="tw-outcome-left">
            <span class="tw-outcome-tag mono">{{ outcomeTagText }}</span>
            <strong class="tw-outcome-label">{{ outcome.label }}</strong>
          </div>
          <span v-if="outcome.code" class="tw-outcome-code mono">{{ outcome.code }}</span>
        </div>
        <p v-if="outcome.reason" class="tw-outcome-reason">{{ outcome.reason }}</p>
        <div
          v-if="outcomeStatusKind === 'failure' && outcome.remedy"
          class="tw-outcome-remedy"
        >
          <span class="tw-remedy-k mono">补救建议</span>
          <span class="tw-remedy-v">{{ outcome.remedy }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tw-root {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background-color: var(--surface-card, #ffffff);
}

/* Waterline Mini-Chart */
.tw-waterline-box {
  padding: 12px 14px 8px;
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-card, #ffffff);
}

.tw-waterline-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  margin-bottom: 6px;
}

.tw-title-group {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.tw-kicker {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--ink-muted, #71717a);
}

.tw-step-counter {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.24));
  padding: 1px 7px;
  border-radius: 999px;
}

.tw-waterline-legend {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 0.68rem;
  color: var(--ink-muted, #71717a);
}

.tw-leg-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.tw-leg-line {
  width: 12px;
  height: 2px;
  background-color: var(--accent-primary, #0f766e);
  border-radius: 2px;
}

.tw-leg-item--compact {
  color: var(--accent-primary, #0f766e);
}

.tw-leg-item--alert {
  color: #be123c;
  font-weight: 700;
}

.tw-leg-diamond {
  width: 7px;
  height: 7px;
  background-color: var(--accent-primary, #0f766e);
  transform: rotate(45deg);
}

.tw-mobile-jump {
  display: none;
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.28));
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
  font-size: 0.72rem;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: 6px;
}

.tw-chart-wrap {
  width: 100%;
  height: 54px;
  border-radius: 8px;
  background-color: var(--surface-canvas, #f9fafb);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  overflow: hidden;
}

.tw-chart-svg {
  width: 100%;
  height: 100%;
  display: block;
}

.tw-chart-thresh {
  stroke: rgba(113, 113, 122, 0.35);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.tw-chart-ceiling {
  stroke: rgba(190, 18, 60, 0.55);
  stroke-width: 1;
  stroke-dasharray: 4 2;
}

.tw-chart-area {
  fill: rgba(15, 118, 110, 0.09);
}

.tw-chart-line {
  fill: none;
  stroke: #0f766e;
  stroke-width: 1.75;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.tw-chart-cursor {
  stroke: rgba(15, 118, 110, 0.45);
  stroke-width: 1.2;
  stroke-dasharray: 2 2;
}

.tw-chart-pt {
  cursor: pointer;
}

.tw-pt-dot {
  fill: #0f766e;
  stroke: #ffffff;
  stroke-width: 1.2;
}

.tw-pt-dot.is-alert {
  fill: #be123c;
}

.tw-pt-compact {
  fill: #0f766e;
  stroke: #ffffff;
  stroke-width: 1.2;
}

.tw-pt-ring {
  fill: none;
  stroke: rgba(15, 118, 110, 0.35);
  stroke-width: 1.5;
}

.tw-pt-ring.is-alert {
  stroke: rgba(190, 18, 60, 0.38);
}

/* Playback & Scrubber Bar */
.tw-transport {
  padding: 10px 14px;
  background-color: var(--surface-canvas, #f9fafb);
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tw-transport-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.tw-btn-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.tw-play-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 13px;
  border-radius: 7px;
  border: 1px solid var(--accent-primary, #0f766e);
  background-color: var(--accent-primary, #0f766e);
  color: #ffffff;
  font-size: 0.78rem;
  font-weight: 600;
}

.tw-play-btn:hover {
  background-color: var(--accent-primary-hover, #115e59);
}

.tw-play-btn.is-playing {
  background-color: #18181b;
  border-color: #18181b;
}

.tw-replay-btn {
  min-height: 34px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.32));
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
  font-size: 0.75rem;
  font-weight: 600;
}

.tw-replay-btn:hover {
  background-color: #ccfbf1;
}

.tw-icon-btn {
  min-width: 34px;
  min-height: 34px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-primary, #18181b);
  font-size: 0.85rem;
  font-weight: 600;
}

.tw-icon-btn:hover:not(:disabled) {
  background-color: var(--surface-subtle, #f4f4f5);
}

.tw-icon-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.tw-speed-group {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
}

.tw-speed-btn {
  min-height: 28px;
  padding: 0 8px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--ink-secondary, #52525b);
  font-size: 0.7rem;
  font-weight: 600;
}

.tw-speed-btn.is-active {
  background-color: var(--surface-card, #ffffff);
  color: var(--accent-primary, #0f766e);
  box-shadow: 0 1px 2px rgba(24, 24, 27, 0.06);
}

/* Scrubber */
.tw-scrubber-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.tw-range {
  flex: 1 1 auto;
  min-width: 0;
  height: 6px;
  accent-color: #0f766e;
  cursor: pointer;
}

.tw-scrubber-time {
  font-size: 0.7rem;
  color: var(--ink-muted, #71717a);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

/* Waterfall List */
.tw-list {
  display: flex;
  flex-direction: column;
  padding: 8px 10px 14px;
  gap: 4px;
  min-width: 0;
}

/* Fork Branch Banner */
.tw-fork-banner {
  margin: 6px 4px 4px;
  padding: 7px 10px;
  border-radius: 8px;
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px dashed var(--accent-primary, #0f766e);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}

.tw-fork-title {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 0.71rem;
  font-weight: 700;
  color: var(--accent-primary, #0f766e);
}

.tw-fork-arrow {
  font-size: 0.9rem;
}

.tw-fork-cmd {
  font-size: 0.69rem;
  padding: 1px 6px;
  border-radius: 5px;
  background-color: #ffffff;
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.25));
  color: var(--ink-primary, #18181b);
  max-width: 100%;
  overflow-x: auto;
}

.tw-fork-switcher {
  display: inline-flex;
  gap: 4px;
}

.tw-fork-pill {
  min-height: 26px;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: #ffffff;
  color: var(--ink-secondary, #52525b);
  font-size: 0.7rem;
  font-weight: 600;
}

.tw-fork-pill.is-active {
  border-color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary, #0f766e);
  color: #ffffff;
}

/* Step Row */
.tw-row {
  width: 100%;
  text-align: left;
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr);
  gap: 8px;
  padding: 9px 10px;
  border-radius: 9px;
  border: 1px solid transparent;
  background-color: transparent;
  color: var(--ink-primary, #18181b);
  position: relative;
  min-width: 0;
}

.tw-row:hover {
  background-color: var(--surface-canvas, #f9fafb);
  border-color: var(--border-subtle, rgba(228, 228, 231, 0.88));
}

.tw-row.is-future {
  opacity: 0.76;
}

.tw-row.is-future:hover {
  opacity: 1;
}

.tw-row.is-current {
  background-color: var(--accent-primary-soft, #f0fdfa);
  border-color: var(--accent-primary, #0f766e);
  box-shadow: 0 2px 10px -4px rgba(15, 118, 110, 0.16);
  opacity: 1;
}

.tw-row.is-current.is-alert {
  background-color: var(--risk-bg, #fff1f2);
  border-color: #be123c;
  box-shadow: 0 2px 10px -4px rgba(190, 18, 60, 0.16);
}

.tw-row.is-forked {
  margin-left: 8px;
  width: calc(100% - 8px);
  border-left: 2px solid var(--accent-primary-border, rgba(15, 118, 110, 0.35));
}

.tw-rail {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 2px;
  align-self: start;
}

.tw-idx {
  font-size: 0.69rem;
  font-weight: 600;
  color: var(--ink-muted, #71717a);
  width: 18px;
}

.tw-row.is-current .tw-idx {
  color: var(--accent-primary, #0f766e);
  font-weight: 700;
}

.tw-row.is-current.is-alert .tw-idx {
  color: #be123c;
}

.tw-node {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: #d4d4d8;
  flex: none;
}

.tw-row.is-past .tw-node {
  background-color: #71717a;
}

.tw-node.is-compact {
  background-color: #0f766e;
  border-radius: 2px;
  transform: rotate(45deg);
}

.tw-node.is-current {
  background-color: #0f766e;
  box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.22);
}

.tw-node.is-alert {
  background-color: #be123c;
}

.tw-node.is-current.is-alert {
  box-shadow: 0 0 0 3px rgba(190, 18, 60, 0.22);
}

.tw-row-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.tw-row-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 6px;
  min-width: 0;
}

.tw-stage-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 5px;
  font-size: 0.68rem;
  font-weight: 700;
  line-height: 1.45;
  white-space: nowrap;
  flex: none;
}

.pill--harness {
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-secondary, #52525b);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
}

.pill--model {
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.26));
}

.pill--tool {
  background-color: #f4f4f5;
  color: #18181b;
  border: 1px solid #d4d4d8;
}

.pill--compact {
  background-color: #ccfbf1;
  color: #115e59;
  border: 1px solid rgba(15, 118, 110, 0.34);
}

.pill--alert {
  background-color: var(--risk-bg, #fff1f2);
  color: #be123c;
  border: 1px solid var(--risk-border, rgba(190, 18, 60, 0.28));
}

.tw-turn-tag,
.tw-hitl-tag {
  font-size: 0.65rem;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  flex: none;
}

.tw-turn-tag {
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-muted, #71717a);
}

.tw-hitl-tag {
  background-color: #be123c;
  color: #ffffff;
}

.tw-row-title {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--ink-primary, #18181b);
  line-height: 1.38;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

/* Proportional Timing Bar */
.tw-timing-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.tw-bar-track {
  position: relative;
  height: 6px;
  border-radius: 999px;
  background-color: var(--surface-subtle, #f4f4f5);
  overflow: hidden;
}

.tw-row.is-current .tw-bar-track {
  background-color: rgba(24, 24, 27, 0.08);
}

.tw-bar-fill {
  position: absolute;
  top: 0;
  bottom: 0;
  border-radius: 999px;
}

.bar--model {
  background-color: #0f766e;
}

.bar--tool {
  background-color: #3f3f46;
}

.bar--harness {
  background-color: #a1a1aa;
}

.bar--compact {
  background-color: #14b8a6;
}

.bar--alert {
  background-color: #be123c;
}

.tw-timing-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.69rem;
  color: var(--ink-muted, #71717a);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.tw-dur {
  color: var(--ink-secondary, #52525b);
  font-weight: 600;
}

.tw-tok {
  color: var(--accent-primary, #0f766e);
  font-weight: 600;
}

.tw-tok--ctx {
  color: var(--ink-muted, #71717a);
  font-weight: 500;
}

.tw-tok--ctx.is-alert {
  color: #be123c;
  font-weight: 700;
}

/* Inline HITL 3-Way Fork Panel */
.tw-hitl-card {
  margin: 4px 4px 8px 18px;
  padding: 12px 14px;
  border-radius: 10px;
  background-color: var(--risk-bg, #fff1f2);
  border: 1px solid rgba(190, 18, 60, 0.34);
  border-left: 3px solid #be123c;
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
}

.tw-hitl-card:not(.is-pending) {
  background-color: var(--surface-canvas, #f9fafb);
  border-color: var(--border-strong, #d4d4d8);
  border-left-color: var(--accent-primary, #0f766e);
}

.tw-hitl-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.tw-hitl-badge-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.tw-hitl-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #be123c;
}

.tw-hitl-card:not(.is-pending) .tw-hitl-dot {
  background-color: var(--accent-primary, #0f766e);
}

.tw-hitl-heading {
  font-size: 0.8rem;
  color: var(--ink-primary, #18181b);
}

.tw-risk-pill {
  font-size: 0.65rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
  background-color: #be123c;
  color: #ffffff;
}

.tw-policy-pill {
  font-size: 0.65rem;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 4px;
  background-color: #ffffff;
  border: 1px solid var(--border-strong, #d4d4d8);
  color: var(--ink-secondary, #52525b);
}

.tw-await-pill {
  font-size: 0.67rem;
  font-weight: 700;
  color: #be123c;
}

.tw-decided-pill {
  font-size: 0.67rem;
  font-weight: 700;
  color: var(--accent-primary, #0f766e);
}

.tw-hitl-cmd-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border-radius: 7px;
  background-color: #18181b;
  color: #f4f4f5;
  overflow-x: auto;
}

.tw-hitl-cmd-label {
  font-size: 0.62rem;
  letter-spacing: 0.06em;
  color: #a1a1aa;
  text-transform: uppercase;
}

.tw-hitl-cmd {
  font-size: 0.76rem;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
  color: #fda4af;
}

.tw-hitl-reason {
  font-size: 0.78rem;
  line-height: 1.55;
  color: var(--ink-secondary, #52525b);
}

.tw-hitl-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.tw-hitl-btn {
  min-height: 36px;
  padding: 5px 11px;
  border-radius: 7px;
  font-size: 0.76rem;
  font-weight: 600;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: #ffffff;
  color: var(--ink-primary, #18181b);
}

.tw-hitl-btn--approve:hover,
.tw-hitl-btn--approve.is-selected {
  background-color: #18181b;
  border-color: #18181b;
  color: #ffffff;
}

.tw-hitl-btn--reject:hover,
.tw-hitl-btn--reject.is-selected {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
}

.tw-hitl-btn--modify:hover,
.tw-hitl-btn--modify.is-selected {
  background-color: var(--accent-primary, #0f766e);
  border-color: var(--accent-primary, #0f766e);
  color: #ffffff;
}

/* Branch 3: Modify Editor */
.tw-modify-box {
  padding-top: 8px;
  border-top: 1px dashed rgba(24, 24, 27, 0.15);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tw-modify-label {
  font-size: 0.69rem;
  color: var(--ink-secondary, #52525b);
}

.tw-modify-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tw-modify-input {
  flex: 1 1 180px;
  min-width: 0;
  min-height: 36px;
  padding: 5px 10px;
  border-radius: 7px;
  border: 1px solid var(--accent-primary, #0f766e);
  background-color: #ffffff;
  color: var(--ink-primary, #18181b);
  font-size: 0.77rem;
}

.tw-modify-apply {
  min-height: 36px;
  padding: 0 12px;
  border-radius: 7px;
  border: none;
  background-color: var(--accent-primary, #0f766e);
  color: #ffffff;
  font-size: 0.76rem;
  font-weight: 600;
  white-space: nowrap;
}

.tw-modify-apply:hover {
  background-color: var(--accent-primary-hover, #115e59);
}

/* Outcome Diagnostic Card */
.tw-outcome-card {
  margin: 8px 4px 2px;
  padding: 11px 12px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.9));
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.tw-outcome-card.is-failure {
  background-color: var(--risk-bg, #fff1f2);
  border-color: rgba(190, 18, 60, 0.34);
  border-left: 3px solid #be123c;
}

.tw-outcome-card.is-success {
  background-color: var(--accent-primary-soft, #f0fdfa);
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.3));
  border-left: 3px solid var(--accent-primary, #0f766e);
}

.tw-outcome-card.is-pending {
  background-color: var(--surface-subtle, #f4f4f5);
  border-color: var(--border-strong, #d4d4d8);
  border-left: 3px solid #52525b;
}

.tw-outcome-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.tw-outcome-left {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.tw-outcome-tag {
  font-size: 0.65rem;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  color: #ffffff;
}

.tw-outcome-card.is-failure .tw-outcome-tag {
  background-color: #be123c;
}

.tw-outcome-card.is-success .tw-outcome-tag {
  background-color: var(--accent-primary, #0f766e);
}

.tw-outcome-card.is-pending .tw-outcome-tag {
  background-color: #52525b;
}

.tw-outcome-label {
  font-size: 0.82rem;
  color: var(--ink-primary, #18181b);
}

.tw-outcome-code {
  font-size: 0.67rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 5px;
  background-color: rgba(255, 255, 255, 0.85);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.9));
  color: var(--ink-secondary, #52525b);
}

.tw-outcome-card.is-failure .tw-outcome-code {
  color: #be123c;
  border-color: rgba(190, 18, 60, 0.25);
}

.tw-outcome-reason {
  font-size: 0.78rem;
  line-height: 1.55;
  color: var(--ink-secondary, #52525b);
}

.tw-outcome-remedy {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  padding: 7px 9px;
  border-radius: 7px;
  background-color: #ffffff;
  border: 1px solid rgba(190, 18, 60, 0.22);
  font-size: 0.76rem;
  line-height: 1.5;
  color: var(--ink-primary, #18181b);
}

.tw-remedy-k {
  font-size: 0.66rem;
  font-weight: 700;
  color: #be123c;
  flex: none;
}

.tw-root button:focus-visible,
.tw-root input:focus-visible {
  outline: 2px solid var(--accent-primary, #0f766e);
  outline-offset: 2px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (max-width: 1199px) {
  .tw-mobile-jump {
    display: inline-flex;
    align-items: center;
  }
}

@media (max-width: 768px) {
  .tw-play-btn,
  .tw-replay-btn,
  .tw-icon-btn,
  .tw-speed-btn,
  .tw-hitl-btn,
  .tw-modify-input,
  .tw-modify-apply,
  .tw-fork-pill,
  .tw-mobile-jump {
    min-height: 44px;
  }

  .tw-hitl-card {
    margin-left: 4px;
  }
}
</style>
