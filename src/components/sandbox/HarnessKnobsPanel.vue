<script setup>
import { ref, computed, onMounted } from 'vue'
import { formatTokens } from '../../lib/playgroundEngine.js'

const props = defineProps({
  config: { type: Object, required: true },
  scenarioId: { type: String, required: true },
  modelTiers: { type: Array, default: () => [] },
  contextBudgets: { type: Array, default: () => [8000, 16000, 32000, 64000] },
  guardrailPolicies: { type: Array, default: () => [] },
  faultOptions: { type: Array, default: () => [] },
  compactionThresholds: { type: Array, default: () => [0.6, 0.7, 0.78, 0.85] },
  maxStepsRange: {
    type: Object,
    default: () => ({ min: 4, max: 16, default: 16 }),
  },
  toolRetryLimits: { type: Array, default: () => [0, 1, 2, 3] },
  isConfigCustomized: { type: Boolean, default: false },
  lockedKnobs: { type: Array, default: () => [] },
  applicability: { type: Object, default: () => ({}) },
  recalcBanner: { type: Object, default: null },
  workbenchMode: { type: String, default: 'explore' },
  faultRecipes: { type: Array, default: () => [] },
  activeRecipeId: { type: String, default: null },
  currentOutcome: { type: Object, default: null },
})

const emit = defineEmits([
  'update-config',
  'toggle-fault',
  'reset-config',
  'dismiss-banner',
  'apply-recipe',
  'clear-recipe',
  'compare-recipe',
])

// Desktop >= 1024px expanded by default; Mobile < 1024px collapsed by default
const isExpanded = ref(true)
const openHintKey = ref(null)

onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    isExpanded.value = window.matchMedia('(min-width: 1024px)').matches
  }
})

const KNOB_HINTS = {
  modelTier: '影响每步推理耗时、思考 Token 占比与单次调用成本；部分场景中也会影响单步效率。',
  contextBudget: '单次调用允许装载的最大 Token 上限；预算越低越容易触发压缩或超限中止。',
  autoCompaction: '水位到达阈值时自动折叠早期日志；关闭后超限时将走 FIFO 硬截断或直接溢出中止。',
  compactionThreshold: '触发自动压缩的水位比例；阈值越低压缩越早、峰值更安全，但会增加压缩步数与摘要成本。',
  guardrailPolicy: '决定写操作、高危 Shell 命令与工具结果中提示注入的拦截严格程度。',
  maxSteps: '限制本次任务最多执行的步骤数；超出预算时 Harness 强制中止并返回步数耗尽。',
  toolRetryLimit: '遇到工具超时或 Schema 违规时允许自动重试的次数；为 0 时故障将直接导致失败。',
  faults: '向运行链路注入真实异常，用于验证自愈、护栏拦截或观察失败结局。',
}

const toggleHint = (key) => {
  openHintKey.value = openHintKey.value === key ? null : key
}

const isKnobLocked = (key) => {
  const locked = Array.isArray(props.lockedKnobs) ? props.lockedKnobs : []
  if (locked.includes(key)) return true
  if (key.startsWith('faults.')) {
    const faultId = key.slice(7)
    return locked.includes('faults') || locked.includes(faultId)
  }
  return false
}

const getApplicability = (key) => {
  const map = props.applicability || {}
  if (map[key]) return map[key]
  if (key.startsWith('faults.')) {
    const faultId = key.slice(7)
    if (map[faultId]) return map[faultId]
  }
  return { active: true, note: '' }
}

const currentTier = computed(
  () => props.modelTiers.find((t) => t.id === props.config?.modelTier) || props.modelTiers[0]
)

const currentPolicy = computed(
  () => props.guardrailPolicies.find((p) => p.id === props.config?.guardrailPolicy) || props.guardrailPolicies[0]
)

const activeFaultCount = computed(() => {
  const faults = props.config?.faults || {}
  return Object.values(faults).filter(Boolean).length
})

const safeThreshold = computed(() => {
  const val = Number(props.config?.compactionThreshold)
  return Number.isFinite(val) && val > 0 ? val : 0.78
})

const safeMaxSteps = computed(() => {
  const val = Number(props.config?.maxSteps)
  const fallback = Number(props.maxStepsRange?.default ?? 16)
  return Number.isFinite(val) && val > 0 ? val : fallback
})

const safeRetryLimit = computed(() => {
  const val = Number(props.config?.toolRetryLimit)
  return Number.isFinite(val) && val >= 0 ? val : 3
})

const formatBudgetShort = (budget) => {
  const n = Number(budget) || 0
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)
}

const formatThresholdPct = (ratio) => `${Math.round(Number(ratio) * 100)}%`

const summaryChips = computed(() => {
  const tierLabel = currentTier.value?.zhLabel || currentTier.value?.label || '均衡档'
  const budgetLabel = formatBudgetShort(props.config?.contextBudget || 32000)
  const compactLabel = props.config?.autoCompaction === false
    ? '压缩关'
    : `压缩${formatThresholdPct(safeThreshold.value)}`
  const policyLabel = currentPolicy.value?.zhLabel || currentPolicy.value?.label || '均衡护栏'
  const stepsLabel = `限${safeMaxSteps.value}步`
  const retryLabel = `重试${safeRetryLimit.value}次`
  return [tierLabel, budgetLabel, compactLabel, policyLabel, stepsLabel, retryLabel]
})

