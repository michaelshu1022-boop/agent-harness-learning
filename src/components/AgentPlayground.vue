<script setup>
import { ref, reactive, computed, watch, nextTick, onUnmounted } from 'vue'
import gsap from 'gsap'
import ModelCallAnatomy from './anatomy/ModelCallAnatomy.vue'
import {
  MODEL_TIERS,
  CONTEXT_BUDGETS,
  GUARDRAIL_POLICIES,
  FAULT_OPTIONS,
  ANATOMY_PARTS,
  PLAYGROUND_SCENARIOS,
  DEFAULT_PLAYGROUND_CONFIG,
} from '../data/playgroundScenarios.js'
import {
  compilePlaygroundTrace,
  formatTokens,
  formatCost,
} from '../lib/playgroundEngine.js'

const SPEED_OPTIONS = [
  { value: 0.5, label: '0.5x' },
  { value: 1, label: '1x' },
  { value: 2, label: '2x' },
]

// 1. Scenario & Custom Prompt State
const initialScenario = PLAYGROUND_SCENARIOS[0] || {
  id: 'debug-loop',
  prompt: '',
}
const scenarioId = ref(initialScenario.id)
const customPromptInput = ref(initialScenario.prompt || '')
const promptTextareaRef = ref(null)

// 2. Harness Configuration State (deep-cloned from defaults)
const config = reactive({
  modelTier: DEFAULT_PLAYGROUND_CONFIG.modelTier,
  contextBudget: DEFAULT_PLAYGROUND_CONFIG.contextBudget,
  autoCompaction: DEFAULT_PLAYGROUND_CONFIG.autoCompaction,
  guardrailPolicy: DEFAULT_PLAYGROUND_CONFIG.guardrailPolicy,
  faults: {
    toolTimeout: Boolean(DEFAULT_PLAYGROUND_CONFIG.faults?.toolTimeout),
    contextOverflow: Boolean(DEFAULT_PLAYGROUND_CONFIG.faults?.contextOverflow),
    verifierReject: Boolean(DEFAULT_PLAYGROUND_CONFIG.faults?.verifierReject),
  },
})

// 3. HITL Decision & Playback State
const hitlDecision = ref('pending') // 'pending' | 'approved' | 'rejected'
const currentStepIndex = ref(0)
const isPlaying = ref(false)
const speedMultiplier = ref(1)

// 4. Inspector & Trace Expansion State
const followActivePart = ref(true)
const manualSelectedPart = ref(ANATOMY_PARTS[0]?.id || 'hopper')
const expandedPayloads = reactive({})

// Refs for micro-motion & spotlight
const approvalCardRef = ref(null)
const inspectorBodyRef = ref(null)
const timelineStripRef = ref(null)

let playTimeoutId = null

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Active preset scenario (null if in custom mode)
const activePresetScenario = computed(() =>
  PLAYGROUND_SCENARIOS.find((s) => s.id === scenarioId.value) || null
)

const isPromptModified = computed(() => {
  if (!activePresetScenario.value) return true
  return customPromptInput.value.trim() !== (activePresetScenario.value.prompt || '').trim()
})

const currentTier = computed(
  () => MODEL_TIERS.find((t) => t.id === config.modelTier) || MODEL_TIERS[0]
)

// Compiled Deterministic Playground Trace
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
  })
)

const steps = computed(() => trace.value?.steps || [])
const totalSteps = computed(() => steps.value.length)

const currentStep = computed(() => {
  if (!steps.value.length) return null
  const idx = Math.min(Math.max(currentStepIndex.value, 0), steps.value.length - 1)
  return steps.value[idx]
})

const visibleSteps = computed(() => {
  if (!steps.value.length) return []
  return steps.value.slice(0, currentStepIndex.value + 1)
})

const activeInspectorPart = computed(() => {
  if (followActivePart.value) {
    return currentStep.value?.activePart || manualSelectedPart.value || ANATOMY_PARTS[0]?.id || 'hopper'
  }
  return manualSelectedPart.value
})

const activePartMeta = computed(
  () => ANATOMY_PARTS.find((p) => p.id === activeInspectorPart.value) || ANATOMY_PARTS[0]
)

const currentPartPayload = computed(() => {
  const step = currentStep.value
  if (!step || !step.payloads) return null
  return step.payloads[activeInspectorPart.value] || null
})

const isAwaitingApproval = computed(
  () => Boolean(currentStep.value?.requiresApproval) && hitlDecision.value === 'pending'
)

const activeFaultCount = computed(
  () => Object.values(config.faults).filter(Boolean).length
)

// Playback Timer Helpers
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

const spotlightApprovalGate = async () => {
  await nextTick()
  if (!approvalCardRef.value) return
  if (!prefersReducedMotion()) {
    gsap.fromTo(
      approvalCardRef.value,
      { y: 10, opacity: 0.4, scale: 0.99 },
      {
        y: 0,
        opacity: 1,
        scale: 1,
        duration: 0.44,
        ease: 'back.out(1.15)',
        clearProps: 'transform,opacity',
      }
    )
  }
}

const animateInspectorRefresh = async () => {
  await nextTick()
  if (!inspectorBodyRef.value || prefersReducedMotion()) return
  gsap.fromTo(
    inspectorBodyRef.value,
    { opacity: 0.55, y: 6 },
    { opacity: 1, y: 0, duration: 0.28, ease: 'power4.out', clearProps: 'transform,opacity' }
  )
}

