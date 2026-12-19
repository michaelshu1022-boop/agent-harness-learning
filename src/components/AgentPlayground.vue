<script setup>
import { ref, reactive, computed, watch, nextTick, onUnmounted } from 'vue'
import gsap from 'gsap'
import ScenarioControls from './sandbox/ScenarioControls.vue'
import TraceWaterfall from './sandbox/TraceWaterfall.vue'
import ContextInspector from './sandbox/ContextInspector.vue'
import {
  MODEL_TIERS,
  CONTEXT_BUDGETS,
  GUARDRAIL_POLICIES,
  FAULT_OPTIONS,
  ANATOMY_PARTS,
  PLAYGROUND_SCENARIOS,
  DEFAULT_PLAYGROUND_CONFIG,
} from '../data/playgroundScenarios.js'
import { compilePlaygroundTrace } from '../lib/playgroundEngine.js'

// 1. Scenario & Prompt State
const initialScenario = PLAYGROUND_SCENARIOS[0] || {
  id: 'debug-loop',
  prompt: '',
}
const scenarioId = ref(initialScenario.id)
const customPromptInput = ref(initialScenario.prompt || '')

// 2. Harness Configuration State (supports dynamic fault options including schemaError)
const buildDefaultFaults = () => {
  const map = {
    toolTimeout: false,
    contextOverflow: false,
    verifierReject: false,
    schemaError: false,
  }
  FAULT_OPTIONS.forEach((f) => {
    map[f.id] = Boolean(DEFAULT_PLAYGROUND_CONFIG.faults?.[f.id])
  })
  return map
}

const config = reactive({
  modelTier: DEFAULT_PLAYGROUND_CONFIG.modelTier,
  contextBudget: DEFAULT_PLAYGROUND_CONFIG.contextBudget,
  autoCompaction: DEFAULT_PLAYGROUND_CONFIG.autoCompaction,
  guardrailPolicy: DEFAULT_PLAYGROUND_CONFIG.guardrailPolicy,
  faults: buildDefaultFaults(),
})

// 3. HITL 3-Way Fork & Playback State
const hitlDecision = ref('pending') // 'pending' | 'approved' | 'rejected' | 'modified'
const modifiedArgs = ref('')
const currentStepIndex = ref(0)
const isPlaying = ref(false)
const speedMultiplier = ref(1)

// 4. Right Pane Inspector State (Default: Structured View)
const viewMode = ref('structured') // 'structured' | 'anatomy'
const followActivePart = ref(true)
const manualSelectedPart = ref(ANATOMY_PARTS[0]?.id || 'hopper')

// Refs
const workbenchRef = ref(null)
const controlsRef = ref(null)
const inspectorPaneRef = ref(null)

let playTimeoutId = null

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Computed Metadata
const activePresetScenario = computed(
  () => PLAYGROUND_SCENARIOS.find((s) => s.id === scenarioId.value) || null
)

const isPromptModified = computed(() => {
  if (!activePresetScenario.value) return true
  return customPromptInput.value.trim() !== (activePresetScenario.value.prompt || '').trim()
})

const currentTier = computed(
  () => MODEL_TIERS.find((t) => t.id === config.modelTier) || MODEL_TIERS[0]
)

const isConfigCustomized = computed(() => {
  if (config.modelTier !== DEFAULT_PLAYGROUND_CONFIG.modelTier) return true
  if (config.contextBudget !== DEFAULT_PLAYGROUND_CONFIG.contextBudget) return true
  if (config.autoCompaction !== DEFAULT_PLAYGROUND_CONFIG.autoCompaction) return true
  if (config.guardrailPolicy !== DEFAULT_PLAYGROUND_CONFIG.guardrailPolicy) return true
  return Object.values(config.faults).some(Boolean)
})

// Compiled Deterministic Trace
const trace = computed(() =>
  compilePlaygroundTrace({
    scenarioId: scenarioId.value,
    customPrompt: customPromptInput.value,
    config: {
      modelTier: config.modelTier,
      contextBudget: config.contextBudget,
      autoCompaction: config.autoCompaction,
      guardrailPolicy: config.guardrailPolicy,
      faults: { ...config.faults },
    },
    hitlDecision: hitlDecision.value,
    modifiedArgs: modifiedArgs.value,
  })
)

const steps = computed(() => trace.value?.steps || [])
const totalSteps = computed(() => steps.value.length)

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
  const stats = trace.value?.summaryStats || null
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
    hitlDecision.value = 'pending'
    modifiedArgs.value = ''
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

// Scenario, Prompt & Harness Config Handlers
const selectPresetScenario = (id) => {
  stopPlayback()
  const found = PLAYGROUND_SCENARIOS.find((s) => s.id === id)
  if (!found) return
  scenarioId.value = found.id
  customPromptInput.value = found.prompt
  hitlDecision.value = 'pending'
  modifiedArgs.value = ''
  currentStepIndex.value = 0
  followActivePart.value = true
}

