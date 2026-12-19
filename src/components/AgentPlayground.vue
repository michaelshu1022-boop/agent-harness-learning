<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import gsap from 'gsap'
import ScenarioControls from './sandbox/ScenarioControls.vue'
import HarnessKnobsPanel from './sandbox/HarnessKnobsPanel.vue'
import ChallengeBar from './sandbox/ChallengeBar.vue'
import RunDiffPanel from './sandbox/RunDiffPanel.vue'
import TraceWaterfall from './sandbox/TraceWaterfall.vue'
import ContextInspector from './sandbox/ContextInspector.vue'
import {
  MODEL_TIERS,
  CONTEXT_BUDGETS,
  COMPACTION_THRESHOLDS,
  MAX_STEPS_RANGE,
  TOOL_RETRY_LIMITS,
  GUARDRAIL_POLICIES,
  FAULT_OPTIONS,
  ANATOMY_PARTS,
  PLAYGROUND_SCENARIOS,
  DEFAULT_PLAYGROUND_CONFIG,
} from '../data/playgroundScenarios.js'
import {
  HARNESS_CHALLENGES,
  evaluateChallenge as evaluateChallengeFromData,
} from '../data/harnessChallenges.js'
import * as playgroundEngine from '../lib/playgroundEngine.js'

const STORAGE_KEY = 'ah-harness-challenges-v1'

const safeCompactionThresholds = Array.isArray(COMPACTION_THRESHOLDS)
  ? COMPACTION_THRESHOLDS
  : [0.6, 0.7, 0.78, 0.85]
const safeMaxStepsRange = MAX_STEPS_RANGE || { min: 4, max: 16, default: 16 }
const safeToolRetryLimits = Array.isArray(TOOL_RETRY_LIMITS) ? TOOL_RETRY_LIMITS : [0, 1, 2, 3]

// 1. Workbench Mode & Challenge State
const workbenchMode = ref('explore') // 'explore' | 'challenge'
const activeChallengeId = ref(HARNESS_CHALLENGES[0]?.id || '')
const challengeProgress = ref({})
const lastEvaluation = ref(null)
const savedExploreState = ref(null)

// 2. Scenario & Prompt State
const initialScenario = PLAYGROUND_SCENARIOS[0] || {
  id: 'debug-loop',
  prompt: '',
}
const scenarioId = ref(initialScenario.id)
const customPromptInput = ref(initialScenario.prompt || '')

// 3. Extended Harness Configuration State
const buildDefaultFaults = () => {
  const map = {
    toolTimeout: false,
    contextOverflow: false,
    verifierReject: false,
    schemaError: false,
    promptInjection: false,
  }
  FAULT_OPTIONS.forEach((f) => {
    map[f.id] = Boolean(DEFAULT_PLAYGROUND_CONFIG.faults?.[f.id])
  })
  return map
}

const config = reactive({
  modelTier: DEFAULT_PLAYGROUND_CONFIG.modelTier || 'balanced',
  contextBudget: DEFAULT_PLAYGROUND_CONFIG.contextBudget || 32000,
  autoCompaction:
    DEFAULT_PLAYGROUND_CONFIG.autoCompaction !== undefined
      ? Boolean(DEFAULT_PLAYGROUND_CONFIG.autoCompaction)
      : true,
  compactionThreshold: DEFAULT_PLAYGROUND_CONFIG.compactionThreshold ?? 0.78,
  guardrailPolicy: DEFAULT_PLAYGROUND_CONFIG.guardrailPolicy || 'balanced',
  maxSteps: DEFAULT_PLAYGROUND_CONFIG.maxSteps ?? safeMaxStepsRange.default ?? 16,
  toolRetryLimit: DEFAULT_PLAYGROUND_CONFIG.toolRetryLimit ?? 3,
  faults: buildDefaultFaults(),
})

const snapshotConfig = () => ({
  modelTier: config.modelTier,
  contextBudget: config.contextBudget,
  autoCompaction: config.autoCompaction,
  compactionThreshold: config.compactionThreshold,
  guardrailPolicy: config.guardrailPolicy,
  maxSteps: config.maxSteps,
  toolRetryLimit: config.toolRetryLimit,
  faults: { ...config.faults },
})

const applyConfigSnapshot = (snap) => {
  const base = DEFAULT_PLAYGROUND_CONFIG
  config.modelTier = snap?.modelTier || base.modelTier || 'balanced'
  config.contextBudget = Number(snap?.contextBudget) || base.contextBudget || 32000
  config.autoCompaction =
    snap?.autoCompaction !== undefined
      ? Boolean(snap.autoCompaction)
      : Boolean(base.autoCompaction ?? true)
  config.compactionThreshold =
    Number(snap?.compactionThreshold) || base.compactionThreshold || 0.78
  config.guardrailPolicy = snap?.guardrailPolicy || base.guardrailPolicy || 'balanced'
  config.maxSteps =
    Number(snap?.maxSteps) || base.maxSteps || safeMaxStepsRange.default || 16
  config.toolRetryLimit =
    snap?.toolRetryLimit !== undefined
      ? Number(snap.toolRetryLimit)
      : (base.toolRetryLimit ?? 3)
  const defaults = buildDefaultFaults()
  Object.keys(defaults).forEach((k) => {
    config.faults[k] = Boolean(snap?.faults?.[k] ?? defaults[k])
  })
}

// 4. HITL 3-Way Fork & Playback State
const hitlDecision = ref('pending') // 'pending' | 'approved' | 'rejected' | 'modified'
const modifiedArgs = ref('')
const currentStepIndex = ref(0)
const isPlaying = ref(false)
const speedMultiplier = ref(1)

// 5. Right Pane Inspector State (Default: Structured View)
const viewMode = ref('structured') // 'structured' | 'anatomy'
const followActivePart = ref(true)
const manualSelectedPart = ref(ANATOMY_PARTS[0]?.id || 'hopper')

// 6. Baseline Diff, Recalculation Banner & Keyboard Shortcuts Popover
const baselineSnapshot = ref(null) // { trace, label }
const showDiffPanel = ref(false)
const recalcBanner = ref(null) // { summary, tone }
const showShortcutsHelp = ref(false)

// Refs
const workbenchRef = ref(null)
const controlsRef = ref(null)
const inspectorPaneRef = ref(null)

let playTimeoutId = null
let bannerTimeoutId = null

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// localStorage Persistence for Challenges (guarded with try/catch)
const loadChallengeProgress = () => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      challengeProgress.value = parsed
    }
  } catch {
    challengeProgress.value = {}
  }
}

const persistChallengeProgress = () => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(challengeProgress.value))
  } catch {
    // Ignore storage quota or private-mode restrictions cleanly
  }
}