const scheduleNextTick = () => {
  clearPlayTimer()
  if (!isPlaying.value) return

  const step = currentStep.value
  if (step?.requiresApproval && hitlDecision.value === 'pending') {
    stopPlayback()
    spotlightApprovalGate()
    return
  }

  if (currentStepIndex.value >= totalSteps.value - 1) {
    stopPlayback()
    return
  }

  const baseDelay = currentTier.value?.stepDelayMs || 1350
  const delay = Math.max(260, Math.round(baseDelay / speedMultiplier.value))

  playTimeoutId = setTimeout(() => {
    playTimeoutId = null
    if (!isPlaying.value) return
    if (currentStepIndex.value < totalSteps.value - 1) {
      currentStepIndex.value += 1
      const landed = currentStep.value
      if (landed?.requiresApproval && hitlDecision.value === 'pending') {
        stopPlayback()
        spotlightApprovalGate()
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

const startPlayback = () => {
  if (!totalSteps.value) return
  if (isAwaitingApproval.value) {
    spotlightApprovalGate()
    return
  }
  if (currentStepIndex.value >= totalSteps.value - 1) {
    currentStepIndex.value = 0
    hitlDecision.value = 'pending'
  }
  isPlaying.value = true
  scheduleNextTick()
}

const togglePlay = () => {
  if (isPlaying.value) {
    stopPlayback()
  } else {
    startPlayback()
  }
}

const stepBack = () => {
  stopPlayback()
  if (currentStepIndex.value > 0) {
    currentStepIndex.value -= 1
  }
}

const stepForward = () => {
  stopPlayback()
  if (isAwaitingApproval.value) {
    spotlightApprovalGate()
    return
  }
  if (currentStepIndex.value < totalSteps.value - 1) {
    currentStepIndex.value += 1
    if (currentStep.value?.requiresApproval && hitlDecision.value === 'pending') {
      spotlightApprovalGate()
    }
  }
}

const resetTrace = () => {
  stopPlayback()
  hitlDecision.value = 'pending'
  currentStepIndex.value = 0
  clearExpandedPayloads()
}

const jumpToStep = (idx) => {
  stopPlayback()
  if (idx < 0 || idx >= totalSteps.value) return
  currentStepIndex.value = idx
  if (currentStep.value?.requiresApproval && hitlDecision.value === 'pending') {
    spotlightApprovalGate()
  }
}

const setSpeed = (mult) => {
  speedMultiplier.value = mult
  if (isPlaying.value) {
    scheduleNextTick()
  }
}

const clearExpandedPayloads = () => {
  Object.keys(expandedPayloads).forEach((k) => {
    delete expandedPayloads[k]
  })
}

// Scenario & Custom Prompt Handlers
const selectPresetScenario = (id) => {
  stopPlayback()
  const found = PLAYGROUND_SCENARIOS.find((s) => s.id === id)
  if (!found) return
  scenarioId.value = found.id
  customPromptInput.value = found.prompt
  hitlDecision.value = 'pending'
  currentStepIndex.value = 0
  clearExpandedPayloads()
}

const selectCustomMode = async () => {
  stopPlayback()
  scenarioId.value = 'custom'
  hitlDecision.value = 'pending'
  currentStepIndex.value = 0
  clearExpandedPayloads()
  await nextTick()
  if (promptTextareaRef.value) {
    promptTextareaRef.value.focus()
  }
}

const submitPromptAndRun = async () => {
  stopPlayback()
  const trimmed = customPromptInput.value.trim()
  if (!trimmed) {
    customPromptInput.value = initialScenario.prompt || '请排查支付重试逻辑中的死循环并补齐单元测试'
  }
  if (scenarioId.value !== 'custom' && isPromptModified.value) {
    scenarioId.value = 'custom'
  }
  hitlDecision.value = 'pending'
  currentStepIndex.value = 0
  clearExpandedPayloads()
  await nextTick()
  startPlayback()
}

const handlePromptKeydown = (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault()
    submitPromptAndRun()
  }
}

// Harness Control Deck Handlers
const selectModelTier = (tierId) => {
  config.modelTier = tierId
  if (isPlaying.value) {
    scheduleNextTick()
  }
}

const selectBudget = (budget) => {
  config.contextBudget = budget
}

const toggleAutoCompaction = () => {
  config.autoCompaction = !config.autoCompaction
}

const selectGuardrailPolicy = (policyId) => {
  config.guardrailPolicy = policyId
}

const toggleFault = (faultId) => {
  config.faults[faultId] = !config.faults[faultId]
}

// HITL Approval Gate Actions
const applyHitlDecision = async (decision, autoResume = true) => {
  stopPlayback()
  const gateIdx = currentStepIndex.value
  hitlDecision.value = decision
  await nextTick()
  if (gateIdx + 1 < totalSteps.value) {
    currentStepIndex.value = gateIdx + 1
  }
  if (autoResume && currentStepIndex.value < totalSteps.value - 1) {
    startPlayback()
  }
}

const switchHitlBranch = async () => {
  const nextDecision = hitlDecision.value === 'approved' ? 'rejected' : 'approved'
  await applyHitlDecision(nextDecision, true)
}

// Bidirectional Part Inspector Handlers
const handleSelectPart = (partId) => {
  if (!partId) return
  manualSelectedPart.value = partId
  followActivePart.value = false
  animateInspectorRefresh()
}

const toggleFollowActivePart = () => {
  followActivePart.value = !followActivePart.value
  if (followActivePart.value && currentStep.value?.activePart) {
    manualSelectedPart.value = currentStep.value.activePart
  }
  animateInspectorRefresh()
}

// Step Raw Payload Toggle
const getStepKey = (step, idx) => step?.id || `step-${idx}`
const isStepPayloadExpanded = (step, idx) => Boolean(expandedPayloads[getStepKey(step, idx)])
const toggleStepPayload = (step, idx) => {
  const key = getStepKey(step, idx)
  expandedPayloads[key] = !expandedPayloads[key]
}

// Keep currentStepIndex clamped whenever trace recompiles (e.g., config/fault/policy changed)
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

// Auto-pause if a config change makes the current step require HITL approval
watch(
  () => [currentStep.value?.requiresApproval, hitlDecision.value],
  ([reqApproval, decision]) => {
    if (reqApproval && decision === 'pending' && isPlaying.value) {
      stopPlayback()
      spotlightApprovalGate()
    }
  }
)

// Scroll active timeline node smoothly into horizontal view if strip overflows
watch(currentStepIndex, async () => {
  await nextTick()
  if (!timelineStripRef.value) return
  const activeNode = timelineStripRef.value.querySelector('.timeline-node.is-current')
  if (activeNode && typeof activeNode.scrollIntoView === 'function') {
    activeNode.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' })
  }
})

onUnmounted(() => {
  clearPlayTimer()
})

// Formatting & Display Helpers
const formatBudgetLabel = (budget) => (budget >= 1000 ? `${Math.round(budget / 1000)}k` : String(budget))

const normalizeActor = (actor) => String(actor || 'HARNESS').toUpperCase()

const actorClass = (actor) => {
  const key = normalizeActor(actor)
  if (key === 'MODEL') return 'actor-badge--model'
  if (key === 'USER' || key === 'HUMAN') return 'actor-badge--user'
  if (key === 'GUARDRAIL' || key === 'VERIFIER') return 'actor-badge--guardrail'
  if (key === 'TOOL' || key === 'SUBAGENT') return 'actor-badge--tool'
  return 'actor-badge--harness'
}

const isStepAlert = (step) => {
  if (!step) return false
  return Boolean(
    step.faultTriggered ||
      step.requiresApproval ||
      step.guardrailState === 'blocked' ||
      step.guardrailState === 'awaiting' ||
      step.status === 'danger' ||
      step.status === 'blocked' ||
      step.status === 'fault' ||
      step.status === 'rejected'
  )
}

const timelineNodeState = (step, idx) => {
  if (idx === currentStepIndex.value) {
    return isStepAlert(step) ? 'is-current is-alert' : 'is-current'
  }
  if (idx < currentStepIndex.value) {
    return isStepAlert(step) ? 'is-done is-alert' : 'is-done'
  }
  return isStepAlert(step) ? 'is-pending is-alert-hint' : 'is-pending'
}

const escapeHtml = (str) =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

const highlightJson = (data) => {
  let raw = ''
  try {
    raw = JSON.stringify(data ?? {}, null, 2)
  } catch {
    raw = String(data)
  }
  const escaped = escapeHtml(raw)
  return escaped.replace(
    /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
    (match) => {
      if (match.startsWith('"')) {
        if (match.endsWith(':')) {
          return `<span class="json-key">${match}</span>`
        }
        return `<span class="json-str">${match}</span>`
      }
      if (match === 'true' || match === 'false') {
        return `<span class="json-bool">${match}</span>`
      }
      if (match === 'null') {
        return `<span class="json-null">${match}</span>`
      }
      return `<span class="json-num">${match}</span>`
    }
  )
}

const stepRawPayloadData = (step) => {
  if (!step) return {}
  return {
    stepId: step.id,
    turn: step.turn,
    stage: `${step.stageCode} · ${step.stageLabel}`,
    activePart: step.activePart,
    status: step.status,
    metrics: {
      contextTokens: step.contextTokens,
      contextBudget: step.contextBudget,
      contextPct: `${step.contextPct}%`,
      ttftMs: step.ttftMs,
      latencyMs: step.latencyMs,
      costUsd: step.costUsd,
      tokens: step.tokens,
    },
    activePayload: step.payloads?.[step.activePart] || null,
  }
}

const contextBarWarning = computed(() => {
  if (!currentStep.value) return false
  return currentStep.value.contextPct >= 82 || Boolean(currentStep.value.faultTriggered)
})
</script>

<template>
  <section id="playground" class="section-block playground-section">
    <div class="playground-container">
      <!-- Section Editorial Header (Matches ExecutionLifecycle.vue) -->
      <header class="section-header">
        <div class="header-eyebrow-row">
          <span class="section-eyebrow">INTERACTIVE SANDBOX · 实时交互沙盒</span>
          <span class="epistemic-badge epistemic-badge--synthesis">
            实时状态机 × 等轴测机械联动
          </span>
        </div>
        <h2 class="section-title">交互式 Agent Harness 沙盒与模型调用解剖台</h2>
        <p class="section-lead">
          不再只是静态阅读架构图：自由切换预设场景或输入自定义指令，实时调节模型档位、上下文预算、自动压缩、护栏严格度与故障注入，在右侧等轴测机械模型上同步观察每次模型调用、工具路由与人工审批闸门的完整状态流转。
        </p>
      </header>

      <!-- Immersive 2-Column Editorial Split Workspace -->
      <div class="playground-grid">
        <!-- LEFT COLUMN: Command, Harness Control Deck, Transport, HITL Gate & Trace Stream -->
        <div class="playground-console">
          <!-- 1. Scenario Tabs & Custom Prompt Bar -->
          <div class="console-card prompt-card">
            <div class="card-kicker-row">
              <span class="card-kicker mono">01 · SCENARIO &amp; PROMPT · 任务场景与指令台</span>
              <span v-if="scenarioId === 'custom'" class="mode-pill mode-pill--custom mono">
                CUSTOM · 动态规划模式
              </span>
              <span v-else-if="isPromptModified" class="mode-pill mode-pill--edited mono">
                已编辑 · 提交后切换为自定义模式
              </span>
              <span v-else-if="activePresetScenario?.badge" class="mode-pill mono">
                {{ activePresetScenario.badge }}
              </span>
            </div>

            <div class="scenario-tabs" role="tablist" aria-label="选择演练场景">
              <button
                v-for="sc in PLAYGROUND_SCENARIOS"
                :key="sc.id"
                type="button"
                role="tab"
                :aria-selected="scenarioId === sc.id"
                class="scenario-pill"
                :class="{ 'is-active': scenarioId === sc.id }"
                @click="selectPresetScenario(sc.id)"
              >
                <span class="scenario-code mono">{{ sc.code }}</span>
                <span>{{ sc.shortTitle }}</span>
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="scenarioId === 'custom'"
                class="scenario-pill scenario-pill--custom"
                :class="{ 'is-active': scenarioId === 'custom' }"
                @click="selectCustomMode"
              >
                <span class="scenario-code mono">USER</span>
                <span>自定义指令</span>
              </button>
            </div>

            <!-- Scenario Summary & Highlights Strip -->
            <div v-if="activePresetScenario && !isPromptModified" class="scenario-brief">
              <p class="scenario-summary">{{ activePresetScenario.summary }}</p>
              <div v-if="activePresetScenario.highlights?.length" class="scenario-highlights">
                <span
                  v-for="(item, idx) in activePresetScenario.highlights"
                  :key="idx"
                  class="highlight-chip"
                >
                  {{ item }}
                </span>
              </div>
            </div>
            <div v-else class="scenario-brief scenario-brief--custom">
              <p class="scenario-summary">
                自定义指令模式：输入任意研发、检索、危险操作或并行子任务指令，沙盒引擎将实时推导工具调用链、上下文水位与护栏拦截点。
              </p>
            </div>

            <!-- Prompt Input Form -->
            <form class="prompt-editor-box" @submit.prevent="submitPromptAndRun">
              <label for="playground-prompt-input" class="sr-only">输入或修改 Agent 任务指令</label>
              <textarea
                id="playground-prompt-input"
                ref="promptTextareaRef"
                v-model="customPromptInput"
                class="prompt-textarea"
                rows="2"
                placeholder="输入任意任务，例如：检查支付回调幂等性漏洞，执行数据库迁移前请求人工审批，并运行集成测试..."
                @keydown="handlePromptKeydown"
              ></textarea>
              <div class="prompt-footer">
                <span class="prompt-shortcut mono">⌘ / Ctrl + Enter 快速运行</span>
                <button type="submit" class="run-prompt-btn">
                  <span>载入并运行</span>
                  <span class="mono" aria-hidden="true">→</span>
                </button>
              </div>
            </form>
          </div>

          <!-- 2. Harness Control Deck -->
          <div class="console-card control-deck">
            <div class="card-kicker-row">
              <span class="card-kicker mono">02 · HARNESS CONTROL DECK · 外骨骼控制面板</span>
              <span class="deck-live-note">
                调节参数实时重算 Trace、Token 预算与护栏分支
              </span>
            </div>

            <div class="deck-grid">
              <!-- Model Tier -->
              <div class="deck-group">
                <div class="deck-label-row">
                  <span class="deck-label">模型档位 Model Tier</span>
                  <span v-if="currentTier" class="deck-hint mono">
                    TTFT {{ currentTier.ttftMs }}ms · 推理占比 {{ Math.round((currentTier.reasoningRatio || 0) * 100) }}%
                  </span>
                </div>
                <div class="segmented-control" role="radiogroup" aria-label="选择模型档位">
                  <button
                    v-for="tier in MODEL_TIERS"
                    :key="tier.id"
                    type="button"
                    role="radio"
                    :aria-checked="config.modelTier === tier.id"
                    class="seg-btn"
                    :class="{ 'is-active': config.modelTier === tier.id }"
                    @click="selectModelTier(tier.id)"
                  >
                    <span class="seg-main">{{ tier.zhLabel || tier.label }}</span>
                    <span class="seg-sub mono">{{ tier.code }}</span>
                  </button>
                </div>
                <p v-if="currentTier?.description" class="deck-micro-desc">
                  {{ currentTier.description }}
                </p>
              </div>

              <!-- Guardrail Policy -->
              <div class="deck-group">
                <div class="deck-label-row">
                  <span class="deck-label">护栏严格度 Guardrail Policy</span>
                  <span class="deck-hint mono">{{ config.guardrailPolicy.toUpperCase() }}</span>
                </div>
                <div class="segmented-control" role="radiogroup" aria-label="选择护栏严格度">
                  <button
                    v-for="policy in GUARDRAIL_POLICIES"
                    :key="policy.id"
                    type="button"
                    role="radio"
                    :aria-checked="config.guardrailPolicy === policy.id"
                    class="seg-btn"
                    :class="{
                      'is-active': config.guardrailPolicy === policy.id,
                      'is-strict': policy.id === 'strict' && config.guardrailPolicy === policy.id,
                    }"
                    @click="selectGuardrailPolicy(policy.id)"
                  >
                    <span class="seg-main">{{ policy.zhLabel || policy.label }}</span>
                    <span class="seg-sub mono">{{ policy.label }}</span>
                  </button>
                </div>
                <p class="deck-micro-desc">
                  {{
                    (GUARDRAIL_POLICIES.find((p) => p.id === config.guardrailPolicy) || GUARDRAIL_POLICIES[0])?.description
                  }}
                </p>
              </div>

              <!-- Context Budget & Auto-Compaction -->
              <div class="deck-group">
                <div class="deck-label-row">
                  <span class="deck-label">上下文预算 &amp; 自动压缩</span>
                  <span class="deck-hint mono">{{ formatTokens(config.contextBudget) }} tokens</span>
                </div>
                <div class="budget-compaction-row">
                  <div class="budget-pills" role="radiogroup" aria-label="选择上下文预算">
                    <button
                      v-for="budget in CONTEXT_BUDGETS"
                      :key="budget"
                      type="button"
                      role="radio"
                      :aria-checked="config.contextBudget === budget"
                      class="budget-pill mono"
                      :class="{ 'is-active': config.contextBudget === budget }"
                      @click="selectBudget(budget)"
                    >
                      {{ formatBudgetLabel(budget) }}
                    </button>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    :aria-checked="config.autoCompaction"
                    class="compaction-toggle"
                    :class="{ 'is-on': config.autoCompaction }"
                    @click="toggleAutoCompaction"
                  >
                    <span class="toggle-track" aria-hidden="true">
                      <span class="toggle-thumb"></span>
                    </span>
                    <span class="toggle-text">
                      自动压缩
                      <strong class="mono">{{ config.autoCompaction ? 'ON' : 'OFF' }}</strong>
                    </span>
                  </button>
                </div>
              </div>

              <!-- Fault Injection -->
              <div class="deck-group">
                <div class="deck-label-row">
                  <span class="deck-label">故障注入 Fault Injection</span>
                  <span
                    class="deck-hint mono"
                    :class="{ 'is-rose-text': activeFaultCount > 0 }"
                  >
                    {{ activeFaultCount > 0 ? `${activeFaultCount} 项异常已激活` : '正常工况' }}
                  </span>
                </div>
                <div class="fault-chips" role="group" aria-label="故障注入开关">
                  <button
                    v-for="fault in FAULT_OPTIONS"
                    :key="fault.id"
                    type="button"
                    :aria-pressed="Boolean(config.faults[fault.id])"
                    class="fault-chip"
                    :class="{ 'is-fault-on': Boolean(config.faults[fault.id]) }"
                    :title="fault.description"
                    @click="toggleFault(fault.id)"
                  >
                    <span class="fault-dot" aria-hidden="true"></span>
                    <span class="fault-label">{{ fault.label }}</span>
                    <span class="fault-code mono">{{ fault.code }}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- 3. Transport & Interactive Timeline Scrubber -->
          <div class="console-card transport-card">
            <div class="transport-top">
              <div class="transport-controls" role="group" aria-label="回放控制">
                <button
                  type="button"
                  class="play-btn"
                  :class="{ 'is-playing': isPlaying }"
                  :aria-pressed="isPlaying"
                  @click="togglePlay"
                >
                  <span class="btn-icon" aria-hidden="true">{{ isPlaying ? '❚❚' : '▶' }}</span>
                  <span>{{ isPlaying ? '暂停' : currentStepIndex >= totalSteps - 1 && !isAwaitingApproval ? '重播' : '运行' }}</span>
                </button>

                <button
                  type="button"
                  class="step-btn"
                  :disabled="currentStepIndex <= 0"
                  aria-label="上一步"
                  @click="stepBack"
                >
                  ← 上一步
                </button>
                <button
                  type="button"
                  class="step-btn"
                  :disabled="currentStepIndex >= totalSteps - 1 || isAwaitingApproval"
                  aria-label="下一步"
                  @click="stepForward"
                >
                  下一步 →
                </button>
                <button
                  type="button"
                  class="step-btn step-btn--ghost"
                  aria-label="重置到第 1 步"
                  @click="resetTrace"
                >
                  ↺ 重置
                </button>
              </div>

              <div class="speed-group" role="group" aria-label="播放倍速">
                <span class="speed-label mono">SPEED</span>
                <button
                  v-for="sp in SPEED_OPTIONS"
                  :key="sp.value"
                  type="button"
                  class="speed-pill mono"
                  :aria-pressed="speedMultiplier === sp.value"
                  :class="{ 'is-active': speedMultiplier === sp.value }"
                  @click="setSpeed(sp.value)"
                >
                  {{ sp.label }}
                </button>
              </div>
            </div>

            <!-- Live Precision Telemetry Readout -->
            <div v-if="currentStep" class="telemetry-strip" aria-live="polite">
              <div class="tel-item">
                <span class="tel-k mono">STEP</span>
                <span class="tel-v mono">
                  {{ String(currentStepIndex + 1).padStart(2, '0') }} / {{ String(totalSteps).padStart(2, '0') }}
                </span>
              </div>
              <div class="tel-item">
                <span class="tel-k mono">CALLS</span>
                <span class="tel-v mono">
                  M:{{ currentStep.modelCallsTotal }} · T:{{ currentStep.toolCallsTotal }}
                </span>
              </div>
              <div class="tel-item tel-item--ctx">
                <div class="tel-ctx-head">
                  <span class="tel-k mono">CONTEXT</span>
                  <span class="tel-v mono" :class="{ 'is-rose-text': contextBarWarning }">
                    {{ formatTokens(currentStep.contextTokens) }} / {{ formatTokens(currentStep.contextBudget) }}
                    ({{ currentStep.contextPct }}%)
                  </span>
                </div>
                <div class="ctx-hairline" aria-hidden="true">
                  <div
                    class="ctx-hairline-fill"
                    :class="{ 'is-danger': contextBarWarning }"
                    :style="{ width: `${Math.min(100, Math.max(2, currentStep.contextPct || 0))}%` }"
                  ></div>
                </div>
              </div>
              <div class="tel-item">
                <span class="tel-k mono">COST / LATENCY</span>
                <span class="tel-v mono">
                  {{ formatCost(currentStep.costUsd) }} · {{ currentStep.latencyMs }}ms
                </span>
              </div>
            </div>

            <!-- Clickable Timeline Node Strip -->
            <div
              ref="timelineStripRef"
              class="timeline-strip"
              role="tablist"
              aria-label="执行时间轴步骤跳转"
            >
              <button
                v-for="(step, idx) in steps"
                :key="getStepKey(step, idx)"
                type="button"
                role="tab"
                :aria-selected="idx === currentStepIndex"
                class="timeline-node"
                :class="timelineNodeState(step, idx)"
                @click="jumpToStep(idx)"
              >
                <span class="node-dot" aria-hidden="true"></span>
                <span class="node-num mono">{{ String(idx + 1).padStart(2, '0') }}</span>
                <span class="node-code mono">{{ step.stageCode }}</span>
              </button>
            </div>
          </div>

          <!-- 4. HITL Guardrail Approval Gate Card (Inline when currentStep.requiresApproval) -->
          <div
            v-if="currentStep?.requiresApproval"
            ref="approvalCardRef"
            class="hitl-gate-card"
            role="alertdialog"
            aria-label="人工审批护栏闸门"
          >
            <div class="hitl-head">
              <div class="hitl-title-group">
                <span class="hitl-eyebrow mono">GUARDRAIL GATE · 人工审批拦截</span>
                <span v-if="currentStep.approvalPrompt?.riskLevel" class="hitl-risk-badge mono">
                  RISK · {{ currentStep.approvalPrompt.riskLevel }}
                </span>
                <span v-if="currentStep.approvalPrompt?.policyMatched" class="hitl-policy-badge mono">
                  {{ currentStep.approvalPrompt.policyMatched }}
                </span>
              </div>
              <span
                v-if="hitlDecision !== 'pending'"
                class="hitl-branch-pill mono"
                :class="hitlDecision === 'approved' ? 'is-approved' : 'is-rejected'"
              >
                当前分支：{{ hitlDecision === 'approved' ? '已批准放行' : '已拒绝并安全回退' }}
              </span>
            </div>

            <div v-if="currentStep.approvalPrompt?.command" class="hitl-command-box">
              <span class="hitl-cmd-label mono">INTERCEPTED ACTION · 待放行命令</span>
              <code class="hitl-cmd-code mono">{{ currentStep.approvalPrompt.command }}</code>
            </div>

            <p v-if="currentStep.approvalPrompt?.reason" class="hitl-reason">
              {{ currentStep.approvalPrompt.reason }}
            </p>

            <div class="hitl-actions">
              <template v-if="hitlDecision === 'pending'">
                <button
                  type="button"
                  class="hitl-btn hitl-btn--approve"
                  @click="applyHitlDecision('approved', true)"
                >
                  批准执行 (Approve &amp; Continue)
                </button>
                <button
                  type="button"
                  class="hitl-btn hitl-btn--reject"
                  @click="applyHitlDecision('rejected', true)"
                >
                  拒绝并安全回退 (Reject &amp; Fallback)
                </button>
              </template>
              <template v-else>
                <button
                  type="button"
                  class="hitl-btn hitl-btn--switch"
                  @click="switchHitlBranch"
                >
                  {{ hitlDecision === 'approved' ? '切换为拒绝分支对比 (Switch to Reject)' : '切换为批准分支对比 (Switch to Approve)' }}
                </button>
                <button
                  type="button"
                  class="hitl-btn hitl-btn--continue"
                  @click="startPlayback"
                >
                  继续播放当前分支 →
                </button>
              </template>
            </div>
          </div>

          <!-- 5. Live Execution & Tool Trace Stream -->
          <div class="console-card trace-card">
            <div class="card-kicker-row">
              <span class="card-kicker mono">03 · LIVE EXECUTION TRACE · 执行与工具调用流</span>
              <span class="trace-count mono">
                已展开 {{ visibleSteps.length }} / {{ totalSteps }} 步
              </span>
            </div>

            <ol class="trace-stream" aria-label="实时执行轨迹列表">
              <li
                v-for="(step, idx) in visibleSteps"
                :key="getStepKey(step, idx)"
                class="trace-item"
                :class="{
                  'is-active': idx === currentStepIndex,
                  'is-past': idx < currentStepIndex,
                  'is-alert': isStepAlert(step),
                }"
              >
                <!-- Compact Header Row (always clickable to jump) -->
                <button
                  type="button"
                  class="trace-item-trigger"
                  :aria-expanded="idx === currentStepIndex"
                  @click="jumpToStep(idx)"
                >
                  <span class="trace-index mono">{{ String(idx + 1).padStart(2, '0') }}</span>
                  <span class="actor-badge mono" :class="actorClass(step.actor)">
                    {{ normalizeActor(step.actor) }}
                  </span>
                  <span class="turn-badge mono">T{{ step.turn }}</span>
                  <span class="trace-item-title">{{ step.title }}</span>
                  <span v-if="step.badge" class="trace-status-chip mono">{{ step.badge }}</span>
                </button>

                <!-- Active Step Expanded Body -->
                <div v-if="idx === currentStepIndex" class="trace-item-body">
                  <p class="trace-summary">{{ step.summary }}</p>

                  <div
                    v-if="step.logEntry?.body && step.logEntry.body !== step.summary"
                    class="trace-log-note"
                  >
                    <strong v-if="step.logEntry.heading" class="trace-log-heading">
                      {{ step.logEntry.heading }}：
                    </strong>
                    <span>{{ step.logEntry.body }}</span>
                  </div>

                  <pre
                    v-if="step.logEntry?.codeSnippet"
                    class="trace-code-snippet mono"
                  ><code>{{ step.logEntry.codeSnippet }}</code></pre>

                  <!-- Inline Token / Compaction Meta -->
                  <div class="trace-meta-row mono">
                    <span>STAGE · {{ step.stageCode }} {{ step.stageLabel }}</span>
                    <span v-if="step.tokens?.inputThisCall || step.tokens?.outputThisCall">
                      IN {{ formatTokens(step.tokens.inputThisCall) }}
                      <template v-if="step.tokens.reasoningThisCall">
                        · THINK {{ formatTokens(step.tokens.reasoningThisCall) }}
                      </template>
                      · OUT {{ formatTokens(step.tokens.outputThisCall) }}
                    </span>
                    <span v-if="step.compactedSavedTokens > 0" class="compacted-pill">
                      已压缩节省 {{ formatTokens(step.compactedSavedTokens) }} tokens
                    </span>
                  </div>

                  <!-- Collapsible Raw Payload JSON -->
                  <div class="raw-payload-wrap">
                    <button
                      type="button"
                      class="raw-payload-toggle"
                      :aria-expanded="isStepPayloadExpanded(step, idx)"
                      @click="toggleStepPayload(step, idx)"
                    >
                      <span>{{ isStepPayloadExpanded(step, idx) ? '收起本步原始 Payload' : '查看本步原始 Payload' }}</span>
                      <span class="mono" aria-hidden="true">{{ isStepPayloadExpanded(step, idx) ? '−' : '+' }}</span>
                    </button>

                    <pre
                      v-if="isStepPayloadExpanded(step, idx)"
                      class="json-pre mono"
                      v-html="highlightJson(stepRawPayloadData(step))"
                    ></pre>
                  </div>
                </div>
              </li>
            </ol>
          </div>
        </div>

        <!-- RIGHT COLUMN (Sticky on Desktop): Isometric ModelCallAnatomy + Part Payload Inspector -->
        <aside class="playground-visual-col" aria-label="等轴测模型调用机械图与部件报文检视器">
          <div class="anatomy-stage-card">
            <ModelCallAnatomy
              :step="currentStep"
              :config="config"
              :selected-part="activeInspectorPart"
              :is-playing="isPlaying"
              @select-part="handleSelectPart"
            />
          </div>

          <!-- Bidirectional Part Payload Inspector Card -->
          <div class="inspector-card">
            <div class="inspector-top">
              <div class="inspector-heading-group">
                <span class="card-kicker mono">PART PAYLOAD INSPECTOR · 部件报文检视器</span>
                <span class="inspector-sync-hint">
                  点击上方 SVG 机械部件或下方标签双向检视实时载荷
                </span>
              </div>

              <button
                type="button"
                class="follow-pill"
                :class="{ 'is-following': followActivePart }"
                :aria-pressed="followActivePart"
                @click="toggleFollowActivePart"
              >
                <span class="follow-dot" aria-hidden="true"></span>
                <span>{{ followActivePart ? '自动跟随当前步' : '已锁定部件 · 点击恢复跟随' }}</span>
              </button>
            </div>

            <!-- 5 Synced Part Tabs -->
            <div class="part-tabs" role="tablist" aria-label="切换等轴测部件检视">
              <button
                v-for="part in ANATOMY_PARTS"
                :key="part.id"
                type="button"
                role="tab"
                :aria-selected="activeInspectorPart === part.id"
                class="part-tab"
                :class="{
                  'is-selected': activeInspectorPart === part.id,
                  'is-live-part': currentStep?.activePart === part.id,
                }"
                @click="handleSelectPart(part.id)"
              >
                <span class="part-code mono">{{ part.code }}</span>
                <span class="part-name">{{ part.shortName || part.name }}</span>
              </button>
            </div>

            <!-- Inspector Payload Body -->
            <div ref="inspectorBodyRef" class="inspector-body" role="tabpanel">
              <div class="inspector-part-meta">
                <div>
                  <h3 class="inspector-part-title">
                    {{ currentPartPayload?.title || activePartMeta?.name || '部件状态载荷' }}
                  </h3>
                  <p class="inspector-part-sub">
                    {{ currentPartPayload?.subtitle || activePartMeta?.role }}
                  </p>
                </div>
                <span
                  v-if="currentStep?.activePart === activeInspectorPart"
                  class="active-part-badge mono"
                >
                  ACTIVE NOW
                </span>
              </div>

              <pre
                class="json-pre json-pre--inspector mono"
                v-html="highlightJson(currentPartPayload?.data ?? { status: 'idle', part: activeInspectorPart })"
              ></pre>
            </div>
          </div>
        </aside>
      </div>
    </div>
  </section>
</template>

<style scoped>
.playground-section {
  background-color: var(--surface-canvas);
}

.playground-container {
  width: 100%;
  max-width: 1380px;
  margin: 0 auto;
  padding: 0 clamp(1rem, 3.2vw, 2.75rem);
}

.header-eyebrow-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.header-eyebrow-row .section-eyebrow {
  margin-bottom: 0;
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

/* Main 2-Column Editorial Split */
.playground-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.96fr);
  gap: 28px;
  align-items: start;
}

