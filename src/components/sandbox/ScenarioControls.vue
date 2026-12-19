<script setup>
import { ref, computed } from 'vue'
import { formatTokens, formatCost } from '../../lib/playgroundEngine.js'

const props = defineProps({
  scenarios: { type: Array, default: () => [] },
  scenarioId: { type: String, required: true },
  promptInput: { type: String, default: '' },
  isPromptModified: { type: Boolean, default: false },
  config: { type: Object, required: true },
  telemetry: {
    type: Object,
    default: () => ({
      modelCalls: 0,
      toolCalls: 0,
      contextUsed: 0,
      contextBudget: 32000,
      contextPct: 0,
      totalDurationMs: 0,
      costUsd: 0,
      isContextAlert: false,
      compactedSaved: 0,
    }),
  },
  modelTiers: { type: Array, default: () => [] },
  contextBudgets: { type: Array, default: () => [] },
  guardrailPolicies: { type: Array, default: () => [] },
  faultOptions: { type: Array, default: () => [] },
  isConfigCustomized: { type: Boolean, default: false },
})

const emit = defineEmits([
  'select-scenario',
  'select-custom',
  'update:promptInput',
  'run-prompt',
  'update-config',
  'toggle-fault',
  'reset-config',
])

const isDrawerOpen = ref(false)
const promptInputRef = ref(null)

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

const formatBudgetShort = (budget) => {
  const n = Number(budget) || 0
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)
}

const formatDuration = (ms) => {
  const n = Number(ms) || 0
  if (n >= 1000) return `${(n / 1000).toFixed(2)}s`
  return `${Math.round(n)}ms`
}

const configSummaryLabel = computed(() => {
  const tierLabel = currentTier.value?.zhLabel || currentTier.value?.label || '均衡档'
  const budgetLabel = formatBudgetShort(props.config?.contextBudget || 32000)
  const policyLabel = currentPolicy.value?.zhLabel || currentPolicy.value?.label || '均衡护栏'
  const compactNote = props.config?.autoCompaction === false ? ' · 压缩关' : ''
  return `${tierLabel} · ${budgetLabel} · ${policyLabel}${compactNote}`
})

const handleSelectCustom = () => {
  emit('select-custom')
  requestAnimationFrame(() => {
    promptInputRef.value?.focus()
  })
}

const handlePromptInput = (e) => {
  emit('update:promptInput', e.target.value)
}

const handlePromptKeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    emit('run-prompt')
  }
}

const toggleDrawer = () => {
  isDrawerOpen.value = !isDrawerOpen.value
}

defineExpose({
  focusPrompt: () => promptInputRef.value?.focus(),
})
</script>