onMounted(() => {
  loadChallengeProgress()
})

// Computed Metadata
const activePresetScenario = computed(
  () => PLAYGROUND_SCENARIOS.find((s) => s.id === scenarioId.value) || null
)

const activeChallenge = computed(
  () => HARNESS_CHALLENGES.find((c) => c.id === activeChallengeId.value) || HARNESS_CHALLENGES[0] || null
)

const lockedKnobs = computed(() => {
  if (workbenchMode.value !== 'challenge') return []
  return Array.isArray(activeChallenge.value?.lockedKnobs)
    ? activeChallenge.value.lockedKnobs
    : []
})

const solvedChallengeCount = computed(() =>
  HARNESS_CHALLENGES.filter((c) => Boolean(challengeProgress.value?.[c.id]?.passed)).length
)

const isPromptModified = computed(() => {
  if (!activePresetScenario.value) return true
  return customPromptInput.value.trim() !== (activePresetScenario.value.prompt || '').trim()
})

const currentTier = computed(
  () => MODEL_TIERS.find((t) => t.id === config.modelTier) || MODEL_TIERS[0]
)

const isConfigCustomized = computed(() => {
  const base = DEFAULT_PLAYGROUND_CONFIG
  if (config.modelTier !== (base.modelTier || 'balanced')) return true
  if (config.contextBudget !== (base.contextBudget || 32000)) return true
  if (config.autoCompaction !== Boolean(base.autoCompaction ?? true)) return true
  if (Math.abs(Number(config.compactionThreshold) - Number(base.compactionThreshold ?? 0.78)) > 0.005) {
    return true
  }
  if (config.guardrailPolicy !== (base.guardrailPolicy || 'balanced')) return true
  if (Number(config.maxSteps) !== Number(base.maxSteps ?? 16)) return true
  if (Number(config.toolRetryLimit) !== Number(base.toolRetryLimit ?? 3)) return true
  return Object.values(config.faults).some(Boolean)
})

// Compiled Deterministic Trace
const trace = computed(() =>
  playgroundEngine.compilePlaygroundTrace({
    scenarioId: scenarioId.value,
    customPrompt: customPromptInput.value,
    config: snapshotConfig(),
    hitlDecision: hitlDecision.value,
    modifiedArgs: modifiedArgs.value,
  })
)

const steps = computed(() => trace.value?.steps || [])
const totalSteps = computed(() => steps.value.length)

const currentOutcome = computed(() => {
  if (trace.value?.outcome) return trace.value.outcome
  const hasPending = steps.value.some((s) => s?.requiresApproval) && hitlDecision.value === 'pending'
  if (hasPending) {
    return {
      status: 'awaiting_approval',
      code: 'HITL_PENDING',
      label: '等待人工审批',
      reason: '高危命令已被护栏拦截，请在左侧时间轴选择批准、拒绝或修改参数。',
      remedy: null,
      peakContextPct: 0,
      retriesUsed: 0,
    }
  }
  return {
    status: 'success',
    code: 'VERIFIED',
    label: '验证通过 · 已交付',
    reason: '所有步骤完成并通过最终检验。',
    remedy: null,
    peakContextPct: 0,
    retriesUsed: 0,
  }
})

const knobApplicability = computed(() => {
  if (typeof playgroundEngine.getKnobApplicability === 'function') {
    return playgroundEngine.getKnobApplicability(scenarioId.value, snapshotConfig()) || {}
  }
  return {}
})

const currentStep = computed(() => {
  if (!steps.value.length) return null
  const idx = Math.min(Math.max(currentStepIndex.value, 0), steps.value.length - 1)
  return steps.value[idx]
})

const totalDurationMs = computed(() => {
  if (trace.value?.totalDurationMs > 0) return trace.value.totalDurationMs
  let sum = 0
  for (const s of steps.value) {
    sum += Number(s?.durationMs ?? s?.latencyMs ?? 220)
  }
  return Math.max(1, sum)
})

const compactionStepIndices = computed(() => {
  if (Array.isArray(trace.value?.compactionStepIndices)) {
    return trace.value.compactionStepIndices
  }
  const indices = []
  steps.value.forEach((s, i) => {
    if (s?.compacting || s?.stage === 'compaction') indices.push(i)
  })
  return indices
})

const branchInfo = computed(() => trace.value?.branchInfo || null)

const isAwaitingApproval = computed(
  () => Boolean(currentStep.value?.requiresApproval) && hitlDecision.value === 'pending'
)

const activeAnatomyPart = computed(() => {
  if (followActivePart.value) {
    return currentStep.value?.activePart || manualSelectedPart.value || ANATOMY_PARTS[0]?.id || 'hopper'
  }
  return manualSelectedPart.value
})

// Single Source of Truth Telemetry for Top Workbench Bar
const telemetry = computed(() => {
  const step = currentStep.value
  const stats = trace.value?.metrics || trace.value?.summaryStats || null
  const lastStep = steps.value[steps.value.length - 1] || null

  const contextUsed = Number(step?.tokens?.contextUsed ?? step?.contextTokens ?? 0)
  const contextBudget = Math.max(
    1,
    Number(step?.tokens?.contextBudget ?? step?.contextBudget ?? config.contextBudget)
  )
  const contextPct =
    step?.contextPct !== undefined
      ? Number(step.contextPct)
      : Math.round((contextUsed / contextBudget) * 100)

  return {
    modelCalls: stats?.modelCalls ?? lastStep?.modelCallsTotal ?? step?.modelCallsTotal ?? 0,
    toolCalls: stats?.toolCalls ?? lastStep?.toolCallsTotal ?? step?.toolCallsTotal ?? 0,
    contextUsed,
    contextBudget,
    contextPct,
    totalDurationMs: totalDurationMs.value,
    costUsd: stats?.totalCostUsd ?? stats?.costUsd ?? lastStep?.costUsd ?? step?.costUsd ?? 0,
    isContextAlert: contextPct >= 86 || step?.faultTriggered === 'contextOverflow',
    compactedSaved: step?.compactedSavedTokens ?? 0,
  }
})