.playground-console {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.playground-visual-col {
  position: sticky;
  top: calc(var(--header-height) + 18px);
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

/* Shared Surface Cards */
.console-card,
.anatomy-stage-card,
.inspector-card {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-card);
}

.console-card {
  padding: 18px 20px;
}

.anatomy-stage-card {
  padding: 12px;
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-elevated);
  overflow: hidden;
}

.inspector-card {
  padding: 16px 18px;
}

.card-kicker-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.card-kicker {
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
}

.mode-pill {
  font-size: 0.71rem;
  font-weight: 600;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background-color: var(--surface-subtle);
  color: var(--ink-secondary);
  border: 1px solid var(--border-subtle);
}

.mode-pill--custom,
.mode-pill--edited {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  border-color: var(--accent-primary-border);
}

/* 1. Scenario Tabs & Prompt Bar */
.scenario-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 12px;
}

.scenario-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 38px;
  padding: 6px 11px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.81rem;
  font-weight: 600;
}

.scenario-pill:hover {
  color: var(--ink-primary);
  background-color: var(--surface-subtle);
}

.scenario-code {
  font-size: 0.67rem;
  padding: 1px 5px;
  border-radius: 4px;
  background-color: var(--surface-subtle);
  color: var(--ink-muted);
}

.scenario-pill.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
}

