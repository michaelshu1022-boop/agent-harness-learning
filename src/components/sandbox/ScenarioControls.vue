<script setup>
import { ref, computed } from 'vue'
import { formatTokens, formatCost } from '../../lib/playgroundEngine.js'

const props = defineProps({
  workbenchMode: { type: String, default: 'explore' }, // 'explore' | 'challenge'
  solvedChallengeCount: { type: Number, default: 0 },
  totalChallengeCount: { type: Number, default: 8 },
  hasBaseline: { type: Boolean, default: false },
  isDiffOpen: { type: Boolean, default: false },
  copyStatus: { type: String, default: 'idle' }, // 'idle' | 'copied' | 'error'
  downloadStatus: { type: String, default: 'idle' }, // 'idle' | 'downloaded' | 'error'
  scenarios: { type: Array, default: () => [] },
  scenarioId: { type: String, required: true },
  promptInput: { type: String, default: '' },
  isPromptModified: { type: Boolean, default: false },
  outcome: { type: Object, default: null },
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
})

const emit = defineEmits([
  'update:workbenchMode',
  'capture-baseline',
  'toggle-diff',
  'copy-summary',
  'download-summary',
  'select-scenario',
  'select-custom',
  'update:promptInput',
  'run-prompt',
])

const promptInputRef = ref(null)

const isChallengeMode = computed(() => props.workbenchMode === 'challenge')

const outcomeToneClass = computed(() => {
  const st = props.outcome?.status || 'success'
  if (st === 'failed' || st === 'aborted' || st === 'unsafe') return 'is-rose'
  if (st === 'awaiting_approval') return 'is-slate'
  return 'is-teal'
})

const outcomeStatusLabel = computed(() => props.outcome?.label || '验证通过')

const formatDuration = (ms) => {
  const n = Number(ms) || 0
  if (n >= 1000) return `${(n / 1000).toFixed(2)}s`
  return `${Math.round(n)}ms`
}