// Deterministic local fallback for compareRuns if engine hasn't exported it yet
const fallbackCompareRuns = (baseTrace, candTrace) => {
  const summarize = (t) => {
    const st = t?.steps || []
    const last = st[st.length - 1] || null
    const m = t?.metrics || t?.summaryStats || {}
    const peakPct =
      m.peakContextPct ??
      t?.outcome?.peakContextPct ??
      Math.max(0, ...st.map((s) => Number(s?.contextPct || 0)))
    return {
      totalSteps: m.totalSteps ?? st.length,
      modelCalls: m.modelCalls ?? last?.modelCallsTotal ?? 0,
      toolCalls: m.toolCalls ?? last?.toolCallsTotal ?? 0,
      peakContextPct: peakPct,
      totalCostUsd: m.totalCostUsd ?? last?.costUsd ?? 0,
      totalDurationMs: m.totalDurationMs ?? t?.totalDurationMs ?? 0,
      retries: m.retries ?? t?.outcome?.retriesUsed ?? 0,
      outcomeLabel: t?.outcome?.label || '验证通过',
      outcomeStatus: t?.outcome?.status || 'success',
    }
  }
  const b = summarize(baseTrace)
  const c = summarize(candTrace)
  const fmtDur = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${Math.round(ms)}ms`)
  const signed = (n, unit = '') => (n === 0 ? '0' : `${n > 0 ? '+' : ''}${n}${unit}`)

  const metrics = [
    {
      key: 'totalSteps',
      label: '总步数',
      baseline: b.totalSteps,
      candidate: c.totalSteps,
      baselineText: `${b.totalSteps} 步`,
      candidateText: `${c.totalSteps} 步`,
      delta: c.totalSteps - b.totalSteps,
      deltaText: signed(c.totalSteps - b.totalSteps, ' 步'),
      better: 'lower',
      improved: c.totalSteps < b.totalSteps ? true : c.totalSteps > b.totalSteps ? false : null,
    },
    {
      key: 'modelCalls',
      label: '模型调用',
      baseline: b.modelCalls,
      candidate: c.modelCalls,
      baselineText: `${b.modelCalls} 次`,
      candidateText: `${c.modelCalls} 次`,
      delta: c.modelCalls - b.modelCalls,
      deltaText: signed(c.modelCalls - b.modelCalls, ' 次'),
      better: 'lower',
      improved: c.modelCalls < b.modelCalls ? true : c.modelCalls > b.modelCalls ? false : null,
    },
    {
      key: 'toolCalls',
      label: '工具调用',
      baseline: b.toolCalls,
      candidate: c.toolCalls,
      baselineText: `${b.toolCalls} 次`,
      candidateText: `${c.toolCalls} 次`,
      delta: c.toolCalls - b.toolCalls,
      deltaText: signed(c.toolCalls - b.toolCalls, ' 次'),
      better: 'none',
      improved: null,
    },
    {
      key: 'peakContextPct',
      label: '峰值上下文',
      baseline: b.peakContextPct,
      candidate: c.peakContextPct,
      baselineText: `${b.peakContextPct}%`,
      candidateText: `${c.peakContextPct}%`,
      delta: c.peakContextPct - b.peakContextPct,
      deltaText: signed(c.peakContextPct - b.peakContextPct, '%'),
      better: 'lower',
      improved: c.peakContextPct < b.peakContextPct ? true : c.peakContextPct > b.peakContextPct ? false : null,
    },
    {
      key: 'totalCostUsd',
      label: '估算成本',
      baseline: b.totalCostUsd,
      candidate: c.totalCostUsd,
      baselineText: playgroundEngine.formatCost(b.totalCostUsd),
      candidateText: playgroundEngine.formatCost(c.totalCostUsd),
      delta: Number((c.totalCostUsd - b.totalCostUsd).toFixed(5)),
      deltaText:
        Math.abs(c.totalCostUsd - b.totalCostUsd) < 0.00005
          ? '0'
          : `${c.totalCostUsd > b.totalCostUsd ? '+' : '-'}${playgroundEngine.formatCost(Math.abs(c.totalCostUsd - b.totalCostUsd))}`,
      better: 'lower',
      improved: c.totalCostUsd < b.totalCostUsd ? true : c.totalCostUsd > b.totalCostUsd ? false : null,
    },
    {
      key: 'totalDurationMs',
      label: '总耗时',
      baseline: b.totalDurationMs,
      candidate: c.totalDurationMs,
      baselineText: fmtDur(b.totalDurationMs),
      candidateText: fmtDur(c.totalDurationMs),
      delta: c.totalDurationMs - b.totalDurationMs,
      deltaText:
        c.totalDurationMs === b.totalDurationMs
          ? '0'
          : `${c.totalDurationMs > b.totalDurationMs ? '+' : '-'}${fmtDur(Math.abs(c.totalDurationMs - b.totalDurationMs))}`,
      better: 'lower',
      improved: c.totalDurationMs < b.totalDurationMs ? true : c.totalDurationMs > b.totalDurationMs ? false : null,
    },
    {
      key: 'retries',
      label: '重试次数',
      baseline: b.retries,
      candidate: c.retries,
      baselineText: `${b.retries} 次`,
      candidateText: `${c.retries} 次`,
      delta: c.retries - b.retries,
      deltaText: signed(c.retries - b.retries, ' 次'),
      better: 'lower',
      improved: c.retries < b.retries ? true : c.retries > b.retries ? false : null,
    },
    {
      key: 'outcome',
      label: '最终结局',
      baseline: b.outcomeLabel,
      candidate: c.outcomeLabel,
      baselineText: b.outcomeLabel,
      candidateText: c.outcomeLabel,
      delta: b.outcomeLabel === c.outcomeLabel ? 0 : 1,
      deltaText: b.outcomeLabel === c.outcomeLabel ? '无变化' : '已变化',
      better: 'none',
      improved:
        b.outcomeStatus === c.outcomeStatus
          ? null
          : c.outcomeStatus === 'success'
            ? true
            : ['failed', 'aborted', 'unsafe'].includes(c.outcomeStatus)
              ? false
              : null,
    },
  ]

  const bSteps = baseTrace?.steps || []
  const cSteps = candTrace?.steps || []
  const maxLen = Math.max(bSteps.length, cSteps.length)
  const stepDiff = []
  let firstDivergenceStep = null
  for (let i = 0; i < maxLen; i += 1) {
    const bs = bSteps[i] || null
    const cs = cSteps[i] || null
    let kind = 'same'
    if (!bs && cs) kind = 'added'
    else if (bs && !cs) kind = 'removed'
    else if (bs.title !== cs.title || bs.status !== cs.status) kind = 'changed'
    if (kind !== 'same' && firstDivergenceStep === null) {
      firstDivergenceStep = i
    }
    stepDiff.push({
      index: i,
      baselineTitle: bs?.title || null,
      candidateTitle: cs?.title || null,
      kind,
    })
  }

  return {
    metrics,
    firstDivergenceStep,
    outcomeChanged: b.outcomeLabel !== c.outcomeLabel || b.outcomeStatus !== c.outcomeStatus,
    stepDiff,
  }
}

const normalizeComparison = (raw, baseTrace, candTrace) => {
  if (!raw || !Array.isArray(raw.metrics)) return fallbackCompareRuns(baseTrace, candTrace)
  const fmtDur = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${Math.round(ms)}ms`)

  const formattedMetrics = raw.metrics.map((row) => {
    if (row.baselineText !== undefined && row.candidateText !== undefined) {
      return row
    }
    const key = String(row.key || '')
    const fmtVal = (v) => {
      if (typeof v !== 'number') return String(v ?? '—')
      if (key.toLowerCase().includes('cost')) return playgroundEngine.formatCost(v)
      if (key.toLowerCase().includes('duration') || key.toLowerCase().includes('ms')) return fmtDur(v)
      if (key.toLowerCase().includes('pct')) return `${v}%`
      if (key.toLowerCase().includes('token')) return playgroundEngine.formatTokens(v)
      return String(v)
    }
    const fmtDelta = (d) => {
      if (typeof d !== 'number') return String(d ?? '—')
      if (Math.abs(d) < 0.00001) return '0'
      const sign = d > 0 ? '+' : '-'
      const abs = Math.abs(d)
      if (key.toLowerCase().includes('cost')) return `${sign}${playgroundEngine.formatCost(abs)}`
      if (key.toLowerCase().includes('duration') || key.toLowerCase().includes('ms')) return `${sign}${fmtDur(abs)}`
      if (key.toLowerCase().includes('pct')) return `${sign}${Math.round(abs)}%`
      if (key.toLowerCase().includes('token')) return `${sign}${playgroundEngine.formatTokens(abs)}`
      return `${sign}${abs}`
    }
    const deltaNum = typeof row.delta === 'number' ? row.delta : 0
    let improved = row.improved ?? null
    if (improved === null && deltaNum !== 0) {
      if (row.better === 'lower') improved = deltaNum < 0
      else if (row.better === 'higher') improved = deltaNum > 0
    }
    return {
      ...row,
      baselineText: fmtVal(row.baseline),
      candidateText: fmtVal(row.candidate),
      deltaText: row.deltaText ?? fmtDelta(row.delta),
      improved,
    }
  })

  // Ensure outcome row is shown if engine compareRuns didn't include it in metrics[]
  const hasOutcomeRow = formattedMetrics.some((r) => String(r.key).toLowerCase().includes('outcome'))
  if (!hasOutcomeRow) {
    const bOut = baseTrace?.outcome?.label || '验证通过'
    const cOut = candTrace?.outcome?.label || '验证通过'
    const bSt = baseTrace?.outcome?.status || 'success'
    const cSt = candTrace?.outcome?.status || 'success'
    formattedMetrics.push({
      key: 'outcome',
      label: '最终结局',
      baseline: bOut,
      candidate: cOut,
      baselineText: bOut,
      candidateText: cOut,
      delta: bOut === cOut ? 0 : 1,
      deltaText: bOut === cOut ? '无变化' : '已变化',
      better: 'none',
      improved:
        bSt === cSt ? null : cSt === 'success' ? true : ['failed', 'aborted', 'unsafe'].includes(cSt) ? false : null,
    })
  }

  return {
    ...raw,
    metrics: formattedMetrics,
  }
}