.scenario-pill.is-active .scenario-code {
  background-color: rgba(255, 255, 255, 0.16);
  color: #ffffff;
}

.scenario-pill--custom.is-active {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
}

.scenario-brief {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 12px;
}

.scenario-brief--custom {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
}

.scenario-summary {
  font-size: 0.83rem;
  line-height: 1.6;
  color: var(--ink-secondary);
}

.scenario-highlights {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.highlight-chip {
  font-size: 0.73rem;
  font-weight: 500;
  color: var(--ink-primary);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.prompt-editor-box {
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  overflow: hidden;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.prompt-editor-box:focus-within {
  border-color: var(--accent-primary);
  box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.1);
}

.prompt-textarea {
  display: block;
  width: 100%;
  border: none;
  background-color: transparent;
  padding: 11px 13px;
  font-family: var(--font-sans);
  font-size: 0.88rem;
  line-height: 1.6;
  color: var(--ink-primary);
  resize: vertical;
  min-height: 64px;
}

.prompt-textarea:focus {
  outline: none;
}

.prompt-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px 8px 13px;
  border-top: 1px solid var(--border-subtle);
  background-color: var(--surface-card);
}

.prompt-shortcut {
  font-size: 0.72rem;
  color: var(--ink-muted);
}

.run-prompt-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding: 6px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--accent-primary);
  background-color: var(--accent-primary);
  color: #ffffff;
  font-size: 0.82rem;
  font-weight: 600;
}