const canResetAny = computed(() => {
  if (!props.isConfigCustomized) return false
  const locked = Array.isArray(props.lockedKnobs) ? props.lockedKnobs : []
  return locked.length === 0
})

const handleSelectConfig = (key, value) => {
  if (isKnobLocked(key)) return
  emit('update-config', { key, value })
}

const handleStepMaxSteps = (delta) => {
  if (isKnobLocked('maxSteps')) return
  const min = Number(props.maxStepsRange?.min ?? 4)
  const max = Number(props.maxStepsRange?.max ?? 16)
  const next = Math.min(max, Math.max(min, safeMaxSteps.value + delta))
  if (next !== safeMaxSteps.value) {
    emit('update-config', { key: 'maxSteps', value: next })
  }
}

const handleMaxStepsSlider = (e) => {
  if (isKnobLocked('maxSteps')) return
  const next = Number(e.target.value)
  if (!Number.isNaN(next) && next !== safeMaxSteps.value) {
    emit('update-config', { key: 'maxSteps', value: next })
  }
}

const activeRecipe = computed(() =>
  props.activeRecipeId
    ? props.faultRecipes.find((r) => r.id === props.activeRecipeId) || null
    : null
)

const isRecipeRepaired = computed(() => {
  const rcp = activeRecipe.value
  const out = props.currentOutcome
  if (!rcp || !out) return false
  if (rcp.expectedOutcomeCode && rcp.expectedOutcomeCode !== 'VERIFIED') {
    return out.status === 'success' && out.code !== rcp.expectedOutcomeCode
  }
  return false
})

const handleToggleFault = (faultId) => {
  if (isKnobLocked(`faults.${faultId}`)) return
  emit('toggle-fault', faultId)
}
</script>