const buildRunLabel = (scId, cfg, hitl) => {
  const sc = PLAYGROUND_SCENARIOS.find((s) => s.id === scId)
  const code = sc?.code || 'USER'
  const tier = MODEL_TIERS.find((t) => t.id === cfg.modelTier)?.zhLabel || cfg.modelTier
  const bud = `${Math.round((Number(cfg.contextBudget) || 32000) / 1000)}k`
  const faultCount = Object.values(cfg.faults || {}).filter(Boolean).length
  const parts = [code, tier, bud]
  if (cfg.autoCompaction === false) parts.push('压缩关')
  else parts.push(`阈值${Math.round((Number(cfg.compactionThreshold) || 0.78) * 100)}%`)
  if (Number(cfg.maxSteps) < 16) parts.push(`限${cfg.maxSteps}步`)
  if (faultCount > 0) parts.push(`${faultCount}故障`)
  if (hitl && hitl !== 'pending') parts.push(`HITL:${hitl}`)
  return parts.join(' · ')
}

const candidateRunLabel = computed(() =>
  buildRunLabel(scenarioId.value, snapshotConfig(), hitlDecision.value)
)

const runComparison = computed(() => {
  if (!baselineSnapshot.value?.trace) return null
  const baseT = baselineSnapshot.value.trace
  const candT = trace.value
  if (typeof playgroundEngine.compareRuns === 'function') {
    const raw = playgroundEngine.compareRuns(baseT, candT)
    return normalizeComparison(raw, baseT, candT)
  }
  return fallbackCompareRuns(baseT, candT)
})

// Instant Feedback Banner Helper
const showBanner = (summary, tone = 'teal', durationMs = 6000) => {
  if (bannerTimeoutId !== null) {
    clearTimeout(bannerTimeoutId)
    bannerTimeoutId = null
  }
  recalcBanner.value = { summary, tone }
  if (durationMs > 0) {
    bannerTimeoutId = setTimeout(() => {
      recalcBanner.value = null
      bannerTimeoutId = null
    }, durationMs)
  }
}

const dismissBanner = () => {
  if (bannerTimeoutId !== null) {
    clearTimeout(bannerTimeoutId)
    bannerTimeoutId = null
  }
  recalcBanner.value = null
}

// Playback Engine
const clearPlayTimer = () => {
  if (playTimeoutId !== null) {
    clearTimeout(playTimeoutId)
    playTimeoutId = null
  }
}

const stopPlayback = () => {
  isPlaying.value = false
  clearPlayTimer()
}

const scheduleNextTick = () => {
  clearPlayTimer()
  if (!isPlaying.value) return

  const step = currentStep.value
  if (step?.requiresApproval && hitlDecision.value === 'pending') {
    stopPlayback()
    return
  }

  if (currentStepIndex.value >= totalSteps.value - 1) {
    stopPlayback()
    return
  }

  const baseDelay = currentTier.value?.stepDelayMs || 1250
  const delay = Math.max(260, Math.round(baseDelay / speedMultiplier.value))

  playTimeoutId = setTimeout(() => {
    playTimeoutId = null
    if (!isPlaying.value) return
    if (currentStepIndex.value < totalSteps.value - 1) {
      currentStepIndex.value += 1
      const landed = currentStep.value
      if (landed?.requiresApproval && hitlDecision.value === 'pending') {
        stopPlayback()
        return
      }
      if (currentStepIndex.value >= totalSteps.value - 1) {
        stopPlayback()
        return
      }
      scheduleNextTick()
    } else {
      stopPlayback()
    }
  }, delay)
}