.run-prompt-btn:hover {
  background-color: var(--accent-primary-hover);
  border-color: var(--accent-primary-hover);
}

/* 2. Harness Control Deck */
.deck-live-note {
  font-size: 0.75rem;
  color: var(--ink-muted);
}

.deck-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 16px;
}

.deck-group {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 10px;
  border-top: 1px solid var(--border-subtle);
}

.deck-label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}

.deck-label {
  font-size: 0.79rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.deck-hint {
  font-size: 0.7rem;
  color: var(--ink-muted);
}

.deck-micro-desc {
  font-size: 0.74rem;
  line-height: 1.5;
  color: var(--ink-muted);
}

.is-rose-text {
  color: #be123c !important;
  font-weight: 600;
}

.segmented-control {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
}

.seg-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  min-height: 40px;
  padding: 4px 6px;
  border-radius: 6px;
  border: 1px solid transparent;
  background-color: transparent;
  color: var(--ink-secondary);
}

.seg-btn:hover {
  color: var(--ink-primary);
}

.seg-main {
  font-size: 0.76rem;
  font-weight: 600;
  line-height: 1.25;
}

.seg-sub {
  font-size: 0.64rem;
  opacity: 0.72;
  line-height: 1.15;
}

.seg-btn.is-active {
  background-color: var(--surface-card);
  border-color: var(--border-strong);
  color: var(--accent-primary);
  box-shadow: 0 1px 2px rgba(24, 24, 27, 0.06);
}

