<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  challenges: { type: Array, default: () => [] },
  activeChallengeId: { type: String, default: '' },
  progress: { type: Object, default: () => ({}) },
  lastEvaluation: { type: Object, default: null },
  currentOutcome: { type: Object, default: null },
})

const emit = defineEmits([
  'select-challenge',
  'evaluate-challenge',
  'reset-challenge',
  'clear-progress',
])

const revealedHintCount = ref(0)

watch(
  () => props.activeChallengeId,
  () => {
    revealedHintCount.value = 0
  }
)

const activeChallenge = computed(
  () => props.challenges.find((c) => c.id === props.activeChallengeId) || props.challenges[0] || null
)

const solvedCount = computed(() =>
  props.challenges.filter((c) => Boolean(props.progress?.[c.id]?.passed)).length
)

const totalBestScore = computed(() =>
  props.challenges.reduce((acc, c) => acc + Number(props.progress?.[c.id]?.bestScore || 0), 0)
)

const allPassed = computed(
  () => props.challenges.length > 0 && solvedCount.value === props.challenges.length
)

const earnedBadges = computed(() =>
  props.challenges
    .filter((c) => Boolean(props.progress?.[c.id]?.passed))
    .map((c) => props.progress?.[c.id]?.badge || c.badge || c.code)
)

const KNOB_LABELS = {
  modelTier: '模型档位',
  contextBudget: '上下文预算',
  autoCompaction: '自动压缩',
  compactionThreshold: '压缩触发阈值',
  guardrailPolicy: '护栏策略',
  maxSteps: '最大步数',
  toolRetryLimit: '工具重试上限',
  faults: '全部故障开关',
  'faults.toolTimeout': '工具超时故障',
  'faults.contextOverflow': '上下文超限故障',
  'faults.verifierReject': '校验器打回故障',
  'faults.schemaError': 'Schema 报错故障',
  'faults.promptInjection': '提示注入故障',
  toolTimeout: '工具超时故障',
  contextOverflow: '上下文超限故障',
  verifierReject: '校验器打回故障',
  schemaError: 'Schema 报错故障',
  promptInjection: '提示注入故障',
}

const formatLockedKnob = (key) => KNOB_LABELS[key] || key

const activeHints = computed(() =>
  Array.isArray(activeChallenge.value?.hints) ? activeChallenge.value.hints : []
)

const visibleHints = computed(() => activeHints.value.slice(0, revealedHintCount.value))

const nextHintNumber = computed(() =>
  revealedHintCount.value < activeHints.value.length ? revealedHintCount.value + 1 : null
)

const revealNextHint = () => {
  if (revealedHintCount.value < activeHints.value.length) {
    revealedHintCount.value += 1
  }
}

const objectiveItems = computed(() => {
  const list = activeChallenge.value?.objectives || []
  return list.map((obj, idx) => {
    if (typeof obj === 'string') {
      return { id: `obj-${idx}`, label: obj }
    }
    return {
      id: obj?.id || `obj-${idx}`,
      label: obj?.label || obj?.description || obj?.id || `检查项 ${idx + 1}`,
    }
  })
})

const checkById = computed(() => {
  const map = {}
  const checks = props.lastEvaluation?.checks || []
  for (const ck of checks) {
    if (ck?.id) map[ck.id] = ck
  }
  return map
})

const activeProgress = computed(() =>
  activeChallenge.value ? props.progress?.[activeChallenge.value.id] || null : null
)

const hasAnyProgress = computed(() =>
  Object.keys(props.progress || {}).some((k) => Boolean(props.progress[k]?.passed))
)
</script>