const startPlayback = (fromCurrent = false) => {
  if (!totalSteps.value) return
  if (isAwaitingApproval.value) return
  if (!fromCurrent && currentStepIndex.value >= totalSteps.value - 1) {
    currentStepIndex.value = 0
    if (workbenchMode.value !== 'challenge') {
      hitlDecision.value = 'pending'
      modifiedArgs.value = ''
    }
  }
  isPlaying.value = true
  scheduleNextTick()
}

const togglePlay = () => {
  if (isPlaying.value) {
    stopPlayback()
  } else {
    startPlayback(false)
  }
}

const replayFromCurrent = () => {
  startPlayback(true)
}

const stepBack = () => {
  stopPlayback()
  if (currentStepIndex.value > 0) {
    currentStepIndex.value -= 1
  }
}

const stepForward = () => {
  stopPlayback()
  if (isAwaitingApproval.value) return
  if (currentStepIndex.value < totalSteps.value - 1) {
    currentStepIndex.value += 1
  }
}

const resetTrace = () => {
  stopPlayback()
  hitlDecision.value = 'pending'
  modifiedArgs.value = ''
  currentStepIndex.value = 0
  followActivePart.value = true
}

const jumpToStep = (idx) => {
  stopPlayback()
  if (idx < 0 || idx >= totalSteps.value) return
  currentStepIndex.value = idx
  followActivePart.value = true
}

const setSpeed = (mult) => {
  speedMultiplier.value = mult
  if (isPlaying.value) {
    scheduleNextTick()
  }
}

// Instant Recalculation Handler whenever ANY Harness knob/fault changes
const runRecalculationTransition = async (mutateFn) => {
  const prevSteps = steps.value.length
  const prevOutcome = currentOutcome.value
  const prevCost = Number(trace.value?.metrics?.totalCostUsd ?? trace.value?.summaryStats?.totalCostUsd ?? 0)
  const prevPeak = Number(
    trace.value?.metrics?.peakContextPct ??
      prevOutcome?.peakContextPct ??
      Math.max(0, ...steps.value.map((s) => Number(s?.contextPct || 0)))
  )

  stopPlayback()
  mutateFn()
  lastEvaluation.value = null

  await nextTick()

  const nextSteps = steps.value.length
  const nextOutcome = currentOutcome.value
  const nextCost = Number(trace.value?.metrics?.totalCostUsd ?? trace.value?.summaryStats?.totalCostUsd ?? 0)
  const nextPeak = Number(
    trace.value?.metrics?.peakContextPct ??
      nextOutcome?.peakContextPct ??
      Math.max(0, ...steps.value.map((s) => Number(s?.contextPct || 0)))
  )

  const parts = []
  if (prevSteps !== nextSteps) {
    parts.push(`步数 ${prevSteps} → ${nextSteps}`)
  }
  if ((prevOutcome?.label || '') !== (nextOutcome?.label || '')) {
    parts.push(`结局 ${prevOutcome?.label || '—'} → ${nextOutcome?.label || '—'}`)
  }
  if (Math.abs(prevPeak - nextPeak) >= 1) {
    parts.push(`峰值水位 ${prevPeak}% → ${nextPeak}%`)
  }
  if (Math.abs(prevCost - nextCost) >= 0.0005 && parts.length < 2) {
    parts.push(
      `成本 ${playgroundEngine.formatCost(prevCost)} → ${playgroundEngine.formatCost(nextCost)}`
    )
  }

  const isBadOutcome = ['failed', 'aborted', 'unsafe'].includes(nextOutcome?.status)
  if (parts.length > 0) {
    showBanner(`已按新参数重算：${parts.join('，')}`, isBadOutcome ? 'rose' : 'teal')
  } else {
    showBanner('参数已更新，当前场景下执行指标未产生变化', 'neutral', 4000)
  }

  followActivePart.value = true
  if (prefersReducedMotion()) {
    currentStepIndex.value = Math.max(0, nextSteps - 1)
  } else {
    currentStepIndex.value = 0
    startPlayback(true)
  }
}

// Scenario, Prompt & Harness Config Handlers
const selectPresetScenario = (id) => {
  if (workbenchMode.value === 'challenge' && id !== scenarioId.value) return
  stopPlayback()
  const found = PLAYGROUND_SCENARIOS.find((s) => s.id === id)
  if (!found) return
  scenarioId.value = found.id
  customPromptInput.value = found.prompt
  hitlDecision.value = 'pending'
  modifiedArgs.value = ''
  currentStepIndex.value = 0
  followActivePart.value = true
  dismissBanner()
}

const selectCustomMode = () => {
  if (workbenchMode.value === 'challenge') return
  stopPlayback()
  scenarioId.value = 'custom'
  hitlDecision.value = 'pending'
  modifiedArgs.value = ''
  currentStepIndex.value = 0
  followActivePart.value = true
  dismissBanner()
}

const runPrompt = async () => {
  stopPlayback()
  const trimmed = customPromptInput.value.trim()
  if (!trimmed) {
    customPromptInput.value = initialScenario.prompt || '请排查支付重试逻辑中的死循环并补齐单元测试'
  }
  if (workbenchMode.value !== 'challenge' && scenarioId.value !== 'custom' && isPromptModified.value) {
    scenarioId.value = 'custom'
  }
  if (workbenchMode.value !== 'challenge') {
    hitlDecision.value = 'pending'
    modifiedArgs.value = ''
  }
  currentStepIndex.value = 0
  followActivePart.value = true
  await nextTick()
  if (prefersReducedMotion()) {
    currentStepIndex.value = Math.max(0, totalSteps.value - 1)
  } else {
    startPlayback(true)
  }
}

const updateConfig = ({ key, value }) => {
  if (!(key in config)) return
  if (lockedKnobs.value.includes(key)) return
  if (config[key] === value) return
  runRecalculationTransition(() => {
    config[key] = value
  })
}

const toggleFault = (faultId) => {
  if (lockedKnobs.value.includes('faults') || lockedKnobs.value.includes(`faults.${faultId}`) || lockedKnobs.value.includes(faultId)) {
    return
  }
  runRecalculationTransition(() => {
    config.faults[faultId] = !config.faults[faultId]
  })
}

const resetConfig = () => {
  if (lockedKnobs.value.length > 0) return
  runRecalculationTransition(() => {
    applyConfigSnapshot(DEFAULT_PLAYGROUND_CONFIG)
  })
}

// Baseline & Run Diff Handlers
const cloneTraceSafe = (t) => {
  try {
    return JSON.parse(JSON.stringify(t))
  } catch {
    return t
  }
}