.seg-btn.is-strict {
  color: #be123c;
  border-color: rgba(190, 18, 60, 0.25);
  background-color: #fff1f2;
}

.budget-compaction-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.budget-pills {
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
}

.budget-pill {
  min-height: 34px;
  padding: 4px 9px;
  border-radius: 6px;
  border: 1px solid transparent;
  background-color: transparent;
  color: var(--ink-secondary);
  font-size: 0.76rem;
  font-weight: 600;
}

.budget-pill:hover {
  color: var(--ink-primary);
}

.budget-pill.is-active {
  background-color: var(--surface-card);
  border-color: var(--border-strong);
  color: var(--accent-primary);
}

.compaction-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 5px 11px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.77rem;
  font-weight: 500;
}

.compaction-toggle.is-on {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
  color: var(--accent-primary);
}

.toggle-track {
  position: relative;
  display: inline-block;
  width: 28px;
  height: 16px;
  border-radius: var(--radius-pill);
  background-color: #d4d4d8;
  transition: background-color 0.2s ease;
}

.compaction-toggle.is-on .toggle-track {
  background-color: var(--accent-primary);
}

.toggle-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background-color: #ffffff;
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.compaction-toggle.is-on .toggle-thumb {
  transform: translateX(12px);
}

.toggle-text strong {
  margin-left: 3px;
  font-size: 0.72rem;
}