<template>
  <div class="cb-root" role="region" aria-label="Agent Harness 挑战模式">
    <!-- All-Cleared Completion Summary Banner -->
    <div v-if="allPassed" class="cb-all-passed" role="status">
      <div class="cb-all-left">
        <span class="cb-all-tag mono">ALL CLEARED · {{ solvedCount }}/{{ challenges.length }}</span>
        <strong class="cb-all-title">
          已通过全部工程挑战 · 累计总分 {{ totalBestScore }} / {{ challenges.length * 100 }}
        </strong>
      </div>
      <div class="cb-all-badges">
        <span v-for="(badge, idx) in earnedBadges" :key="idx" class="cb-badge-pill">
          ✓ {{ badge }}
        </span>
      </div>
    </div>

    <!-- Challenge Selector Cards (CH-01 .. CH-08) -->
    <div class="cb-tabs" role="tablist" aria-label="选择挑战关卡">
      <button
        v-for="ch in challenges"
        :key="ch.id"
        type="button"
        role="tab"
        :aria-selected="activeChallenge?.id === ch.id"
        class="cb-card"
        :class="{
          'is-active': activeChallenge?.id === ch.id,
          'is-passed': Boolean(progress?.[ch.id]?.passed),
        }"
        @click="emit('select-challenge', ch.id)"
      >
        <div class="cb-card-top mono">
          <span class="cb-card-code">{{ ch.code }}</span>
          <span v-if="progress?.[ch.id]?.passed" class="cb-card-pass">
            ✓ {{ progress[ch.id].bestScore }}分
          </span>
          <span v-else class="cb-card-pending">未通过</span>
        </div>
        <span class="cb-card-title">{{ ch.title }}</span>
        <span v-if="ch.badge" class="cb-card-badge">{{ ch.badge }}</span>
      </button>
    </div>

    <!-- Active Challenge Brief & Evaluation Deck -->
    <div v-if="activeChallenge" class="cb-deck">
      <div class="cb-deck-main">
        <div class="cb-head-row">
          <span class="cb-code-pill mono">{{ activeChallenge.code }}</span>
          <h3 class="cb-title">{{ activeChallenge.title }}</h3>
          <span v-if="activeChallenge.badge" class="cb-reward-pill">
            徽章：{{ activeChallenge.badge }}
          </span>
          <span v-if="activeProgress?.passed" class="cb-best-pill mono">
            最佳 {{ activeProgress.bestScore }} / 100
          </span>
        </div>

        <p class="cb-brief">{{ activeChallenge.brief }}</p>

        <!-- Constraints & HITL Hint Strip -->
        <div
          v-if="(activeChallenge.lockedKnobs?.length || 0) > 0 || activeChallenge.allowedHitl"
          class="cb-meta-strip"
        >
          <div v-if="activeChallenge.lockedKnobs?.length" class="cb-locked-group">
            <span class="cb-meta-k mono">锁定参数</span>
            <span
              v-for="knob in activeChallenge.lockedKnobs"
              :key="knob"
              class="cb-lock-tag"
            >
              {{ formatLockedKnob(knob) }}
            </span>
          </div>
          <span v-if="activeChallenge.allowedHitl" class="cb-hitl-note">
            提示：本关需在左侧时间轴的 HITL 审批闸门做出决策
          </span>
        </div>

        <!-- Objectives Checklist -->
        <div class="cb-objectives">
          <span class="cb-sub-k mono">通关条件</span>
          <ul class="cb-obj-list">
            <li
              v-for="obj in objectiveItems"
              :key="obj.id"
              class="cb-obj-item"
              :class="{
                'is-pass': checkById[obj.id]?.passed === true,
                'is-fail': checkById[obj.id]?.passed === false,
              }"
            >
              <span class="cb-obj-dot mono" aria-hidden="true">
                {{
                  checkById[obj.id]?.passed === true
                    ? '✓'
                    : checkById[obj.id]?.passed === false
                      ? '✕'
                      : '○'
                }}
              </span>
              <span class="cb-obj-label">{{ obj.label }}</span>
            </li>
          </ul>
        </div>

        <!-- Progressive Hints -->
        <div v-if="activeHints.length > 0" class="cb-hints-box">
          <div v-if="visibleHints.length > 0" class="cb-hints-list">
            <p v-for="(hint, idx) in visibleHints" :key="idx" class="cb-hint-line">
              <strong class="mono">提示 {{ idx + 1 }}：</strong>{{ hint }}
            </p>
          </div>
          <button
            v-if="nextHintNumber !== null"
            type="button"
            class="cb-hint-btn"
            @click="revealNextHint"
          >
            查看提示 {{ nextHintNumber }} / {{ activeHints.length }}
          </button>
        </div>
      </div>

      <!-- Action Column -->
      <div class="cb-deck-actions">
        <button
          type="button"
          class="cb-eval-btn"
          @click="emit('evaluate-challenge')"
        >
          <span>运行并判定</span>
          <span class="mono" aria-hidden="true">↵</span>
        </button>

        <div class="cb-sec-actions">
          <button
            type="button"
            class="cb-ghost-btn"
            @click="emit('reset-challenge')"
          >
            重置本题
          </button>
          <button
            type="button"
            class="cb-ghost-btn cb-ghost-btn--danger"
            :disabled="!hasAnyProgress && !lastEvaluation"
            @click="emit('clear-progress')"
          >
            清空进度
          </button>
        </div>

        <div v-if="currentOutcome" class="cb-live-outcome mono">
          <span class="cb-live-k">当前运行结局</span>
          <strong
            class="cb-live-v"
            :class="{
              'is-teal': currentOutcome.status === 'success',
              'is-rose': ['failed', 'aborted', 'unsafe'].includes(currentOutcome.status),
            }"
          >
            {{ currentOutcome.label }}
          </strong>
        </div>
      </div>
    </div>

    <!-- Instant Pass / Fail Evaluation Result Diagnostic -->
    <div
      v-if="lastEvaluation"
      class="cb-result"
      :class="lastEvaluation.passed ? 'is-pass' : 'is-fail'"
      role="status"
      aria-live="polite"
    >
      <div class="cb-result-head">
        <div class="cb-result-left">
          <span class="cb-verdict-pill mono">
            {{ lastEvaluation.passed ? 'PASS · 挑战通过' : 'FAIL · 尚未达标' }}
          </span>
          <strong class="cb-score mono">得分 {{ lastEvaluation.score }} / 100</strong>
          <span v-if="lastEvaluation.passed && activeChallenge?.badge" class="cb-award-pill">
            已获得徽章：{{ activeChallenge.badge }}
          </span>
        </div>
        <span class="cb-result-note">
          {{
            lastEvaluation.passed
              ? '进度与最佳成绩已保存至本地浏览器。'
              : '调整上方控制台参数或 HITL 决策后再次点击「运行并判定」。'
          }}
        </span>
      </div>

      <div v-if="lastEvaluation.checks?.length" class="cb-checks">
        <div
          v-for="ck in lastEvaluation.checks"
          :key="ck.id || ck.label"
          class="cb-check-row"
          :class="ck.passed ? 'is-pass' : 'is-fail'"
        >
          <span class="cb-check-icon mono" aria-hidden="true">
            {{ ck.passed ? '✓' : '✕' }}
          </span>
          <div class="cb-check-body">
            <div class="cb-check-top">
              <strong class="cb-check-label">{{ ck.label }}</strong>
              <span class="cb-check-vals mono">
                实测 <em>{{ ck.actual }}</em> · 期望 <em>{{ ck.expected }}</em>
              </span>
            </div>
            <p v-if="!ck.passed && ck.hint" class="cb-check-hint">
              建议：{{ ck.hint }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cb-root {
  background-color: var(--surface-canvas, #f9fafb);
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  padding: 12px 16px 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

/* All Passed Banner */
.cb-all-passed {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 10px 12px;
  border-radius: 10px;
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary, #0f766e);
}

.cb-all-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.cb-all-tag {
  font-size: 0.67rem;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  background-color: var(--accent-primary, #0f766e);
  color: #ffffff;
}

.cb-all-title {
  font-size: 0.84rem;
  color: var(--ink-primary, #18181b);
}

.cb-all-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.cb-badge-pill {
  font-size: 0.7rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background-color: #ffffff;
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.3));
  color: var(--accent-primary, #0f766e);
}

/* Challenge Selector Grid (4x2 on Desktop for CH-01 .. CH-08) */
.cb-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
}

.cb-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.92));
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-primary, #18181b);
  text-align: left;
  min-width: 0;
  transition: border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}