<template>
  <div class="hk-root" role="region" aria-label="Harness 参数与故障注入控制台">
    <!-- Always-Visible Compact Console Header Bar -->
    <div class="hk-bar">
      <div class="hk-bar-left">
        <span class="hk-kicker mono">HARNESS CONSOLE</span>
        <div class="hk-summary-chips mono" aria-label="当前生效参数摘要">
          <span v-for="(chip, idx) in summaryChips" :key="idx" class="hk-chip">
            {{ chip }}
          </span>
          <span v-if="activeFaultCount > 0" class="hk-chip hk-chip--rose">
            {{ activeFaultCount }} 故障注入
          </span>
          <span v-if="lockedKnobs.length > 0" class="hk-chip hk-chip--lock">
            已锁定 {{ lockedKnobs.length }} 项
          </span>
        </div>
      </div>

      <div class="hk-bar-actions">
        <button
          v-if="canResetAny"
          type="button"
          class="hk-reset-btn"
          @click="emit('reset-config')"
        >
          恢复默认
        </button>
        <button
          type="button"
          class="hk-toggle-btn"
          :class="{ 'is-open': isExpanded }"
          :aria-expanded="isExpanded"
          aria-controls="wb-knobs-panel"
          @click="isExpanded = !isExpanded"
        >
          <span>{{ isExpanded ? '收起参数台' : '展开参数台' }}</span>
          <svg
            class="hk-chevron"
            :class="{ 'is-open': isExpanded }"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 6L8 10L12 6"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
      </div>
    </div>

    <!-- One-Click Fault Recipes Strip (Explore Mode) -->
    <div
      v-if="workbenchMode === 'explore' && faultRecipes.length > 0"
      class="hk-recipes-wrap"
      role="region"
      aria-label="典型故障配方一键复现"
    >
      <div class="hk-recipes-bar">
        <div class="hk-recipes-head">
          <span class="hk-recipes-kicker mono">典型故障配方 · 一键复现</span>
          <span class="hk-recipes-sub">点选即刻复现经典失效并存为对比基线，调参修复后可一键对比前后差异</span>
        </div>
        <div class="hk-recipe-list" role="group" aria-label="选择典型故障配方">
          <button
            v-for="rcp in faultRecipes"
            :key="rcp.id"
            type="button"
            class="hk-recipe-btn"
            :class="{
              'is-active': activeRecipeId === rcp.id,
              'is-repaired': activeRecipeId === rcp.id && isRecipeRepaired,
            }"
            :aria-pressed="activeRecipeId === rcp.id"
            :title="`${rcp.code} ${rcp.title} — ${rcp.symptom}`"
            @click="emit('apply-recipe', rcp)"
          >
            <span class="hk-recipe-code mono">{{ rcp.code }}</span>
            <span class="hk-recipe-title">{{ rcp.title }}</span>
          </button>
        </div>
      </div>

      <!-- Inline Active Recipe Callout Banner -->
      <div
        v-if="activeRecipe"
        class="hk-recipe-callout"
        :class="{ 'is-repaired': isRecipeRepaired }"
        role="status"
        aria-live="polite"
      >
        <div class="hk-rcp-head">
          <div class="hk-rcp-head-left">
            <span class="hk-rcp-badge mono">{{ activeRecipe.code }}</span>
            <strong class="hk-rcp-name">{{ activeRecipe.title }}</strong>
            <span v-if="activeRecipe.expectedOutcomeCode" class="hk-rcp-code-pill mono">
              初始结局 · {{ activeRecipe.expectedOutcomeCode }}
            </span>
            <span v-if="isRecipeRepaired" class="hk-rcp-state-pill is-teal mono">
              ✓ 故障已修复 · 可对比基线
            </span>
            <span v-else class="hk-rcp-state-pill mono">
              已自动存为基线 · 调参修复后可对比
            </span>
          </div>
          <div class="hk-rcp-actions">
            <button
              type="button"
              class="hk-rcp-btn hk-rcp-btn--primary"
              @click="emit('compare-recipe')"
            >
              对比修复前后 (C)
            </button>
            <button
              type="button"
              class="hk-rcp-btn"
              @click="emit('apply-recipe', activeRecipe)"
            >
              重放配方
            </button>
            <button
              type="button"
              class="hk-rcp-btn"
              @click="emit('clear-recipe')"
            >
              恢复默认
            </button>
          </div>
        </div>

        <div class="hk-rcp-grid">
          <div class="hk-rcp-cell">
            <span class="hk-rcp-k mono">故障现象</span>
            <p class="hk-rcp-v">{{ activeRecipe.symptom }}</p>
          </div>
          <div class="hk-rcp-cell">
            <span class="hk-rcp-k mono">底层机理</span>
            <p class="hk-rcp-v">{{ activeRecipe.lesson }}</p>
          </div>
          <div class="hk-rcp-cell">
            <span class="hk-rcp-k mono">修复思路</span>
            <p class="hk-rcp-v hk-rcp-v--fix">{{ activeRecipe.fixHint }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Expanded Studio Console Grid -->
    <div v-if="isExpanded" id="wb-knobs-panel" class="hk-body">
      <!-- Row 1: 6 Tactile Parameter Groups (3 cols desktop, 2 cols tablet, 1 col mobile) -->
      <div class="hk-grid">
        <!-- 1. Model Tier -->
        <div class="hk-field" :class="{ 'is-locked': isKnobLocked('modelTier') }">
          <div class="hk-field-head">
            <div class="hk-label-group">
              <span class="hk-label">模型档位</span>
              <button
                type="button"
                class="hk-info-btn mono"
                :aria-expanded="openHintKey === 'modelTier'"
                :title="KNOB_HINTS.modelTier"
                aria-label="模型档位说明"
                @click="toggleHint('modelTier')"
              >
                ?
              </button>
              <span v-if="isKnobLocked('modelTier')" class="hk-lock-pill mono">锁定</span>
            </div>
            <span v-if="currentTier" class="hk-meta mono">
              {{ currentTier.code }} · {{ currentTier.ttftMs }}ms
            </span>
          </div>
          <p v-if="openHintKey === 'modelTier'" class="hk-hint-pop">{{ KNOB_HINTS.modelTier }}</p>
          <div class="hk-seg" role="radiogroup" aria-label="选择模型档位">
            <button
              v-for="tier in modelTiers"
              :key="tier.id"
              type="button"
              role="radio"
              :aria-checked="config.modelTier === tier.id"
              :disabled="isKnobLocked('modelTier')"
              class="hk-seg-btn"
              :class="{ 'is-active': config.modelTier === tier.id }"
              :title="tier.description"
              @click="handleSelectConfig('modelTier', tier.id)"
            >
              {{ tier.zhLabel || tier.label }}
            </button>
          </div>
          <p v-if="getApplicability('modelTier').active === false" class="hk-na-note">
            当前场景不受此参数影响：{{ getApplicability('modelTier').note }}
          </p>
        </div>

        <!-- 2. Context Budget -->
        <div class="hk-field" :class="{ 'is-locked': isKnobLocked('contextBudget') }">
          <div class="hk-field-head">
            <div class="hk-label-group">
              <span class="hk-label">上下文预算</span>
              <button
                type="button"
                class="hk-info-btn mono"
                :aria-expanded="openHintKey === 'contextBudget'"
                :title="KNOB_HINTS.contextBudget"
                aria-label="上下文预算说明"
                @click="toggleHint('contextBudget')"
              >
                ?
              </button>
              <span v-if="isKnobLocked('contextBudget')" class="hk-lock-pill mono">锁定</span>
            </div>
            <span class="hk-meta mono">{{ formatTokens(config.contextBudget) }} tok</span>
          </div>
          <p v-if="openHintKey === 'contextBudget'" class="hk-hint-pop">{{ KNOB_HINTS.contextBudget }}</p>
          <div class="hk-seg" role="radiogroup" aria-label="选择上下文预算">
            <button
              v-for="b in contextBudgets"
              :key="b"
              type="button"
              role="radio"
              :aria-checked="config.contextBudget === b"
              :disabled="isKnobLocked('contextBudget')"
              class="hk-seg-btn mono"
              :class="{ 'is-active': config.contextBudget === b }"
              @click="handleSelectConfig('contextBudget', b)"
            >
              {{ formatBudgetShort(b) }}
            </button>
          </div>
          <p v-if="getApplicability('contextBudget').active === false" class="hk-na-note">
            当前场景不受此参数影响：{{ getApplicability('contextBudget').note }}
          </p>
        </div>

        <!-- 3. Auto-Compaction & Compaction Threshold -->
        <div
          class="hk-field"
          :class="{
            'is-locked': isKnobLocked('autoCompaction') && isKnobLocked('compactionThreshold'),
          }"
        >
          <div class="hk-field-head">
            <div class="hk-label-group">
              <span class="hk-label">自动压缩 &amp; 阈值</span>
              <button
                type="button"
                class="hk-info-btn mono"
                :aria-expanded="openHintKey === 'compactionThreshold'"
                :title="KNOB_HINTS.compactionThreshold"
                aria-label="自动压缩与触发阈值说明"
                @click="toggleHint('compactionThreshold')"
              >
                ?
              </button>
              <span
                v-if="isKnobLocked('autoCompaction') || isKnobLocked('compactionThreshold')"
                class="hk-lock-pill mono"
              >
                锁定
              </span>
            </div>
            <span class="hk-meta mono">
              {{ config.autoCompaction ? `>= ${formatThresholdPct(safeThreshold)}` : 'FIFO 截断' }}
            </span>
          </div>
          <p v-if="openHintKey === 'compactionThreshold'" class="hk-hint-pop">
            {{ KNOB_HINTS.autoCompaction }} {{ KNOB_HINTS.compactionThreshold }}
          </p>
          <div class="hk-compact-row">
            <button
              type="button"
              role="switch"
              :aria-checked="Boolean(config.autoCompaction)"
              :disabled="isKnobLocked('autoCompaction')"
              class="hk-switch"
              :class="{ 'is-on': Boolean(config.autoCompaction) }"
              :title="KNOB_HINTS.autoCompaction"
              @click="handleSelectConfig('autoCompaction', !config.autoCompaction)"
            >
              <span class="hk-switch-track" aria-hidden="true">
                <span class="hk-switch-thumb"></span>
              </span>
              <span class="hk-switch-text mono">{{ config.autoCompaction ? 'ON' : 'OFF' }}</span>
            </button>

            <div
              class="hk-seg hk-seg--grow"
              :class="{ 'is-dimmed': !config.autoCompaction }"
              role="radiogroup"
              aria-label="选择压缩触发阈值"
            >
              <button
                v-for="th in compactionThresholds"
                :key="th"
                type="button"
                role="radio"
                :aria-checked="Math.abs(safeThreshold - th) < 0.005"
                :disabled="!config.autoCompaction || isKnobLocked('compactionThreshold')"
                class="hk-seg-btn mono"
                :class="{ 'is-active': config.autoCompaction && Math.abs(safeThreshold - th) < 0.005 }"
                @click="handleSelectConfig('compactionThreshold', th)"
              >
                {{ formatThresholdPct(th) }}
              </button>
            </div>
          </div>
          <p
            v-if="getApplicability('autoCompaction').active === false"
            class="hk-na-note"
          >
            当前场景不受此参数影响：{{ getApplicability('autoCompaction').note }}
          </p>
          <p
            v-else-if="config.autoCompaction && getApplicability('compactionThreshold').active === false"
            class="hk-na-note"
          >
            当前场景不受此参数影响：{{ getApplicability('compactionThreshold').note }}
          </p>
        </div>

        <!-- 4. Guardrail Policy -->
        <div class="hk-field" :class="{ 'is-locked': isKnobLocked('guardrailPolicy') }">
          <div class="hk-field-head">
            <div class="hk-label-group">
              <span class="hk-label">护栏策略</span>
              <button
                type="button"
                class="hk-info-btn mono"
                :aria-expanded="openHintKey === 'guardrailPolicy'"
                :title="KNOB_HINTS.guardrailPolicy"
                aria-label="护栏策略说明"
                @click="toggleHint('guardrailPolicy')"
              >
                ?
              </button>
              <span v-if="isKnobLocked('guardrailPolicy')" class="hk-lock-pill mono">锁定</span>
            </div>
            <span class="hk-meta mono">{{ (config.guardrailPolicy || 'balanced').toUpperCase() }}</span>
          </div>
          <p v-if="openHintKey === 'guardrailPolicy'" class="hk-hint-pop">{{ KNOB_HINTS.guardrailPolicy }}</p>
          <div class="hk-seg" role="radiogroup" aria-label="选择护栏策略">
            <button
              v-for="policy in guardrailPolicies"
              :key="policy.id"
              type="button"
              role="radio"
              :aria-checked="config.guardrailPolicy === policy.id"
              :disabled="isKnobLocked('guardrailPolicy')"
              class="hk-seg-btn"
              :class="{
                'is-active': config.guardrailPolicy === policy.id,
                'is-permissive': policy.id === 'permissive' && config.guardrailPolicy === policy.id,
              }"
              :title="policy.description"
              @click="handleSelectConfig('guardrailPolicy', policy.id)"
            >
              {{ policy.zhLabel || policy.label }}
            </button>
          </div>
          <p v-if="getApplicability('guardrailPolicy').active === false" class="hk-na-note">
            当前场景不受此参数影响：{{ getApplicability('guardrailPolicy').note }}
          </p>
        </div>

        <!-- 5. Max Steps Stepper + Slider -->
        <div class="hk-field" :class="{ 'is-locked': isKnobLocked('maxSteps') }">
          <div class="hk-field-head">
            <div class="hk-label-group">
              <span class="hk-label">最大步数上限</span>
              <button
                type="button"
                class="hk-info-btn mono"
                :aria-expanded="openHintKey === 'maxSteps'"
                :title="KNOB_HINTS.maxSteps"
                aria-label="最大步数说明"
                @click="toggleHint('maxSteps')"
              >
                ?
              </button>
              <span v-if="isKnobLocked('maxSteps')" class="hk-lock-pill mono">锁定</span>
            </div>
            <span class="hk-meta hk-meta--strong mono">{{ safeMaxSteps }} 步</span>
          </div>
          <p v-if="openHintKey === 'maxSteps'" class="hk-hint-pop">{{ KNOB_HINTS.maxSteps }}</p>
          <div class="hk-stepper-row">
            <button
              type="button"
              class="hk-step-btn mono"
              :disabled="isKnobLocked('maxSteps') || safeMaxSteps <= (maxStepsRange?.min ?? 4)"
              aria-label="减少最大步数"
              @click="handleStepMaxSteps(-1)"
            >
              −
            </button>
            <input
              type="range"
              class="hk-range"
              :min="maxStepsRange?.min ?? 4"
              :max="maxStepsRange?.max ?? 16"
              :value="safeMaxSteps"
              :disabled="isKnobLocked('maxSteps')"
              aria-label="最大步数上限滑块"
              :aria-valuetext="`最多 ${safeMaxSteps} 步`"
              @input="handleMaxStepsSlider"
            />
            <button
              type="button"
              class="hk-step-btn mono"
              :disabled="isKnobLocked('maxSteps') || safeMaxSteps >= (maxStepsRange?.max ?? 16)"
              aria-label="增加最大步数"
              @click="handleStepMaxSteps(1)"
            >
              +
            </button>
          </div>
          <p v-if="getApplicability('maxSteps').active === false" class="hk-na-note">
            当前场景不受此参数影响：{{ getApplicability('maxSteps').note }}
          </p>
        </div>

        <!-- 6. Tool Retry Limit -->
        <div class="hk-field" :class="{ 'is-locked': isKnobLocked('toolRetryLimit') }">
          <div class="hk-field-head">
            <div class="hk-label-group">
              <span class="hk-label">工具重试上限</span>
              <button
                type="button"
                class="hk-info-btn mono"
                :aria-expanded="openHintKey === 'toolRetryLimit'"
                :title="KNOB_HINTS.toolRetryLimit"
                aria-label="工具重试上限说明"
                @click="toggleHint('toolRetryLimit')"
              >
                ?
              </button>
              <span v-if="isKnobLocked('toolRetryLimit')" class="hk-lock-pill mono">锁定</span>
            </div>
            <span class="hk-meta mono">
              {{ safeRetryLimit === 0 ? '禁止重试' : `最多 ${safeRetryLimit} 次` }}
            </span>
          </div>
          <p v-if="openHintKey === 'toolRetryLimit'" class="hk-hint-pop">{{ KNOB_HINTS.toolRetryLimit }}</p>
          <div class="hk-seg" role="radiogroup" aria-label="选择工具重试上限">
            <button
              v-for="lim in toolRetryLimits"
              :key="lim"
              type="button"
              role="radio"
              :aria-checked="safeRetryLimit === lim"
              :disabled="isKnobLocked('toolRetryLimit')"
              class="hk-seg-btn mono"
              :class="{
                'is-active': safeRetryLimit === lim,
                'is-zero': lim === 0 && safeRetryLimit === 0,
              }"
              @click="handleSelectConfig('toolRetryLimit', lim)"
            >
              {{ lim === 0 ? '0 次' : `${lim} 次` }}
            </button>
          </div>
          <p v-if="getApplicability('toolRetryLimit').active === false" class="hk-na-note">
            当前场景不受此参数影响：{{ getApplicability('toolRetryLimit').note }}
          </p>
        </div>
      </div>

      <!-- Row 2: 5 Fault Injection Chips -->
      <div class="hk-fault-row">
        <div class="hk-fault-head">
          <div class="hk-label-group">
            <span class="hk-label">故障注入</span>
            <button
              type="button"
              class="hk-info-btn mono"
              :aria-expanded="openHintKey === 'faults'"
              :title="KNOB_HINTS.faults"
              aria-label="故障注入说明"
              @click="toggleHint('faults')"
            >
              ?
            </button>
            <span v-if="isKnobLocked('faults')" class="hk-lock-pill mono">锁定</span>
          </div>
          <span class="hk-meta" :class="{ 'is-rose': activeFaultCount > 0 }">
            {{
              activeFaultCount > 0
                ? `已开启 ${activeFaultCount} 项故障，轨迹已按新配置重算`
                : '点选任意故障开关，测试自愈闭环或复现失败结局'
            }}
          </span>
        </div>
        <p v-if="openHintKey === 'faults'" class="hk-hint-pop">{{ KNOB_HINTS.faults }}</p>

        <div class="hk-fault-chips" role="group" aria-label="故障注入开关">
          <button
            v-for="fault in faultOptions"
            :key="fault.id"
            type="button"
            :aria-pressed="Boolean(config.faults?.[fault.id])"
            :disabled="isKnobLocked(`faults.${fault.id}`)"
            class="hk-fault-chip"
            :class="{
              'is-on': Boolean(config.faults?.[fault.id]),
              'is-locked': isKnobLocked(`faults.${fault.id}`),
              'is-inactive': getApplicability(`faults.${fault.id}`).active === false,
            }"
            :title="
              getApplicability(`faults.${fault.id}`).active === false
                ? `当前场景不受此参数影响：${getApplicability(`faults.${fault.id}`).note}`
                : fault.description
            "
            @click="handleToggleFault(fault.id)"
          >
            <span class="hk-fault-dot" aria-hidden="true"></span>
            <span class="hk-fault-name">{{ fault.label }}</span>
            <span class="hk-fault-code mono">{{ fault.code }}</span>
            <span v-if="isKnobLocked(`faults.${fault.id}`)" class="hk-chip-lock mono">锁</span>
          </button>
        </div>

        <!-- Surface applicability notes for any active fault that is inapplicable -->
        <template v-for="fault in faultOptions" :key="`na-${fault.id}`">
          <p
            v-if="config.faults?.[fault.id] && getApplicability(`faults.${fault.id}`).active === false"
            class="hk-na-note"
          >
            {{ fault.label }}（{{ fault.code }}）当前场景不受影响：{{ getApplicability(`faults.${fault.id}`).note }}
          </p>
        </template>
      </div>
    </div>

    <!-- Always-Visible Instant Recalculation Feedback Banner -->
    <div
      v-if="recalcBanner && recalcBanner.summary"
      class="hk-toast"
      :class="`is-${recalcBanner.tone || 'teal'}`"
      role="status"
      aria-live="polite"
    >
      <span class="hk-toast-dot" aria-hidden="true"></span>
      <span class="hk-toast-text">{{ recalcBanner.summary }}</span>
      <button
        type="button"
        class="hk-toast-close mono"
        aria-label="关闭重算提示"
        @click="emit('dismiss-banner')"
      >
        ×
      </button>
    </div>
  </div>