.fault-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.fault-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.76rem;
  font-weight: 600;
}

.fault-chip:hover {
  border-color: rgba(190, 18, 60, 0.36);
  color: var(--ink-primary);
}

.fault-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #d4d4d8;
  flex-shrink: 0;
}

.fault-code {
  font-size: 0.65rem;
  opacity: 0.68;
}

.fault-chip.is-fault-on {
  background-color: #fff1f2;
  border-color: rgba(190, 18, 60, 0.42);
  color: #be123c;
}

.fault-chip.is-fault-on .fault-dot {
  background-color: #be123c;
  box-shadow: 0 0 0 3px rgba(190, 18, 60, 0.16);
}

/* 3. Transport & Interactive Timeline */
.transport-card {
  padding: 16px 18px;
}

.transport-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.transport-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.play-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 40px;
  min-width: 92px;
  padding: 7px 15px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--accent-primary);
  background-color: var(--accent-primary);
  color: #ffffff;
  font-size: 0.83rem;
  font-weight: 600;
}

.play-btn:hover {
  background-color: var(--accent-primary-hover);
  border-color: var(--accent-primary-hover);
}

.play-btn.is-playing {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
}

.btn-icon {
  font-size: 0.72rem;
}

.step-btn {
  min-height: 40px;
  padding: 7px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-primary);
  font-size: 0.8rem;
  font-weight: 600;
}

.step-btn:hover:not(:disabled) {
  background-color: var(--surface-subtle);
}

.step-btn:disabled {
  opacity: 0.36;
  cursor: not-allowed;
}

.step-btn--ghost {
  color: var(--ink-secondary);
}

.speed-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 4px 3px 9px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
}

.speed-label {
  font-size: 0.66rem;
  font-weight: 600;
  color: var(--ink-muted);
  margin-right: 3px;
}

.speed-pill {
  min-height: 32px;
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid transparent;
  background-color: transparent;
  color: var(--ink-secondary);
  font-size: 0.73rem;
  font-weight: 600;
}

.speed-pill.is-active {
  background-color: var(--surface-card);
  border-color: var(--border-strong);
  color: var(--accent-primary);
}

/* Telemetry Readout Strip */
.telemetry-strip {
  display: grid;
  grid-template-columns: auto auto minmax(150px, 1fr) auto;
  gap: 10px 14px;
  align-items: center;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 12px;
}

.tel-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tel-k {
  font-size: 0.64rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  color: var(--ink-muted);
}

.tel-v {
  font-size: 0.77rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.tel-ctx-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
}

.ctx-hairline {
  height: 4px;
  width: 100%;
  border-radius: var(--radius-pill);
  background-color: var(--surface-muted);
  overflow: hidden;
  margin-top: 3px;
}

.ctx-hairline-fill {
  height: 100%;
  background-color: var(--accent-primary);
  border-radius: var(--radius-pill);
  transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease;
}

.ctx-hairline-fill.is-danger {
  background-color: #be123c;
}

/* Clickable Timeline Strip */
.timeline-strip {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 4px;
  scrollbar-width: thin;
}

.timeline-node {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 36px;
  padding: 5px 9px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background-color: var(--surface-canvas);
  color: var(--ink-muted);
  font-size: 0.72rem;
  flex-shrink: 0;
}

.timeline-node:hover {
  border-color: var(--border-strong);
  color: var(--ink-primary);
}

.node-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #d4d4d8;
  flex-shrink: 0;
}

.node-num {
  font-weight: 700;
}

.node-code {
  font-size: 0.67rem;
  opacity: 0.85;
}

.timeline-node.is-done {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
  color: var(--accent-primary);
}

.timeline-node.is-done .node-dot {
  background-color: var(--accent-primary);
}

.timeline-node.is-current {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
  box-shadow: 0 4px 12px -4px rgba(15, 118, 110, 0.45);
}

.timeline-node.is-current .node-dot {
  background-color: #ccfbf1;
}

.timeline-node.is-alert.is-done,
.timeline-node.is-alert-hint {
  border-color: rgba(190, 18, 60, 0.32);
}

.timeline-node.is-alert.is-done {
  background-color: #fff1f2;
  color: #be123c;
}

.timeline-node.is-alert.is-done .node-dot,
.timeline-node.is-alert-hint .node-dot {
  background-color: #be123c;
}

.timeline-node.is-current.is-alert {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
  box-shadow: 0 4px 14px -4px rgba(190, 18, 60, 0.48);
}

.timeline-node.is-current.is-alert .node-dot {
  background-color: #ffe4e6;
}

/* 4. HITL Guardrail Approval Gate Card */
.hitl-gate-card {
  background-color: #fff1f2;
  border: 1.5px solid rgba(190, 18, 60, 0.36);
  border-left: 4px solid #be123c;
  border-radius: var(--radius-md);
  padding: 18px 20px;
  box-shadow: 0 14px 30px -16px rgba(190, 18, 60, 0.22);
}

.hitl-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 11px;
}

.hitl-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.hitl-eyebrow {
  font-size: 0.73rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: #be123c;
}

.hitl-risk-badge {
  font-size: 0.68rem;
  font-weight: 700;
  color: #ffffff;
  background-color: #be123c;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.hitl-policy-badge {
  font-size: 0.69rem;
  font-weight: 600;
  color: #9f1239;
  background-color: rgba(255, 255, 255, 0.8);
  border: 1px solid rgba(190, 18, 60, 0.26);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.hitl-branch-pill {
  font-size: 0.71rem;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
}

.hitl-branch-pill.is-approved {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  border: 1px solid var(--accent-primary-border);
}

.hitl-branch-pill.is-rejected {
  background-color: #ffffff;
  color: #be123c;
  border: 1px solid rgba(190, 18, 60, 0.35);
}

.hitl-command-box {
  background-color: #18181b;
  color: #f4f4f5;
  border-radius: var(--radius-sm);
  padding: 10px 13px;
  margin-bottom: 10px;
}

.hitl-cmd-label {
  display: block;
  font-size: 0.65rem;
  color: #a1a1aa;
  margin-bottom: 4px;
}

.hitl-cmd-code {
  display: block;
  font-size: 0.82rem;
  color: #fda4af;
  word-break: break-word;
}

.hitl-reason {
  font-size: 0.85rem;
  line-height: 1.64;
  color: #881337;
  margin-bottom: 14px;
}

.hitl-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.hitl-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 9px 16px;
  border-radius: var(--radius-sm);
  font-size: 0.83rem;
  font-weight: 600;
}

.hitl-btn--approve {
  background-color: var(--accent-primary);
  border: 1px solid var(--accent-primary);
  color: #ffffff;
}

.hitl-btn--approve:hover {
  background-color: var(--accent-primary-hover);
}

.hitl-btn--reject {
  background-color: #ffffff;
  border: 1px solid rgba(190, 18, 60, 0.45);
  color: #be123c;
}

.hitl-btn--reject:hover {
  background-color: #ffe4e6;
}

.hitl-btn--switch {
  background-color: #ffffff;
  border: 1px solid var(--border-strong);
  color: var(--ink-primary);
}

.hitl-btn--switch:hover {
  background-color: var(--surface-subtle);
}