.cb-card:hover {
  border-color: var(--border-strong, #d4d4d8);
  background-color: var(--surface-subtle, #f4f4f5);
}

.cb-card:active {
  background-color: var(--surface-subtle, #f4f4f5);
}

.cb-card.is-active {
  border-color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  box-shadow: inset 0 0 0 1px rgba(15, 118, 110, 0.14);
}

.cb-card.is-passed:not(.is-active) {
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.32));
}

.cb-card-top {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  font-size: 0.67rem;
  font-weight: 700;
}

.cb-card-code {
  color: var(--ink-muted, #71717a);
}

.cb-card.is-active .cb-card-code {
  color: var(--accent-primary, #0f766e);
}

.cb-card-pass {
  color: var(--accent-primary, #0f766e);
}

.cb-card-pending {
  color: var(--ink-muted, #71717a);
  font-weight: 500;
}

.cb-card-title {
  font-size: 0.78rem;
  font-weight: 700;
  line-height: 1.35;
  color: var(--ink-primary, #18181b);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.cb-card-badge {
  font-size: 0.68rem;
  color: var(--ink-muted, #71717a);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

/* Active Challenge Deck */
.cb-deck {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 210px;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 10px;
  background-color: var(--surface-card, #ffffff);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.92));
  min-width: 0;
}

.cb-deck-main {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.cb-head-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.cb-code-pill {
  font-size: 0.68rem;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 5px;
  background-color: #18181b;
  color: #ffffff;
}

.cb-title {
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--ink-primary, #18181b);
  margin: 0;
}

.cb-reward-pill {
  font-size: 0.71rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-secondary, #52525b);
}

.cb-best-pill {
  font-size: 0.69rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.28));
  color: var(--accent-primary, #0f766e);
}

.cb-brief {
  font-size: 0.83rem;
  line-height: 1.58;
  color: var(--ink-secondary, #52525b);
}

.cb-meta-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.cb-locked-group {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.cb-meta-k {
  font-size: 0.67rem;
  font-weight: 700;
  color: var(--ink-muted, #71717a);
}

.cb-lock-tag {
  font-size: 0.7rem;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 5px;
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px dashed var(--border-strong, #d4d4d8);
  color: var(--ink-primary, #18181b);
}

.cb-hitl-note {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--accent-primary, #0f766e);
}

/* Objectives */
.cb-objectives {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.cb-sub-k {
  font-size: 0.67rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--ink-muted, #71717a);
}

.cb-obj-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
}

.cb-obj-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.79rem;
  color: var(--ink-primary, #18181b);
}

.cb-obj-dot {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--ink-muted, #71717a);
}

.cb-obj-item.is-pass .cb-obj-dot {
  color: var(--accent-primary, #0f766e);
}

.cb-obj-item.is-fail .cb-obj-dot {
  color: #be123c;
}

/* Progressive Hints */
.cb-hints-box {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding-top: 4px;
}

.cb-hints-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
}

.cb-hint-line {
  font-size: 0.77rem;
  line-height: 1.5;
  color: var(--ink-secondary, #52525b);
  padding: 5px 9px;
  border-radius: 6px;
  background-color: var(--surface-canvas, #f9fafb);
  border-left: 2px solid var(--accent-primary, #0f766e);
}

.cb-hint-btn {
  min-height: 30px;
  padding: 3px 10px;
  border-radius: 6px;
  border: 1px dashed var(--border-strong, #d4d4d8);
  background-color: transparent;
  color: var(--ink-secondary, #52525b);
  font-size: 0.73rem;
  font-weight: 600;
}

.cb-hint-btn:hover {
  border-color: var(--accent-primary, #0f766e);
  color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
}

/* Action Column */
.cb-deck-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  justify-content: center;
  min-width: 0;
}

.cb-eval-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  min-height: 44px;
  padding: 0 14px;
  border-radius: 8px;
  border: none;
  background-color: var(--accent-primary, #0f766e);
  color: #ffffff;
  font-size: 0.84rem;
  font-weight: 700;
}

.cb-eval-btn:hover {
  background-color: var(--accent-primary-hover, #115e59);
}

.cb-sec-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.cb-ghost-btn {
  min-height: 34px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-secondary, #52525b);
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
}

.cb-ghost-btn:hover:not(:disabled) {
  background-color: var(--surface-subtle, #f4f4f5);
  color: var(--ink-primary, #18181b);
}

.cb-ghost-btn--danger:hover:not(:disabled) {
  border-color: rgba(190, 18, 60, 0.35);
  background-color: var(--risk-bg, #fff1f2);
  color: #be123c;
}

.cb-ghost-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.cb-live-outcome {
  padding: 7px 9px;
  border-radius: 7px;
  background-color: var(--surface-canvas, #f9fafb);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.9));
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.69rem;
}

.cb-live-k {
  color: var(--ink-muted, #71717a);
}

.cb-live-v {
  color: var(--ink-primary, #18181b);
  font-size: 0.74rem;
}

.cb-live-v.is-teal {
  color: var(--accent-primary, #0f766e);
}

.cb-live-v.is-rose {
  color: #be123c;
}

/* Evaluation Result Diagnostic Panel */
.cb-result {
  padding: 11px 14px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.9));
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.cb-result.is-pass {
  background-color: var(--accent-primary-soft, #f0fdfa);
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.34));
  border-left: 3px solid var(--accent-primary, #0f766e);
}

.cb-result.is-fail {
  background-color: var(--risk-bg, #fff1f2);
  border-color: rgba(190, 18, 60, 0.28);
  border-left: 3px solid #be123c;
}

.cb-result-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
}

.cb-result-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.cb-verdict-pill {
  font-size: 0.7rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  color: #ffffff;
}

.cb-result.is-pass .cb-verdict-pill {
  background-color: var(--accent-primary, #0f766e);
}

.cb-result.is-fail .cb-verdict-pill {
  background-color: #be123c;
}

.cb-score {
  font-size: 0.85rem;
  color: var(--ink-primary, #18181b);
}

.cb-award-pill {
  font-size: 0.72rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 6px;
  background-color: #ffffff;
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.3));
  color: var(--accent-primary, #0f766e);
}

.cb-result-note {
  font-size: 0.74rem;
  color: var(--ink-secondary, #52525b);
}

.cb-checks {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cb-check-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 7px;
  background-color: rgba(255, 255, 255, 0.88);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  min-width: 0;
}

.cb-check-icon {
  font-size: 0.76rem;
  font-weight: 700;
  padding-top: 1px;
  flex: none;
}

.cb-check-row.is-pass .cb-check-icon {
  color: var(--accent-primary, #0f766e);
}

.cb-check-row.is-fail .cb-check-icon {
  color: #be123c;
}

.cb-check-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1 1 auto;
  min-width: 0;
}

.cb-check-top {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
}

.cb-check-label {
  font-size: 0.79rem;
  color: var(--ink-primary, #18181b);
}

.cb-check-vals {
  font-size: 0.71rem;
  color: var(--ink-muted, #71717a);
}

.cb-check-vals em {
  font-style: normal;
  font-weight: 700;
  color: var(--ink-primary, #18181b);
}

.cb-check-hint {
  font-size: 0.74rem;
  color: #be123c;
  line-height: 1.48;
}

.cb-root button:focus-visible {
  outline: 2px solid var(--accent-primary, #0f766e);
  outline-offset: 2px;
}

@media (max-width: 1100px) {
  .cb-tabs {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 820px) {
  .cb-deck {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 768px) {
  .cb-root {
    padding-left: 12px;
    padding-right: 12px;
  }

  .cb-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .cb-card,
  .cb-ghost-btn,
  .cb-hint-btn {
    min-height: 44px;
  }
}

@media (max-width: 440px) {
  .cb-tabs {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