const selectCustomMode = () => {
  stopPlayback()
  scenarioId.value = 'custom'
  hitlDecision.value = 'pending'
  modifiedArgs.value = ''
  currentStepIndex.value = 0
  followActivePart.value = true
}

const runPrompt = async () => {
  stopPlayback()
  const trimmed = customPromptInput.value.trim()
  if (!trimmed) {
    customPromptInput.value = initialScenario.prompt || '请排查支付重试逻辑中的死循环并补齐单元测试'
  }
  if (scenarioId.value !== 'custom' && isPromptModified.value) {
    scenarioId.value = 'custom'
  }
  hitlDecision.value = 'pending'
  modifiedArgs.value = ''
  currentStepIndex.value = 0
  followActivePart.value = true
  await nextTick()
  startPlayback(false)
}

const updateConfig = ({ key, value }) => {
  if (key in config) {
    config[key] = value
    if (key === 'modelTier' && isPlaying.value) {
      scheduleNextTick()
    }
  }
}

const toggleFault = (faultId) => {
  config.faults[faultId] = !config.faults[faultId]
}

const resetConfig = () => {
  config.modelTier = DEFAULT_PLAYGROUND_CONFIG.modelTier
  config.contextBudget = DEFAULT_PLAYGROUND_CONFIG.contextBudget
  config.autoCompaction = DEFAULT_PLAYGROUND_CONFIG.autoCompaction
  config.guardrailPolicy = DEFAULT_PLAYGROUND_CONFIG.guardrailPolicy
  const defaults = buildDefaultFaults()
  Object.keys(defaults).forEach((k) => {
    config.faults[k] = defaults[k]
  })
}

// 3-Way HITL Fork Handler
const handleHitlDecision = async ({ decision, modifiedArgs: nextMod }) => {
  stopPlayback()
  const gateIdx = steps.value.findIndex((s) => s?.requiresApproval)
  hitlDecision.value = decision
  if (decision === 'modified') {
    modifiedArgs.value = nextMod || ''
  }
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
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    stepBack()
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    stepForward()
  } else if (e.key === ' ') {
    e.preventDefault()
    togglePlay()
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
})
</script>

<template>
  <section id="playground" class="section-block wb-section">
    <div class="wb-container">
      <!-- Editorial Section Header -->
      <header class="section-header">
        <div class="wb-eyebrow-row">
          <span class="section-eyebrow">INTERACTIVE WORKBENCH · 交互式 Agent 执行工作台</span>
          <span class="epistemic-badge epistemic-badge--synthesis">
            时间旅行瀑布流 × 上下文分层检视 × 3 路 HITL 分叉
          </span>
        </div>
        <h2 class="section-title">Agent Harness 执行工作台与上下文窗口解剖器</h2>
        <p class="section-lead">
          在一个统一工作台中切换 5 个工程场景或输入自定义指令：左侧沿时间轴展开全部执行 Span 与上下文水位线，支持随时跳转、从任意步重放与 3 路人工审批分叉；右侧同步剖开当前步的 Context Window 分层增删与模型产出，也可一键切换等轴测机械装置视图。
        </p>
      </header>

      <!-- ONE Unified Studio Workbench Frame -->
      <div
        ref="workbenchRef"
        class="wb-frame"
        tabindex="0"
        aria-label="Agent Harness 交互式执行工作台（可使用左右方向键步进、空格键播放暂停）"
        @keydown="handleWorkbenchKeydown"
      >
        <!-- Top Compact Toolbar & Collapsible Harness Drawer -->
        <ScenarioControls
          ref="controlsRef"
          :scenarios="PLAYGROUND_SCENARIOS"
          :scenario-id="scenarioId"
          :prompt-input="customPromptInput"
          :is-prompt-modified="isPromptModified"
          :config="config"
          :telemetry="telemetry"
          :model-tiers="MODEL_TIERS"
          :context-budgets="CONTEXT_BUDGETS"
          :guardrail-policies="GUARDRAIL_POLICIES"
          :fault-options="FAULT_OPTIONS"
          :is-config-customized="isConfigCustomized"
          @select-scenario="selectPresetScenario"
          @select-custom="selectCustomMode"
          @update:prompt-input="customPromptInput = $event"
          @run-prompt="runPrompt"
          @update-config="updateConfig"
          @toggle-fault="toggleFault"
          @reset-config="resetConfig"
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
              @update:view-mode="viewMode = $event"
              @select-part="handleSelectAnatomyPart"
            />
          </div>
        </div>

        <!-- Subtle Keyboard Hint Footer Bar -->
        <div class="wb-footer mono">
          <span>快捷键：← / → 单步时间旅行 · Space 播放/暂停</span>
          <span>点击左侧任意 Span 立即冻结检视当前上下文快照</span>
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

/* Subtle Footer Chrome */
.wb-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 16px;
  padding: 9px 16px;
  border-top: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-canvas, #f9fafb);
  border-radius: 0 0 15px 15px;
  font-size: 0.7rem;
  color: var(--ink-muted, #71717a);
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

  .wb-footer {
    padding: 9px 12px;
    font-size: 0.67rem;
  }
}
</style>