.hitl-btn--continue {
  background-color: var(--ink-primary);
  border: 1px solid var(--ink-primary);
  color: #ffffff;
}

/* 5. Live Execution & Tool Trace Stream */
.trace-count {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.trace-stream {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.trace-item {
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background-color: var(--surface-canvas);
  overflow: hidden;
  transition: border-color 0.2s ease, background-color 0.2s ease;
}

.trace-item.is-active {
  background-color: var(--surface-card);
  border-color: var(--accent-primary);
  box-shadow: 0 8px 20px -12px rgba(15, 118, 110, 0.24);
}

.trace-item.is-active.is-alert {
  border-color: rgba(190, 18, 60, 0.48);
  box-shadow: 0 8px 20px -12px rgba(190, 18, 60, 0.2);
}

.trace-item-trigger {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 9px 12px;
  border: none;
  background-color: transparent;
  text-align: left;
  color: var(--ink-primary);
}

.trace-item.is-past .trace-item-trigger {
  opacity: 0.82;
}

.trace-item.is-past .trace-item-trigger:hover {
  opacity: 1;
  background-color: var(--surface-subtle);
}

.trace-index {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--ink-muted);
  min-width: 20px;
}

.trace-item.is-active .trace-index {
  color: var(--accent-primary);
}

.trace-item.is-active.is-alert .trace-index {
  color: #be123c;
}

.actor-badge {
  font-size: 0.67rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  padding: 2px 7px;
  border-radius: 5px;
}

.actor-badge--harness {
  background-color: var(--ink-primary);
  color: #ffffff;
}

.actor-badge--model {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  border: 1px solid var(--accent-primary-border);
}

.actor-badge--user {
  background-color: var(--accent-primary);
  color: #ffffff;
}

.actor-badge--tool {
  background-color: var(--surface-subtle);
  color: var(--ink-primary);
  border: 1px solid var(--border-strong);
}

.actor-badge--guardrail {
  background-color: #fff1f2;
  color: #be123c;
  border: 1px solid rgba(190, 18, 60, 0.3);
}

.turn-badge {
  font-size: 0.67rem;
  font-weight: 600;
  color: var(--ink-muted);
  background-color: var(--surface-subtle);
  padding: 2px 6px;
  border-radius: 4px;
}

.trace-item-title {
  font-size: 0.87rem;
  font-weight: 600;
  color: var(--ink-primary);
  flex: 1;
  min-width: 140px;
}

.trace-status-chip {
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--ink-secondary);
  background-color: var(--surface-subtle);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.trace-item.is-alert .trace-status-chip {
  background-color: #fff1f2;
  color: #be123c;
}

.trace-item-body {
  padding: 2px 14px 14px 40px;
  border-top: 1px solid var(--border-subtle);
  padding-top: 11px;
}

.trace-summary {
  font-size: 0.86rem;
  line-height: 1.68;
  color: var(--ink-secondary);
  margin-bottom: 9px;
}

.trace-log-note {
  font-size: 0.82rem;
  line-height: 1.6;
  color: var(--ink-secondary);
  background-color: var(--surface-canvas);
  border-left: 2.5px solid var(--border-strong);
  padding: 7px 11px;
  border-radius: 0 6px 6px 0;
  margin-bottom: 10px;
}

.trace-log-heading {
  color: var(--ink-primary);
}

.trace-code-snippet {
  margin: 0 0 10px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background-color: #18181b;
  color: #e4e4e7;
  font-size: 0.76rem;
  line-height: 1.55;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

.trace-meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  font-size: 0.71rem;
  color: var(--ink-muted);
  margin-bottom: 10px;
}

.compacted-pill {
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  font-weight: 600;
}

.raw-payload-toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding: 5px 11px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.76rem;
  font-weight: 600;
}

.raw-payload-toggle:hover {
  color: var(--ink-primary);
  background-color: var(--surface-subtle);
}

/* Right Column: Bidirectional Part Payload Inspector */
.inspector-top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 11px;
}

.inspector-heading-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.inspector-sync-hint {
  font-size: 0.74rem;
  color: var(--ink-muted);
}

.follow-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.72rem;
  font-weight: 600;
}

.follow-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #a1a1aa;
}

.follow-pill.is-following {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
  color: var(--accent-primary);
}

.follow-pill.is-following .follow-dot {
  background-color: var(--accent-primary);
}

.part-tabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 5px;
  margin-bottom: 12px;
}

.part-tab {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 44px;
  padding: 5px 4px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
}

.part-tab:hover {
  border-color: var(--border-strong);
  color: var(--ink-primary);
}

.part-code {
  font-size: 0.63rem;
  font-weight: 700;
  opacity: 0.72;
}

.part-name {
  font-size: 0.73rem;
  font-weight: 600;
  white-space: nowrap;
}

.part-tab.is-live-part::after {
  content: '';
  position: absolute;
  top: 4px;
  right: 4px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: var(--accent-primary);
}

.part-tab.is-selected {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary);
  color: var(--accent-primary);
}

.inspector-body {
  padding-top: 10px;
  border-top: 1px solid var(--border-subtle);
}

.inspector-part-meta {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 9px;
}

.inspector-part-title {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--ink-primary);
  margin-bottom: 2px;
}

.inspector-part-sub {
  font-size: 0.77rem;
  line-height: 1.5;
  color: var(--ink-muted);
}

.active-part-badge {
  font-size: 0.65rem;
  font-weight: 700;
  color: var(--accent-primary);
  background-color: var(--accent-primary-tint);
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
  flex-shrink: 0;
}

/* Syntax-Colored JSON Pre Blocks */
.json-pre {
  margin: 10px 0 0;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  font-size: 0.74rem;
  line-height: 1.55;
  color: var(--ink-primary);
  overflow: auto;
  max-height: 240px;
  white-space: pre;
}

.json-pre--inspector {
  margin-top: 0;
  max-height: 215px;
}

.json-pre :deep(.json-key) {
  color: #18181b;
  font-weight: 600;
}

.json-pre :deep(.json-str) {
  color: #0f766e;
}

.json-pre :deep(.json-num) {
  color: #3f3f46;
  font-weight: 600;
}

.json-pre :deep(.json-bool) {
  color: #be123c;
  font-weight: 600;
}

.json-pre :deep(.json-null) {
  color: #71717a;
  font-style: italic;
}

/* Responsive: Stack Vertically < 1100px, Touch Targets >= 44px */
@media (max-width: 1099px) {
  .playground-grid {
    grid-template-columns: 1fr;
    gap: 22px;
  }

  .playground-visual-col {
    position: static;
    top: auto;
  }
}

@media (max-width: 768px) {
  .console-card,
  .inspector-card {
    padding: 15px 14px;
  }

  .deck-grid {
    grid-template-columns: 1fr;
  }

  .telemetry-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .tel-item--ctx {
    grid-column: 1 / -1;
  }

  .part-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .scenario-pill,
  .seg-btn,
  .budget-pill,
  .compaction-toggle,
  .fault-chip,
  .play-btn,
  .step-btn,
  .speed-pill,
  .timeline-node,
  .run-prompt-btn,
  .raw-payload-toggle,
  .follow-pill,
  .part-tab {
    min-height: 44px;
  }

  .trace-item-body {
    padding-left: 14px;
  }

  .hitl-actions {
    flex-direction: column;
  }

  .hitl-btn {
    width: 100%;
  }
}
</style>