<template>
  <div class="sc-root">
    <!-- Row 1: Scenario Segmented Selector + Single Source of Truth Telemetry -->
    <div class="sc-top-bar">
      <div class="sc-scenarios" role="tablist" aria-label="选择演练场景">
        <button
          v-for="sc in scenarios"
          :key="sc.id"
          type="button"
          role="tab"
          :aria-selected="scenarioId === sc.id"
          class="sc-tab"
          :class="{ 'is-active': scenarioId === sc.id }"
          :title="sc.summary || sc.title"
          @click="emit('select-scenario', sc.id)"
        >
          <span class="sc-tab-code mono">{{ sc.code }}</span>
          <span class="sc-tab-label">{{ sc.shortTitle || sc.title }}</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="scenarioId === 'custom'"
          class="sc-tab sc-tab--custom"
          :class="{ 'is-active': scenarioId === 'custom' }"
          @click="handleSelectCustom"
        >
          <span class="sc-tab-code mono">USER</span>
          <span class="sc-tab-label">自定义</span>
        </button>
      </div>

      <!-- Single Source of Truth Workbench Telemetry (Never Duplicated Elsewhere) -->
      <div class="sc-telemetry mono" aria-label="执行遥测汇总">
        <div class="sc-metric">
          <span class="sc-metric-k">Model</span>
          <strong class="sc-metric-v">{{ telemetry.modelCalls }}</strong>
        </div>
        <div class="sc-metric">
          <span class="sc-metric-k">Tools</span>
          <strong class="sc-metric-v">{{ telemetry.toolCalls }}</strong>
        </div>
        <div class="sc-metric sc-metric--ctx" :class="{ 'is-alert': telemetry.isContextAlert }">
          <span class="sc-metric-k">Ctx</span>
          <strong class="sc-metric-v">
            {{ formatTokens(telemetry.contextUsed) }}/{{ formatTokens(telemetry.contextBudget) }}
          </strong>
          <span class="sc-metric-pct">{{ telemetry.contextPct }}%</span>
        </div>
        <div class="sc-metric">
          <span class="sc-metric-k">Dur</span>
          <strong class="sc-metric-v">{{ formatDuration(telemetry.totalDurationMs) }}</strong>
        </div>
        <div class="sc-metric">
          <span class="sc-metric-k">Cost</span>
          <strong class="sc-metric-v">{{ formatCost(telemetry.costUsd) }}</strong>
        </div>
      </div>
    </div>

    <!-- Row 2: Compact Inline Prompt Bar + Collapsible Harness Settings Trigger -->
    <div class="sc-command-bar">
      <form class="sc-prompt-form" @submit.prevent="emit('run-prompt')">
        <span class="sc-prompt-prefix mono" aria-hidden="true">PROMPT</span>
        <label for="wb-prompt-input" class="sr-only">输入或修改 Agent 任务指令</label>
        <input
          id="wb-prompt-input"
          ref="promptInputRef"
          type="text"
          class="sc-prompt-input"
          :value="promptInput"
          placeholder="输入任意任务指令，按 Enter 运行..."
          @input="handlePromptInput"
          @keydown="handlePromptKeydown"
        />
        <span v-if="isPromptModified && scenarioId !== 'custom'" class="sc-edited-pill mono">
          已编辑
        </span>
        <button type="submit" class="sc-run-btn">
          <span>运行</span>
          <span class="mono" aria-hidden="true">↵</span>
        </button>
      </form>

      <button
        type="button"
        class="sc-settings-trigger"
        :class="{
          'is-open': isDrawerOpen,
          'has-faults': activeFaultCount > 0,
        }"
        :aria-expanded="isDrawerOpen"
        aria-controls="wb-harness-drawer"
        @click="toggleDrawer"
      >
        <span class="sc-trigger-label">Harness 设置</span>
        <span class="sc-trigger-summary mono">{{ configSummaryLabel }}</span>
        <span v-if="activeFaultCount > 0" class="sc-fault-badge mono">
          {{ activeFaultCount }} 故障
        </span>
        <svg
          class="sc-chevron"
          :class="{ 'is-open': isDrawerOpen }"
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

    <!-- Collapsible Settings Drawer (Collapsed by default) -->
    <div v-if="isDrawerOpen" id="wb-harness-drawer" class="sc-drawer" role="region" aria-label="Harness 运行参数设置">
      <div class="sc-drawer-grid">
        <!-- 1. Model Tier -->
        <div class="sc-field">
          <div class="sc-field-head">
            <span class="sc-field-label">模型档位</span>
            <span v-if="currentTier" class="sc-field-meta mono">
              {{ currentTier.code }} · TTFT {{ currentTier.ttftMs }}ms
            </span>
          </div>
          <div class="sc-seg-group" role="radiogroup" aria-label="选择模型档位">
            <button
              v-for="tier in modelTiers"
              :key="tier.id"
              type="button"
              role="radio"
              :aria-checked="config.modelTier === tier.id"
              class="sc-seg-btn"
              :class="{ 'is-active': config.modelTier === tier.id }"
              :title="tier.description"
              @click="emit('update-config', { key: 'modelTier', value: tier.id })"
            >
              {{ tier.zhLabel || tier.label }}
            </button>
          </div>
        </div>

        <!-- 2. Context Budget & Auto-Compaction -->
        <div class="sc-field">
          <div class="sc-field-head">
            <span class="sc-field-label">上下文预算 &amp; 自动压缩</span>
            <span class="sc-field-meta mono">{{ formatTokens(config.contextBudget) }}</span>
          </div>
          <div class="sc-budget-row">
            <div class="sc-seg-group sc-seg-group--compact" role="radiogroup" aria-label="选择上下文预算">
              <button
                v-for="b in contextBudgets"
                :key="b"
                type="button"
                role="radio"
                :aria-checked="config.contextBudget === b"
                class="sc-seg-btn mono"
                :class="{ 'is-active': config.contextBudget === b }"
                @click="emit('update-config', { key: 'contextBudget', value: b })"
              >
                {{ formatBudgetShort(b) }}
              </button>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="Boolean(config.autoCompaction)"
              class="sc-switch"
              :class="{ 'is-on': Boolean(config.autoCompaction) }"
              @click="emit('update-config', { key: 'autoCompaction', value: !config.autoCompaction })"
            >
              <span class="sc-switch-track" aria-hidden="true">
                <span class="sc-switch-thumb"></span>
              </span>
              <span class="sc-switch-text">
                自动压缩 <strong class="mono">{{ config.autoCompaction ? 'ON' : 'OFF' }}</strong>
              </span>
            </button>
          </div>
        </div>

        <!-- 3. Guardrail Policy -->
        <div class="sc-field">
          <div class="sc-field-head">
            <span class="sc-field-label">护栏策略</span>
            <span class="sc-field-meta mono">{{ (config.guardrailPolicy || 'balanced').toUpperCase() }}</span>
          </div>
          <div class="sc-seg-group" role="radiogroup" aria-label="选择护栏策略">
            <button
              v-for="policy in guardrailPolicies"
              :key="policy.id"
              type="button"
              role="radio"
              :aria-checked="config.guardrailPolicy === policy.id"
              class="sc-seg-btn"
              :class="{
                'is-active': config.guardrailPolicy === policy.id,
                'is-strict': policy.id === 'strict' && config.guardrailPolicy === policy.id,
              }"
              :title="policy.description"
              @click="emit('update-config', { key: 'guardrailPolicy', value: policy.id })"
            >
              {{ policy.zhLabel || policy.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- Row B: Fault Injection Toggles -->
      <div class="sc-fault-row">
        <div class="sc-fault-head">
          <span class="sc-field-label">故障注入</span>
          <span class="sc-field-meta" :class="{ 'is-rose': activeFaultCount > 0 }">
            {{ activeFaultCount > 0 ? `已注入 ${activeFaultCount} 项异常，Trace 已实时重算` : '勾选以模拟真实运行故障与自愈闭环' }}
          </span>
          <button
            v-if="isConfigCustomized"
            type="button"
            class="sc-reset-link"
            @click="emit('reset-config')"
          >
            恢复默认配置
          </button>
        </div>

        <div class="sc-fault-chips" role="group" aria-label="故障注入开关">
          <button
            v-for="fault in faultOptions"
            :key="fault.id"
            type="button"
            :aria-pressed="Boolean(config.faults?.[fault.id])"
            class="sc-fault-chip"
            :class="{ 'is-on': Boolean(config.faults?.[fault.id]) }"
            :title="fault.description"
            @click="emit('toggle-fault', fault.id)"
          >
            <span class="sc-fault-dot" aria-hidden="true"></span>
            <span class="sc-fault-name">{{ fault.label }}</span>
            <span class="sc-fault-code mono">{{ fault.code }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sc-root {
  background-color: var(--surface-card, #ffffff);
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  border-radius: 15px 15px 0 0;
  min-width: 0;
}

/* Row 1: Scenarios + Telemetry */
.sc-top-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  min-width: 0;
}

.sc-scenarios {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.sc-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 5px 11px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-canvas, #f9fafb);
  color: var(--ink-secondary, #52525b);
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.25;
  white-space: nowrap;
}

.sc-tab:hover {
  border-color: var(--border-strong, #d4d4d8);
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-primary, #18181b);
}

.sc-tab.is-active {
  background-color: var(--accent-primary-soft, #f0fdfa);
  border-color: var(--accent-primary, #0f766e);
  color: var(--accent-primary, #0f766e);
  box-shadow: inset 0 0 0 1px rgba(15, 118, 110, 0.12);
}

.sc-tab-code {
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  opacity: 0.72;
}

.sc-tab.is-active .sc-tab-code {
  opacity: 1;
}

.sc-tab--custom {
  border-style: dashed;
}

.sc-tab--custom.is-active {
  border-style: solid;
}

/* Single Source of Truth Telemetry Strip */
.sc-telemetry {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.sc-metric {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 7px;
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px solid transparent;
  font-size: 0.73rem;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}

.sc-metric-k {
  color: var(--ink-muted, #71717a);
  font-weight: 500;
}

.sc-metric-v {
  color: var(--ink-primary, #18181b);
  font-weight: 700;
}

.sc-metric-pct {
  color: var(--accent-primary, #0f766e);
  font-size: 0.69rem;
  font-weight: 700;
}

.sc-metric--ctx.is-alert {
  background-color: var(--risk-bg, #fff1f2);
  border-color: var(--risk-border, rgba(190, 18, 60, 0.24));
}

.sc-metric--ctx.is-alert .sc-metric-v,
.sc-metric--ctx.is-alert .sc-metric-pct {
  color: #be123c;
}

/* Row 2: Inline Prompt Bar + Settings Trigger */
.sc-command-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  background-color: var(--surface-canvas, #f9fafb);
  min-width: 0;
}

.sc-prompt-form {
  flex: 1 1 380px;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 4px 4px 4px 11px;
  border-radius: 9px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.sc-prompt-form:focus-within {
  border-color: var(--accent-primary, #0f766e);
  box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.1);
}

.sc-prompt-prefix {
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  padding: 2px 6px;
  border-radius: 5px;
  flex: none;
}

.sc-prompt-input {
  flex: 1 1 auto;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--ink-primary, #18181b);
  font-family: var(--font-sans);
  font-size: 0.85rem;
  line-height: 1.4;
  padding: 6px 2px;
  outline: none;
}

.sc-prompt-input::placeholder {
  color: var(--ink-muted, #71717a);
}

.sc-edited-pill {
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.24));
  padding: 2px 7px;
  border-radius: 999px;
  white-space: nowrap;
  flex: none;
}

.sc-run-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 34px;
  padding: 0 13px;
  border: none;
  border-radius: 7px;
  background-color: var(--accent-primary, #0f766e);
  color: #ffffff;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  flex: none;
}

.sc-run-btn:hover {
  background-color: var(--accent-primary-hover, #115e59);
}

/* Collapsible Harness Settings Trigger */
.sc-settings-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-primary, #18181b);
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  max-width: 100%;
  min-width: 0;
}

.sc-settings-trigger:hover {
  background-color: var(--surface-subtle, #f4f4f5);
}

.sc-settings-trigger.is-open {
  border-color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
}

.sc-settings-trigger.has-faults:not(.is-open) {
  border-color: rgba(190, 18, 60, 0.35);
}

.sc-trigger-label {
  flex: none;
}

.sc-trigger-summary {
  font-size: 0.72rem;
  font-weight: 500;
  color: var(--ink-secondary, #52525b);
  overflow: hidden;
  text-overflow: ellipsis;
}

.sc-settings-trigger.is-open .sc-trigger-summary {
  color: var(--accent-primary, #0f766e);
}

.sc-fault-badge {
  font-size: 0.68rem;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  background-color: var(--risk-bg, #fff1f2);
  color: #be123c;
  border: 1px solid var(--risk-border, rgba(190, 18, 60, 0.24));
  flex: none;
}

.sc-chevron {
  flex: none;
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.sc-chevron.is-open {
  transform: rotate(180deg);
}

/* Collapsible Drawer */
.sc-drawer {
  padding: 14px 16px 16px;
  background-color: var(--surface-canvas, #f9fafb);
  border-top: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.sc-drawer-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  min-width: 0;
}

.sc-field {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}

.sc-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.sc-field-label {
  font-size: 0.76rem;
  font-weight: 700;
  color: var(--ink-primary, #18181b);
}

.sc-field-meta {
  font-size: 0.7rem;
  color: var(--ink-muted, #71717a);
}

.sc-field-meta.is-rose {
  color: #be123c;
  font-weight: 600;
}

.sc-seg-group {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 8px;
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
}

.sc-seg-group--compact {
  flex: 1 1 auto;
}

.sc-seg-btn {
  flex: 1 1 0;
  min-height: 32px;
  padding: 4px 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-secondary, #52525b);
  font-size: 0.76rem;
  font-weight: 600;
  white-space: nowrap;
}

.sc-seg-btn:hover {
  color: var(--ink-primary, #18181b);
}

.sc-seg-btn.is-active {
  background-color: var(--surface-card, #ffffff);
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.3));
  color: var(--accent-primary, #0f766e);
  box-shadow: 0 1px 2px rgba(24, 24, 27, 0.06);
}

.sc-seg-btn.is-strict {
  border-color: rgba(190, 18, 60, 0.28);
  color: #be123c;
}

.sc-budget-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.sc-switch {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 38px;
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-secondary, #52525b);
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
}

.sc-switch.is-on {
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.3));
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
}

.sc-switch-track {
  width: 28px;
  height: 16px;
  border-radius: 999px;
  background-color: #d4d4d8;
  padding: 2px;
  display: inline-flex;
  align-items: center;
  transition: background-color 0.18s ease;
}

.sc-switch.is-on .sc-switch-track {
  background-color: var(--accent-primary, #0f766e);
}

.sc-switch-thumb {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background-color: #ffffff;
  transform: translateX(0);
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}

.sc-switch.is-on .sc-switch-thumb {
  transform: translateX(12px);
}

/* Fault Injection Row */
.sc-fault-row {
  padding-top: 12px;
  border-top: 1px dashed var(--border-strong, #d4d4d8);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sc-fault-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.sc-reset-link {
  margin-left: auto;
  border: none;
  background: transparent;
  padding: 2px 6px;
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--accent-primary, #0f766e);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.sc-fault-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.sc-fault-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding: 5px 11px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-secondary, #52525b);
  font-size: 0.77rem;
  font-weight: 600;
}

.sc-fault-chip:hover {
  border-color: var(--border-strong, #d4d4d8);
  color: var(--ink-primary, #18181b);
}

.sc-fault-chip.is-on {
  background-color: var(--risk-bg, #fff1f2);
  border-color: rgba(190, 18, 60, 0.36);
  color: #be123c;
}

.sc-fault-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #d4d4d8;
  flex: none;
}

.sc-fault-chip.is-on .sc-fault-dot {
  background-color: #be123c;
}

.sc-fault-code {
  font-size: 0.66rem;
  opacity: 0.74;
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

@media (max-width: 1024px) {
  .sc-drawer-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .sc-top-bar,
  .sc-command-bar,
  .sc-drawer {
    padding-left: 12px;
    padding-right: 12px;
  }

  .sc-tab {
    min-height: 44px;
    padding: 6px 10px;
    font-size: 0.78rem;
  }

  .sc-prompt-form {
    flex-basis: 100%;
    min-height: 46px;
  }

  .sc-run-btn {
    min-height: 38px;
  }

  .sc-settings-trigger {
    width: 100%;
    min-height: 44px;
    justify-content: space-between;
  }

  .sc-seg-btn,
  .sc-switch,
  .sc-fault-chip {
    min-height: 44px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sc-chevron,
  .sc-switch-track,
  .sc-switch-thumb {
    transition: none;
  }
}
</style>