const captureBaseline = () => {
  baselineSnapshot.value = {
    trace: cloneTraceSafe(trace.value),
    label: candidateRunLabel.value,
  }
  showBanner(`已将当前运行设为基线（${baselineSnapshot.value.label}）`, 'teal', 4200)
}

const toggleDiffPanel = () => {
  if (!showDiffPanel.value && !baselineSnapshot.value) {
    // Effortless first-click diff: auto-snapshot default config trace of current scenario
    const defaultTrace = playgroundEngine.compilePlaygroundTrace({
      scenarioId: scenarioId.value,
      customPrompt: customPromptInput.value,
      config: { ...DEFAULT_PLAYGROUND_CONFIG, faults: buildDefaultFaults() },
      hitlDecision: 'pending',
      modifiedArgs: '',
    })
    baselineSnapshot.value = {
      trace: cloneTraceSafe(defaultTrace),
      label: buildRunLabel(scenarioId.value, DEFAULT_PLAYGROUND_CONFIG, 'pending') + '（默认基线）',
    }
  }
  showDiffPanel.value = !showDiffPanel.value
}

// Challenge Mode Handlers
const loadChallenge = (chId) => {
  const ch = HARNESS_CHALLENGES.find((c) => c.id === chId) || HARNESS_CHALLENGES[0]
  if (!ch) return
  stopPlayback()
  activeChallengeId.value = ch.id
  const sc = PLAYGROUND_SCENARIOS.find((s) => s.id === ch.scenarioId) || PLAYGROUND_SCENARIOS[0]
  scenarioId.value = ch.scenarioId
  customPromptInput.value = sc?.prompt || ''
  applyConfigSnapshot({
    ...DEFAULT_PLAYGROUND_CONFIG,
    ...(ch.initialConfig || {}),
    faults: {
      ...buildDefaultFaults(),
      ...(ch.initialFaults || {}),
    },
  })
  hitlDecision.value = 'pending'
  modifiedArgs.value = ''
  currentStepIndex.value = 0
  followActivePart.value = true
  lastEvaluation.value = null
  dismissBanner()
}

const handleModeSwitch = (nextMode) => {
  if (nextMode === workbenchMode.value) return
  stopPlayback()
  if (nextMode === 'challenge') {
    savedExploreState.value = {
      scenarioId: scenarioId.value,
      prompt: customPromptInput.value,
      config: snapshotConfig(),
      hitlDecision: hitlDecision.value,
      modifiedArgs: modifiedArgs.value,
    }
    workbenchMode.value = 'challenge'
    loadChallenge(activeChallengeId.value || HARNESS_CHALLENGES[0]?.id)
  } else {
    workbenchMode.value = 'explore'
    lastEvaluation.value = null
    if (savedExploreState.value) {
      scenarioId.value = savedExploreState.value.scenarioId
      customPromptInput.value = savedExploreState.value.prompt
      applyConfigSnapshot(savedExploreState.value.config)
      hitlDecision.value = savedExploreState.value.hitlDecision
      modifiedArgs.value = savedExploreState.value.modifiedArgs
      currentStepIndex.value = 0
    }
    dismissBanner()
  }
}

const handleEvaluateChallenge = () => {
  const ch = activeChallenge.value
  if (!ch) return
  stopPlayback()
  currentStepIndex.value = Math.max(0, totalSteps.value - 1)
  followActivePart.value = true

  const evalFn =
    typeof playgroundEngine.evaluateChallenge === 'function'
      ? playgroundEngine.evaluateChallenge
      : evaluateChallengeFromData

  const result = evalFn(ch, trace.value, {
    config: snapshotConfig(),
    hitlDecision: hitlDecision.value,
  })
  lastEvaluation.value = result

  if (result?.passed) {
    const prev = challengeProgress.value[ch.id] || {}
    const bestScore = Math.max(Number(prev.bestScore || 0), Number(result.score || 0))
    challengeProgress.value = {
      ...challengeProgress.value,
      [ch.id]: {
        passed: true,
        bestScore,
        badge: ch.badge || ch.code,
      },
    }
    persistChallengeProgress()
    showBanner(`挑战通过！${ch.code} 得分 ${result.score}/100，已解锁徽章「${ch.badge}」`, 'teal', 5500)
  } else {
    showBanner(`${ch.code} 尚未达标（得分 ${result?.score ?? 0}/100），请查看下方逐项诊断提示`, 'rose', 5500)
  }
}

const handleResetChallenge = () => {
  loadChallenge(activeChallengeId.value)
  showBanner('已重置当前挑战为初始故障配置', 'neutral', 3500)
}

const handleClearProgress = () => {
  challengeProgress.value = {}
  lastEvaluation.value = null
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // Ignore storage removal errors
  }
  showBanner('已清空全部挑战进度与徽章记录', 'neutral', 3500)
}

// 3-Way HITL Fork Handler
const handleHitlDecision = async ({ decision, modifiedArgs: nextMod }) => {
  stopPlayback()
  const gateIdx = steps.value.findIndex((s) => s?.requiresApproval)
  hitlDecision.value = decision
  if (decision === 'modified') {
    modifiedArgs.value = nextMod || ''
  }
  lastEvaluation.value = null
  await nextTick()
  const targetIdx = gateIdx >= 0 ? Math.min(gateIdx + 1, totalSteps.value - 1) : currentStepIndex.value
  currentStepIndex.value = targetIdx
  followActivePart.value = true
}

// Anatomy Part Selection
const handleSelectAnatomyPart = (partId) => {
  if (!partId) return
  manualSelectedPart.value = partId
  followActivePart.value = false
}

// Mobile Smooth Jump to Inspector
const jumpToInspector = () => {
  if (!inspectorPaneRef.value) return
  inspectorPaneRef.value.scrollIntoView({
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    block: 'start',
  })
}

// Keyboard Navigation inside Workbench (ignores text inputs/textareas/selects)
const handleWorkbenchKeydown = (e) => {
  const tag = String(e.target?.tagName || '').toUpperCase()
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
    return
  }
  if (e.ctrlKey || e.metaKey || e.altKey) {
    return
  }
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    stepBack()
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    stepForward()
  } else if (e.key === ' ') {
    e.preventDefault()
    togglePlay()
  } else if (e.key === 'r' || e.key === 'R') {
    e.preventDefault()
    resetTrace()
  } else if (e.key === 'Home') {
    e.preventDefault()
    jumpToStep(0)
  } else if (e.key === 'End') {
    e.preventDefault()
    jumpToStep(Math.max(0, totalSteps.value - 1))
  } else if (e.key === 'c' || e.key === 'C') {
    e.preventDefault()
    toggleDiffPanel()
  } else if (e.key === '?') {
    e.preventDefault()
    showShortcutsHelp.value = !showShortcutsHelp.value
  } else if (e.key === 'Escape') {
    if (showShortcutsHelp.value) {
      e.preventDefault()
      showShortcutsHelp.value = false
    } else if (showDiffPanel.value) {
      e.preventDefault()
      showDiffPanel.value = false
    }
  }
}