const handleSelectCustom = () => {
  if (isChallengeMode.value) return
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

defineExpose({
  focusPrompt: () => promptInputRef.value?.focus(),
})
</script>

<template>
  <div class="sc-root">
    <!-- Row 0: Workbench Mode Switcher + Baseline Diff Actions -->
    <div class="sc-mode-bar">
      <div class="sc-mode-switch" role="tablist" aria-label="选择工作台模式">
        <button
          type="button"
          role="tab"
          :aria-selected="workbenchMode === 'explore'"
          class="sc-mode-btn"
          :class="{ 'is-active': workbenchMode === 'explore' }"
          @click="emit('update:workbenchMode', 'explore')"
        >
          自由探索
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="workbenchMode === 'challenge'"
          class="sc-mode-btn"
          :class="{ 'is-active': workbenchMode === 'challenge' }"
          @click="emit('update:workbenchMode', 'challenge')"
        >
          <span>挑战模式</span>
          <span
            class="sc-solved-pill mono"
            :class="{ 'is-complete': totalChallengeCount > 0 && solvedChallengeCount >= totalChallengeCount }"
          >
            {{ solvedChallengeCount }}/{{ totalChallengeCount }}
          </span>
        </button>
      </div>

      <div class="sc-baseline-actions">
        <button
          type="button"
          class="sc-base-btn"
          :class="{ 'has-base': hasBaseline }"
          title="将当前运行的 Trace 存为基线，以便修改参数后对比差异"
          @click="emit('capture-baseline')"
        >
          <span class="sc-base-dot" aria-hidden="true"></span>
          <span>{{ hasBaseline ? '更新基线' : '设为基线' }}</span>
        </button>
        <button
          type="button"
          class="sc-diff-btn"
          :class="{ 'is-active': isDiffOpen }"
          :aria-pressed="isDiffOpen"
          title="对比当前运行与基线差异（快捷键 C；若尚未设置基线将自动取当前场景默认配置作为基线）"
          @click="emit('toggle-diff')"
        >
          <span>对比基线</span>
          <kbd class="sc-kbd mono">C</kbd>
        </button>

        <span class="sc-action-sep" aria-hidden="true"></span>

        <button
          type="button"
          class="sc-export-btn"
          :class="{
            'is-done': copyStatus === 'copied',
            'is-error': copyStatus === 'error',
          }"
          title="复制当前运行的确定性 Markdown 摘要到剪贴板"
          @click="emit('copy-summary')"
        >
          <span>
            {{
              copyStatus === 'copied'
                ? '已复制 ✓'
                : copyStatus === 'error'
                  ? '复制失败'
                  : '复制摘要'
            }}
          </span>
        </button>
        <button
          type="button"
          class="sc-export-btn"
          :class="{
            'is-done': downloadStatus === 'downloaded',
            'is-error': downloadStatus === 'error',
          }"
          title="下载当前运行的 Markdown 摘要文件 (.md)"
          @click="emit('download-summary')"
        >
          <span>
            {{
              downloadStatus === 'downloaded'
                ? '已下载 ✓'
                : downloadStatus === 'error'
                  ? '下载失败'
                  : '下载摘要'
            }}
          </span>
        </button>
      </div>
    </div>

    <!-- Row 1: Scenario Segmented Selector + Single Source of Truth Telemetry + Outcome Badge -->
    <div class="sc-top-bar">
      <div class="sc-scenarios" role="tablist" aria-label="选择演练场景">
        <button
          v-for="sc in scenarios"
          :key="sc.id"
          type="button"
          role="tab"
          :aria-selected="scenarioId === sc.id"
          :disabled="isChallengeMode && scenarioId !== sc.id"
          class="sc-tab"
          :class="{ 'is-active': scenarioId === sc.id }"
          :title="isChallengeMode && scenarioId !== sc.id ? '挑战模式已绑定当前关卡场景，切换至自由探索可自由选择场景' : (sc.summary || sc.title)"
          @click="emit('select-scenario', sc.id)"
        >
          <span class="sc-tab-code mono">{{ sc.code }}</span>
          <span class="sc-tab-label">{{ sc.shortTitle || sc.title }}</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="scenarioId === 'custom'"
          :disabled="isChallengeMode"
          class="sc-tab sc-tab--custom"
          :class="{ 'is-active': scenarioId === 'custom' }"
          :title="isChallengeMode ? '切换至自由探索模式即可输入自定义指令' : '输入任意自定义指令测试 Harness'"
          @click="handleSelectCustom"
        >
          <span class="sc-tab-code mono">USER</span>
          <span class="sc-tab-label">自定义</span>
        </button>
      </div>

      <!-- Single Source of Truth Telemetry + Outcome Badge -->
      <div class="sc-telemetry mono" aria-label="执行遥测与运行结局">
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

        <div
          v-if="outcome"
          class="sc-outcome-badge"
          :class="outcomeToneClass"
          :title="outcome.reason || outcome.label"
        >
          <span class="sc-outcome-dot" aria-hidden="true"></span>
          <span class="sc-outcome-label">{{ outcomeStatusLabel }}</span>
        </div>
      </div>
    </div>

    <!-- Row 2: Compact Inline Prompt Bar -->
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
          :readonly="isChallengeMode"
          :placeholder="isChallengeMode ? '挑战模式已锁定任务指令' : '输入任意任务指令，按 Enter 运行...'"
          @input="handlePromptInput"
          @keydown="handlePromptKeydown"
        />
        <span v-if="isChallengeMode" class="sc-lock-pill mono">
          挑战锁定
        </span>
        <span v-else-if="isPromptModified && scenarioId !== 'custom'" class="sc-edited-pill mono">
          已编辑
        </span>
        <button type="submit" class="sc-run-btn">
          <span>{{ isChallengeMode ? '重放' : '运行' }}</span>
          <span class="mono" aria-hidden="true">↵</span>
        </button>
      </form>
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

/* Row 0: Mode Switcher + Baseline Controls */
.sc-mode-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 10px 16px;
  background-color: var(--surface-canvas, #f9fafb);
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  border-radius: 15px 15px 0 0;
  min-width: 0;
}

.sc-mode-switch {
  display: inline-flex;
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.92));
}

.sc-mode-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 4px 12px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--ink-secondary, #52525b);
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
}