</template>

<style scoped>
.hk-root {
  background-color: var(--surface-canvas, #f9fafb);
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  min-width: 0;
}

/* Header Strip */
.hk-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 9px 16px;
  background-color: var(--surface-canvas, #f9fafb);
  min-width: 0;
}

.hk-bar-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1 1 320px;
}

.hk-kicker {
  font-size: 0.67rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--ink-muted, #71717a);
  white-space: nowrap;
}

.hk-summary-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.hk-chip {
  font-size: 0.69rem;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 6px;
  background-color: var(--surface-card, #ffffff);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.92));
  color: var(--ink-secondary, #52525b);
  white-space: nowrap;
}

.hk-chip--rose {
  background-color: var(--risk-bg, #fff1f2);
  border-color: rgba(190, 18, 60, 0.3);
  color: #be123c;
  font-weight: 700;
}

.hk-chip--lock {
  background-color: var(--surface-subtle, #f4f4f5);
  border-color: var(--border-strong, #d4d4d8);
  color: var(--ink-primary, #18181b);
}

.hk-bar-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.hk-reset-btn {
  min-height: 32px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.9));
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-secondary, #52525b);
  font-size: 0.74rem;
  font-weight: 600;
}

.hk-reset-btn:hover {
  border-color: var(--border-strong, #d4d4d8);
  color: var(--ink-primary, #18181b);
}

.hk-toggle-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 11px;
  border-radius: 7px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-primary, #18181b);
  font-size: 0.76rem;
  font-weight: 600;
  white-space: nowrap;
}

.hk-toggle-btn:hover {
  background-color: var(--surface-subtle, #f4f4f5);
}

.hk-toggle-btn.is-open {
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.32));
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
}

.hk-chevron {
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.hk-chevron.is-open {
  transform: rotate(180deg);
}

/* One-Click Fault Recipes Strip (Explore Mode) */
.hk-recipes-wrap {
  border-top: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-card, #ffffff);
  min-width: 0;
}

.hk-recipes-bar {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 9px 16px 10px;
  background-color: var(--surface-canvas, #f9fafb);
  min-width: 0;
}

.hk-recipes-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
}

.hk-recipes-kicker {
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--ink-primary, #18181b);
  white-space: nowrap;
  flex: none;
}

.hk-recipes-sub {
  font-size: 0.7rem;
  color: var(--ink-muted, #71717a);
}

.hk-recipe-list {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.hk-recipe-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  padding: 4px 10px;
  border-radius: 7px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.94));
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-primary, #18181b);
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
  min-width: 0;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.hk-recipe-btn:hover {
  border-color: var(--border-strong, #d4d4d8);
  background-color: var(--surface-subtle, #f4f4f5);
}

.hk-recipe-btn.is-active {
  background-color: var(--risk-bg, #fff1f2);
  border-color: rgba(190, 18, 60, 0.4);
  color: #be123c;
}

.hk-recipe-btn.is-active.is-repaired {
  background-color: var(--accent-primary-soft, #f0fdfa);
  border-color: var(--accent-primary, #0f766e);
  color: var(--accent-primary, #0f766e);
}

.hk-recipe-code {
  font-size: 0.64rem;
  font-weight: 700;
  color: var(--ink-muted, #71717a);
  flex: none;
}

.hk-recipe-btn.is-active .hk-recipe-code {
  color: currentColor;
}

.hk-recipe-title {
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Active Recipe Callout Banner */
.hk-recipe-callout {
  padding: 10px 16px 12px;
  border-top: 1px solid rgba(190, 18, 60, 0.22);
  border-left: 3px solid #be123c;
  background-color: var(--risk-bg, #fff1f2);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.hk-recipe-callout.is-repaired {
  border-top-color: var(--accent-primary-border, rgba(15, 118, 110, 0.26));
  border-left-color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
}

.hk-rcp-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.hk-rcp-head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.hk-rcp-badge {
  font-size: 0.66rem;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 5px;
  background-color: #be123c;
  color: #ffffff;
}

.hk-recipe-callout.is-repaired .hk-rcp-badge {
  background-color: var(--accent-primary, #0f766e);
}

.hk-rcp-name {
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--ink-primary, #18181b);
}

.hk-rcp-code-pill {
  font-size: 0.66rem;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  background-color: rgba(255, 255, 255, 0.85);
  border: 1px solid rgba(190, 18, 60, 0.26);
  color: #be123c;
}

.hk-recipe-callout.is-repaired .hk-rcp-code-pill {
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.3));
  color: var(--accent-primary, #0f766e);
}

.hk-rcp-state-pill {
  font-size: 0.66rem;
  font-weight: 600;
  color: var(--ink-secondary, #52525b);
}

.hk-rcp-state-pill.is-teal {
  color: var(--accent-primary, #0f766e);
  font-weight: 700;
}

.hk-rcp-actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  flex: none;
}

.hk-rcp-btn {
  min-height: 30px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-primary, #18181b);
  font-size: 0.73rem;
  font-weight: 600;
  white-space: nowrap;
}

.hk-rcp-btn:hover {
  background-color: var(--surface-subtle, #f4f4f5);
}

.hk-rcp-btn--primary {
  border-color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary, #0f766e);
  color: #ffffff;
}

.hk-rcp-btn--primary:hover {
  background-color: var(--accent-primary-hover, #115e59);
  border-color: var(--accent-primary-hover, #115e59);
}

.hk-rcp-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px 12px;
  min-width: 0;
}

.hk-rcp-cell {
  background-color: rgba(255, 255, 255, 0.86);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  border-radius: 7px;
  padding: 7px 9px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.hk-rcp-k {
  font-size: 0.64rem;
  font-weight: 700;
  color: var(--ink-muted, #71717a);
}

.hk-rcp-v {
  font-size: 0.75rem;
  line-height: 1.48;
  color: var(--ink-primary, #18181b);
  margin: 0;
}

.hk-rcp-v--fix {
  color: var(--accent-primary, #0f766e);
  font-weight: 600;
}

/* Console Body */
.hk-body {
  padding: 12px 16px 14px;
  border-top: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-card, #ffffff);
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.hk-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 14px;
  min-width: 0;
}

.hk-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 9px 10px;
  border-radius: 9px;
  background-color: var(--surface-canvas, #f9fafb);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
}

.hk-field.is-locked {
  background-color: var(--surface-subtle, #f4f4f5);
  border-style: dashed;
}

.hk-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}

.hk-label-group {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.hk-label {
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--ink-primary, #18181b);
  white-space: nowrap;
}

.hk-info-btn {
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-muted, #71717a);
  font-size: 0.64rem;
  font-weight: 700;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
}

.hk-info-btn:hover {
  border-color: var(--accent-primary, #0f766e);
  color: var(--accent-primary, #0f766e);
}

.hk-lock-pill {
  font-size: 0.62rem;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  background-color: #18181b;
  color: #ffffff;
  flex: none;
}

.hk-meta {
  font-size: 0.69rem;
  color: var(--ink-muted, #71717a);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hk-meta--strong {
  color: var(--accent-primary, #0f766e);
  font-weight: 700;
}

.hk-meta.is-rose {
  color: #be123c;
  font-weight: 600;
}

.hk-hint-pop {
  font-size: 0.72rem;
  line-height: 1.48;
  color: var(--ink-secondary, #52525b);
  background-color: var(--surface-card, #ffffff);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.9));
  border-left: 2px solid var(--accent-primary, #0f766e);
  border-radius: 6px;
  padding: 5px 8px;
}

.hk-na-note {
  font-size: 0.7rem;
  line-height: 1.42;
  color: var(--ink-muted, #71717a);
  background-color: var(--surface-subtle, #f4f4f5);
  border-radius: 5px;
  padding: 3px 7px;
}

/* Segmented Controls */
.hk-seg {
  display: flex;
  gap: 3px;
  padding: 3px;
  border-radius: 8px;
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.9));
  min-width: 0;
}

.hk-seg--grow {
  flex: 1 1 auto;
}

.hk-seg.is-dimmed {
  opacity: 0.52;
}

.hk-seg-btn {
  flex: 1 1 0;
  min-width: 0;
  min-height: 30px;
  padding: 3px 6px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-secondary, #52525b);
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hk-seg-btn:hover:not(:disabled) {
  color: var(--ink-primary, #18181b);
  background-color: rgba(255, 255, 255, 0.55);
}

.hk-seg-btn.is-active {
  background-color: var(--surface-card, #ffffff);
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.34));
  color: var(--accent-primary, #0f766e);
  box-shadow: 0 1px 2px rgba(24, 24, 27, 0.06);
}

.hk-seg-btn.is-permissive,
.hk-seg-btn.is-zero {
  border-color: rgba(190, 18, 60, 0.32);
  color: #be123c;
  background-color: var(--risk-bg, #fff1f2);
}

.hk-seg-btn:disabled {
  cursor: not-allowed;
  opacity: 0.58;
}

/* Compaction Switch + Threshold Row */
.hk-compact-row {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.hk-switch {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 4px 8px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.92));
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-secondary, #52525b);
  font-size: 0.71rem;
  font-weight: 700;
  flex: none;
}

.hk-switch.is-on {
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.34));
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
}

.hk-switch:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.hk-switch-track {
  width: 26px;
  height: 15px;
  border-radius: 999px;
  background-color: #d4d4d8;
  padding: 2px;
  display: inline-flex;
  align-items: center;
  transition: background-color 0.18s ease;
}

.hk-switch.is-on .hk-switch-track {
  background-color: var(--accent-primary, #0f766e);
}

.hk-switch-thumb {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background-color: #ffffff;
  transform: translateX(0);
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}

.hk-switch.is-on .hk-switch-thumb {
  transform: translateX(11px);
}

/* Max Steps Stepper + Slider */
.hk-stepper-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  min-width: 0;
}

.hk-step-btn {
  width: 30px;
  height: 30px;
  padding: 0;
  border-radius: 7px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-primary, #18181b);
  font-size: 0.9rem;
  font-weight: 700;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.hk-step-btn:hover:not(:disabled) {
  border-color: var(--accent-primary, #0f766e);
  color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
}

.hk-step-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.hk-range {
  flex: 1 1 auto;
  min-width: 0;
  height: 6px;
  accent-color: #0f766e;
  cursor: pointer;
}

.hk-range:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

/* Fault Injection Strip */
.hk-fault-row {
  padding-top: 10px;
  border-top: 1px dashed var(--border-strong, #d4d4d8);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.hk-fault-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
}

.hk-fault-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  min-width: 0;
}

.hk-fault-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.92));
  background-color: var(--surface-canvas, #f9fafb);
  color: var(--ink-secondary, #52525b);
  font-size: 0.76rem;
  font-weight: 600;
  white-space: nowrap;
}

.hk-fault-chip:hover:not(:disabled) {
  border-color: var(--border-strong, #d4d4d8);
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-primary, #18181b);
}

.hk-fault-chip.is-on {
  background-color: var(--risk-bg, #fff1f2);
  border-color: rgba(190, 18, 60, 0.38);
  color: #be123c;
}

.hk-fault-chip.is-inactive:not(.is-on) {
  opacity: 0.68;
}

.hk-fault-chip:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

.hk-fault-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #d4d4d8;
  flex: none;
}

.hk-fault-chip.is-on .hk-fault-dot {
  background-color: #be123c;
}

.hk-fault-code {
  font-size: 0.65rem;
  opacity: 0.76;
}

.hk-chip-lock {
  font-size: 0.6rem;
  padding: 0 4px;
  border-radius: 3px;
  background-color: #18181b;
  color: #ffffff;
}

/* Instant Recalculation Feedback Toast */
.hk-toast {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-top: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1.45;
  min-width: 0;
}

.hk-toast.is-teal {
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
}

.hk-toast.is-rose {
  background-color: var(--risk-bg, #fff1f2);
  color: #be123c;
}

.hk-toast.is-neutral {
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-primary, #18181b);
}

.hk-toast-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: currentColor;
  flex: none;
}

.hk-toast-text {
  flex: 1 1 auto;
  min-width: 0;
}

.hk-toast-close {
  border: none;
  background: transparent;
  color: currentColor;
  font-size: 0.95rem;
  line-height: 1;
  padding: 2px 6px;
  border-radius: 4px;
  opacity: 0.72;
  flex: none;
}

.hk-toast-close:hover {
  opacity: 1;
  background-color: rgba(24, 24, 27, 0.06);
}

/* Focus-visible polish */
.hk-root button:focus-visible,
.hk-root input:focus-visible {
  outline: 2px solid var(--accent-primary, #0f766e);
  outline-offset: 2px;
}

@media (max-width: 1120px) {
  .hk-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .hk-bar,
  .hk-body,
  .hk-toast {
    padding-left: 12px;
    padding-right: 12px;
  }

  .hk-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .hk-bar-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .hk-toggle-btn,
  .hk-reset-btn,
  .hk-seg-btn,
  .hk-switch,
  .hk-step-btn,
  .hk-fault-chip {
    min-height: 44px;
  }

  .hk-step-btn {
    width: 44px;
    height: 44px;
  }

  .hk-info-btn {
    width: 24px;
    height: 24px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hk-chevron,
  .hk-switch-track,
  .hk-switch-thumb {
    transition: none;
  }
}
</style>