// Subtle inspector refresh pulse on step change
const pulseInspector = async () => {
  await nextTick()
  if (!inspectorPaneRef.value || prefersReducedMotion()) return
  gsap.fromTo(
    inspectorPaneRef.value,
    { opacity: 0.78 },
    { opacity: 1, duration: 0.22, ease: 'power3.out', clearProps: 'opacity' }
  )
}

watch(currentStepIndex, () => {
  pulseInspector()
})

watch(totalSteps, (len) => {
  if (len === 0) {
    currentStepIndex.value = 0
    stopPlayback()
    return
  }
  if (currentStepIndex.value >= len) {
    currentStepIndex.value = len - 1
  }
})

watch(
  () => [currentStep.value?.requiresApproval, hitlDecision.value],
  ([req, dec]) => {
    if (req && dec === 'pending' && isPlaying.value) {
      stopPlayback()
    }
  }
)

onUnmounted(() => {
  clearPlayTimer()
  if (bannerTimeoutId !== null) {
    clearTimeout(bannerTimeoutId)
    bannerTimeoutId = null
  }
})
</script>

<template>
  <section id="playground" class="section-block wb-section">
    <div class="wb-container">
      <!-- Editorial Section Header -->
      <header class="section-header">
        <div class="wb-eyebrow-row">
          <span class="section-eyebrow">INTERACTIVE SANDBOX · 可调参 Agent 执行沙盒</span>
          <span class="epistemic-badge epistemic-badge--synthesis">
            参数控制台 × 故障注入 × 工程挑战 × 基线对比
          </span>
        </div>
        <h2 class="section-title">Agent Harness 执行工作台与上下文检视器</h2>
        <p class="section-lead">
          亲手调整模型档位、上下文预算、压缩阈值、步数与重试上限，并注入超时、溢出、Schema 报错或提示注入故障，即时观察执行轨迹与最终结局如何分叉。切到「挑战模式」完成 5 道工程排错题，或将任意运行设为基线，并排对比参数改动前后的 Token 水位、成本与分叉点。
        </p>
      </header>

      <!-- Studio Workbench Frame -->
      <div
        ref="workbenchRef"
        class="wb-frame"
        tabindex="0"
        aria-label="Agent Harness 交互式执行工作台（可使用左右方向键步进、空格播放、R 重置、Home/End 跳首尾、C 对比基线、? 查看快捷键）"
        @keydown="handleWorkbenchKeydown"
      >
        <!-- Top Bar: Mode Switch + Baseline Actions + Scenario Tabs + Telemetry + Outcome + Prompt -->
        <ScenarioControls
          ref="controlsRef"
          :workbench-mode="workbenchMode"
          :solved-challenge-count="solvedChallengeCount"
          :total-challenge-count="HARNESS_CHALLENGES.length"
          :has-baseline="Boolean(baselineSnapshot)"
          :is-diff-open="showDiffPanel"
          :scenarios="PLAYGROUND_SCENARIOS"
          :scenario-id="scenarioId"
          :prompt-input="customPromptInput"
          :is-prompt-modified="isPromptModified"
          :outcome="currentOutcome"
          :telemetry="telemetry"
          @update:workbench-mode="handleModeSwitch"
          @capture-baseline="captureBaseline"
          @toggle-diff="toggleDiffPanel"
          @select-scenario="selectPresetScenario"
          @select-custom="selectCustomMode"
          @update:prompt-input="customPromptInput = $event"
          @run-prompt="runPrompt"
        />

        <!-- Challenge Mode Deck (only in challenge mode) -->
        <ChallengeBar
          v-if="workbenchMode === 'challenge'"
          :challenges="HARNESS_CHALLENGES"
          :active-challenge-id="activeChallengeId"
          :progress="challengeProgress"
          :last-evaluation="lastEvaluation"
          :current-outcome="currentOutcome"
          @select-challenge="loadChallenge"
          @evaluate-challenge="handleEvaluateChallenge"
          @reset-challenge="handleResetChallenge"
          @clear-progress="handleClearProgress"
        />

        <!-- Visible Tactile Studio Knobs Console -->
        <HarnessKnobsPanel
          :config="config"
          :scenario-id="scenarioId"
          :model-tiers="MODEL_TIERS"
          :context-budgets="CONTEXT_BUDGETS"
          :guardrail-policies="GUARDRAIL_POLICIES"
          :fault-options="FAULT_OPTIONS"
          :compaction-thresholds="safeCompactionThresholds"
          :max-steps-range="safeMaxStepsRange"
          :tool-retry-limits="safeToolRetryLimits"
          :is-config-customized="isConfigCustomized"
          :locked-knobs="lockedKnobs"
          :applicability="knobApplicability"
          :recalc-banner="recalcBanner"
          @update-config="updateConfig"
          @toggle-fault="toggleFault"
          @reset-config="resetConfig"
          @dismiss-banner="dismissBanner"
        />

        <!-- Toggleable Run Diff Comparison Panel -->
        <RunDiffPanel
          v-if="showDiffPanel && baselineSnapshot"
          :baseline-trace="baselineSnapshot.trace"
          :baseline-label="baselineSnapshot.label"
          :candidate-trace="trace"
          :candidate-label="candidateRunLabel"
          :comparison="runComparison"
          :current-step-index="currentStepIndex"
          @close="showDiffPanel = false"
          @jump-step="jumpToStep"
          @capture-baseline="captureBaseline"
        />

        <!-- Synchronized Split Body: Left Trace Waterfall | Right Context Inspector -->
        <div class="wb-split">
          <div class="wb-left-pane">
            <TraceWaterfall
              :steps="steps"
              :current-step-index="currentStepIndex"
              :total-duration-ms="totalDurationMs"
              :compaction-step-indices="compactionStepIndices"
              :branch-info="branchInfo"
              :is-playing="isPlaying"
              :speed-multiplier="speedMultiplier"
              :hitl-decision="hitlDecision"
              :modified-args="modifiedArgs"
              :outcome="currentOutcome"
              :compaction-threshold="config.compactionThreshold"
              :auto-compaction="config.autoCompaction"
              @select-step="jumpToStep"
              @toggle-play="togglePlay"
              @replay-from-current="replayFromCurrent"
              @step-back="stepBack"
              @step-forward="stepForward"
              @reset-trace="resetTrace"
              @set-speed="setSpeed"
              @hitl-decision="handleHitlDecision"
              @jump-inspector="jumpToInspector"
            />
          </div>

          <div ref="inspectorPaneRef" class="wb-right-pane">
            <ContextInspector
              :step="currentStep"
              :config="config"
              :view-mode="viewMode"
              :selected-part="activeAnatomyPart"
              :is-playing="isPlaying"
              :hitl-decision="hitlDecision"
              :outcome="currentOutcome"
              @update:view-mode="viewMode = $event"
              @select-part="handleSelectAnatomyPart"
            />
          </div>
        </div>

        <!-- Keyboard Shortcuts Help Popover (toggled via ? key or footer button) -->
        <div
          v-if="showShortcutsHelp"
          class="wb-shortcuts-pop"
          role="dialog"
          aria-label="工作台键盘快捷键说明"
        >
          <div class="wb-sp-head">
            <strong class="wb-sp-title">键盘快捷键（工作台聚焦且光标不在输入框内生效）</strong>
            <button
              type="button"
              class="wb-sp-close mono"
              aria-label="关闭快捷键说明"
              @click="showShortcutsHelp = false"
            >
              Esc 关闭
            </button>
          </div>
          <div class="wb-sp-grid mono">
            <div class="wb-sp-item"><kbd>←</kbd> / <kbd>→</kbd><span>上一步 / 下一步</span></div>
            <div class="wb-sp-item"><kbd>Space</kbd><span>播放 / 暂停</span></div>
            <div class="wb-sp-item"><kbd>R</kbd><span>重置到第 1 步</span></div>
            <div class="wb-sp-item"><kbd>Home</kbd> / <kbd>End</kbd><span>跳到首步 / 末步</span></div>
            <div class="wb-sp-item"><kbd>C</kbd><span>开关基线对比面板</span></div>
            <div class="wb-sp-item"><kbd>?</kbd><span>显示 / 隐藏快捷键说明</span></div>
          </div>
        </div>

        <!-- Subtle Keyboard Hint Footer Bar -->
        <div class="wb-footer mono">
          <div class="wb-footer-keys">
            <span>快捷键：← / → 步进 · Space 播放/暂停 · R 重置 · Home/End 首尾 · C 对比基线</span>
          </div>
          <button
            type="button"
            class="wb-help-btn mono"
            :aria-expanded="showShortcutsHelp"
            @click="showShortcutsHelp = !showShortcutsHelp"
          >
            <kbd>?</kbd>
            <span>快捷键</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.wb-section {
  background-color: var(--surface-canvas, #f9fafb);
}

.wb-container {
  width: 100%;
  max-width: 1340px;
  margin: 0 auto;
  padding: 0 clamp(1rem, 3.2vw, 2.5rem);
}

.wb-eyebrow-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  margin-bottom: 14px;
}