.sc-mode-btn:hover {
  color: var(--ink-primary, #18181b);
}

.sc-mode-btn.is-active {
  background-color: var(--surface-card, #ffffff);
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.3));
  color: var(--accent-primary, #0f766e);
  box-shadow: 0 1px 2px rgba(24, 24, 27, 0.06);
}

.sc-solved-pill {
  font-size: 0.67rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-secondary, #52525b);
}

.sc-mode-btn.is-active .sc-solved-pill {
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
}

.sc-solved-pill.is-complete {
  background-color: var(--accent-primary, #0f766e) !important;
  color: #ffffff !important;
}

.sc-baseline-actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.sc-base-btn,
.sc-diff-btn,
.sc-export-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-primary, #18181b);
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.sc-base-btn:hover,
.sc-diff-btn:hover,
.sc-export-btn:hover {
  background-color: var(--surface-subtle, #f4f4f5);
}

.sc-action-sep {
  width: 1px;
  height: 18px;
  background-color: var(--border-strong, #d4d4d8);
  margin: 0 2px;
  flex: none;
}

.sc-export-btn {
  color: var(--ink-secondary, #52525b);
}

.sc-export-btn:hover {
  color: var(--ink-primary, #18181b);
}

.sc-export-btn.is-done {
  background-color: var(--accent-primary-soft, #f0fdfa);
  border-color: var(--accent-primary, #0f766e);
  color: var(--accent-primary, #0f766e);
}

.sc-export-btn.is-error {
  background-color: var(--risk-bg, #fff1f2);
  border-color: rgba(190, 18, 60, 0.36);
  color: #be123c;
}

.sc-base-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #d4d4d8;
}

.sc-base-btn.has-base .sc-base-dot {
  background-color: var(--accent-primary, #0f766e);
}

.sc-base-btn.has-base {
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.32));
}

.sc-diff-btn.is-active {
  background-color: var(--accent-primary, #0f766e);
  border-color: var(--accent-primary, #0f766e);
  color: #ffffff;
}

.sc-kbd {
  font-size: 0.64rem;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px solid var(--border-strong, #d4d4d8);
  color: var(--ink-muted, #71717a);
}

.sc-diff-btn.is-active .sc-kbd {
  background-color: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.34);
  color: #ffffff;
}

/* Row 1: Scenarios + Telemetry */
.sc-top-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  padding: 11px 16px;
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

.sc-tab:hover:not(:disabled) {
  border-color: var(--border-strong, #d4d4d8);
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-primary, #18181b);
}

.sc-tab:disabled {
  opacity: 0.44;
  cursor: not-allowed;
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

/* Telemetry Strip & Outcome Badge */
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
  padding: 4px 8px;
  border-radius: 7px;
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px solid transparent;
  font-size: 0.72rem;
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
  font-size: 0.68rem;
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

.sc-outcome-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  font-family: var(--font-sans);
  font-size: 0.74rem;
  font-weight: 700;
  white-space: nowrap;
  border: 1px solid transparent;
}

.sc-outcome-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: currentColor;
  flex: none;
}

.sc-outcome-badge.is-teal {
  background-color: var(--accent-primary-soft, #f0fdfa);
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.34));
  color: var(--accent-primary, #0f766e);
}

.sc-outcome-badge.is-slate {
  background-color: var(--surface-subtle, #f4f4f5);
  border-color: var(--border-strong, #d4d4d8);
  color: #3f3f46;
}

.sc-outcome-badge.is-rose {
  background-color: var(--risk-bg, #fff1f2);
  border-color: rgba(190, 18, 60, 0.36);
  color: #be123c;
}

/* Row 2: Inline Prompt Bar */
.sc-command-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 9px 16px;
  background-color: var(--surface-card, #ffffff);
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
  background-color: var(--surface-canvas, #f9fafb);
  transition: border-color 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease;
}

.sc-prompt-form:focus-within {
  background-color: var(--surface-card, #ffffff);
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

.sc-edited-pill,
.sc-lock-pill {
  font-size: 0.67rem;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  white-space: nowrap;
  flex: none;
}

.sc-edited-pill {
  color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.24));
}

.sc-lock-pill {
  color: var(--ink-secondary, #52525b);
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px solid var(--border-strong, #d4d4d8);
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

.sc-root button:focus-visible {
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

@media (max-width: 768px) {
  .sc-mode-bar,
  .sc-top-bar,
  .sc-command-bar {
    padding-left: 12px;
    padding-right: 12px;
  }

  .sc-mode-switch {
    width: 100%;
  }

  .sc-mode-btn {
    flex: 1 1 0;
    justify-content: center;
    min-height: 44px;
  }

  .sc-baseline-actions {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .sc-base-btn,
  .sc-diff-btn {
    justify-content: center;
    min-height: 44px;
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
}
</style>