.wb-eyebrow-row .section-eyebrow {
  margin-bottom: 0;
}

/* Unified Studio Workbench Frame */
.wb-frame {
  border-radius: 16px;
  border: 1px solid var(--border-strong, rgba(212, 212, 216, 0.95));
  background-color: var(--surface-card, #ffffff);
  box-shadow: var(--shadow-elevated, 0 28px 56px -18px rgba(24, 24, 27, 0.08));
  min-width: 0;
  outline: none;
  position: relative;
}

.wb-frame:focus-visible {
  box-shadow: 0 0 0 2px var(--accent-primary, #0f766e), var(--shadow-elevated);
}

/* Synchronized 2-Column Split on Desktop >= 1200px */
.wb-split {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
  align-items: start;
  min-width: 0;
}

.wb-left-pane {
  min-width: 0;
  border-right: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
}

.wb-right-pane {
  min-width: 0;
  position: sticky;
  top: calc(var(--header-height, 68px) + 12px);
  max-height: calc(100dvh - var(--header-height, 68px) - 24px);
  overflow-y: auto;
  overflow-x: clip;
  overscroll-behavior: contain;
  scroll-margin-top: calc(var(--header-height, 68px) + 14px);
}

/* Keyboard Shortcuts Popover */
.wb-shortcuts-pop {
  padding: 12px 16px;
  border-top: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wb-sp-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.wb-sp-title {
  font-size: 0.78rem;
  color: var(--ink-primary, #18181b);
}

.wb-sp-close {
  min-height: 28px;
  padding: 2px 9px;
  border-radius: 6px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-canvas, #f9fafb);
  color: var(--ink-secondary, #52525b);
  font-size: 0.69rem;
  font-weight: 600;
}

.wb-sp-close:hover {
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-primary, #18181b);
}

.wb-sp-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px 14px;
  font-size: 0.73rem;
}

.wb-sp-item {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ink-secondary, #52525b);
  min-width: 0;
}

.wb-sp-item kbd,
.wb-help-btn kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  padding: 1px 6px;
  border-radius: 5px;
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px solid var(--border-strong, #d4d4d8);
  color: var(--ink-primary, #18181b);
  font-family: var(--font-mono);
  font-size: 0.67rem;
  font-weight: 700;
  flex: none;
}

/* Subtle Footer Chrome */
.wb-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 8px 16px;
  border-top: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-canvas, #f9fafb);
  border-radius: 0 0 15px 15px;
  font-size: 0.7rem;
  color: var(--ink-muted, #71717a);
}

.wb-footer-keys {
  min-width: 0;
}

.wb-help-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 28px;
  padding: 2px 9px;
  border-radius: 6px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-secondary, #52525b);
  font-size: 0.7rem;
  font-weight: 600;
  white-space: nowrap;
}

.wb-help-btn:hover {
  border-color: var(--accent-primary, #0f766e);
  color: var(--accent-primary, #0f766e);
}

.wb-frame button:focus-visible {
  outline: 2px solid var(--accent-primary, #0f766e);
  outline-offset: 2px;
}

/* Mobile & Tablet < 1200px: Clean Single-Column Flow */
@media (max-width: 1199px) {
  .wb-split {
    grid-template-columns: minmax(0, 1fr);
  }

  .wb-left-pane {
    border-right: none;
    border-bottom: 1px solid var(--border-strong, #d4d4d8);
  }

  .wb-right-pane {
    position: static;
    max-height: none;
    overflow-y: visible;
  }
}

@media (max-width: 768px) {
  .wb-container {
    padding: 0 12px;
  }

  .wb-sp-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .wb-footer {
    padding: 9px 12px;
    font-size: 0.67rem;
  }

  .wb-help-btn,
  .wb-sp-close {
    min-height: 44px;
    padding: 0 12px;
  }
}
</style>
