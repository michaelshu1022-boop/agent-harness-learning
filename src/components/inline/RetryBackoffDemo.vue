<script setup>
import { ref, computed } from 'vue'

const retryLimit = ref(2) // 0 | 1 | 2 | 3
const baseDelayMs = ref(500) // 200 | 500 | 1000
const failureCount = ref(2) // 1 | 2 | 3

const RETRY_OPTIONS = [0, 1, 2, 3]
const DELAY_OPTIONS = [200, 500, 1000]
const FAILURE_OPTIONS = [1, 2, 3]

const FAIL_EXEC_MS = 400
const OK_EXEC_MS = 180

const formatMs = (ms) => {
  if (ms >= 1000) {
    const sec = ms / 1000
    return Number.isInteger(sec) ? `${sec}s` : `${sec.toFixed(2).replace(/0$/, '')}s`
  }
  return `${ms}ms`
}

const trace = computed(() => {
  const maxAttempts = retryLimit.value + 1
  const recovered = retryLimit.value >= failureCount.value
  const totalAttempts = recovered ? failureCount.value + 1 : maxAttempts

  const nodes = []
  let cumulativeWaitMs = 0
  let totalExecMs = 0

  for (let i = 1; i <= totalAttempts; i++) {
    const isSuccess = recovered && i === totalAttempts
    const execMs = isSuccess ? OK_EXEC_MS : FAIL_EXEC_MS
    totalExecMs += execMs

    nodes.push({
      key: `attempt-${i}`,
      kind: 'attempt',
      index: i,
      label: `Attempt #${i}`,
      status: isSuccess ? '200 OK' : 'ETIMEDOUT',
      durationMs: execMs,
      tone: isSuccess ? 'teal' : 'rose',
    })

    // Add exponential backoff wait only if another retry follows
    if (!isSuccess && i < totalAttempts) {
      const waitMs = baseDelayMs.value * Math.pow(2, i - 1)
      cumulativeWaitMs += waitMs
      nodes.push({
        key: `wait-${i}`,
        kind: 'wait',
        retryNum: i,
        label: `Wait ${formatMs(waitMs)}`,
        formula: `${baseDelayMs.value} × 2^${i - 1}`,
        durationMs: waitMs,
      })
    }
  }

  const totalLatencyMs = totalExecMs + cumulativeWaitMs
  const execSharePct = totalLatencyMs > 0 ? Math.round((totalExecMs / totalLatencyMs) * 100) : 0
  const waitSharePct = 100 - execSharePct

  return {
    recovered,
    totalAttempts,
    retriesUsed: totalAttempts - 1,
    cumulativeWaitMs,
    totalExecMs,
    totalLatencyMs,
    execSharePct,
    waitSharePct,
    nodes,
  }
})
</script>

<template>
  <figure class="inline-lab retry-lab" aria-label="交互实验：工具超时重试上限与指数退避耗时模拟">
    <div class="lab-head">
      <div>
        <span class="editorial-kicker mono">INLINE LAB · TOOL FAULT RECOVERY &amp; EXPONENTIAL BACKOFF</span>
        <h4 class="lab-title">调节重试上限、退避基数与故障次数：观察何时自愈、何时重试耗尽</h4>
      </div>
      <span
        class="outcome-pill mono"
        :class="trace.recovered ? 'is-teal' : 'is-rose'"
      >
        {{ trace.recovered ? '成功自愈 · RECOVERED' : '重试耗尽 · RETRY_EXHAUSTED' }}
      </span>
    </div>

    <!-- 3-Knob Studio Control Row -->
    <div class="knob-grid">
      <div class="knob-box">
        <span class="knob-kicker mono">重试上限 · toolRetryLimit</span>
        <div class="seg-row" role="radiogroup" aria-label="选择工具重试上限">
          <button
            v-for="opt in RETRY_OPTIONS"
            :key="opt"
            type="button"
            role="radio"
            :aria-checked="retryLimit === opt"
            class="seg-pill mono"
            :class="{ 'is-active': retryLimit === opt }"
            @click="retryLimit = opt"
          >
            {{ opt }} 次
          </button>
        </div>
      </div>

      <div class="knob-box">
        <span class="knob-kicker mono">退避基数 · baseDelayMs</span>
        <div class="seg-row" role="radiogroup" aria-label="选择指数退避基数">
          <button
            v-for="ms in DELAY_OPTIONS"
            :key="ms"
            type="button"
            role="radio"
            :aria-checked="baseDelayMs === ms"
            class="seg-pill mono"
            :class="{ 'is-active': baseDelayMs === ms }"
            @click="baseDelayMs = ms"
          >
            {{ ms }}ms
          </button>
        </div>
      </div>

      <div class="knob-box">
        <span class="knob-kicker mono">连续超时故障 · FAULT BURST</span>
        <div class="seg-row" role="radiogroup" aria-label="选择连续超时次数">
          <button
            v-for="fc in FAILURE_OPTIONS"
            :key="fc"
            type="button"
            role="radio"
            :aria-checked="failureCount === fc"
            class="seg-pill mono"
            :class="{
              'is-active': failureCount === fc,
              'is-rose': failureCount === fc && !trace.recovered,
            }"
            @click="failureCount = fc"
          >
            {{ fc }} 次故障
          </button>
        </div>
      </div>
    </div>

    <!-- Step-by-Step Backoff Timeline -->
    <div class="timeline-stage">
      <div class="timeline-track" role="list" aria-label="重试与指数退避时间线">
        <template v-for="(node, idx) in trace.nodes" :key="node.key">
          <div
            v-if="node.kind === 'attempt'"
            role="listitem"
            class="tl-attempt"
            :class="node.tone === 'teal' ? 'is-teal' : 'is-rose'"
          >
            <span class="tl-attempt-title mono">{{ node.label }}</span>
            <span class="tl-attempt-status mono">{{ node.status }}</span>
            <span class="tl-attempt-ms mono">{{ node.durationMs }}ms</span>
          </div>

          <div
            v-else
            role="listitem"
            class="tl-wait"
            :title="`指数退避公式：${node.formula} = ${node.durationMs}ms`"
          >
            <span class="tl-arrow" aria-hidden="true">→</span>
            <div class="tl-wait-chip">
              <span class="tl-wait-main mono">{{ node.label }}</span>
              <span class="tl-wait-formula mono">{{ node.formula }}</span>
            </div>
            <span class="tl-arrow" aria-hidden="true">→</span>
          </div>

          <span
            v-if="idx === trace.nodes.length - 1 && !trace.recovered"
            class="tl-abort mono"
          >
            × 放弃任务
          </span>
        </template>
      </div>

      <!-- Proportional Latency Bar -->
      <div class="latency-bar-wrap">
        <div class="latency-bar-labels mono">
          <span>调用耗时 {{ formatMs(trace.totalExecMs) }} ({{ trace.execSharePct }}%)</span>
          <span>累计退避等待 {{ formatMs(trace.cumulativeWaitMs) }} ({{ trace.waitSharePct }}%)</span>
        </div>
        <div class="latency-bar">
          <span class="lseg lseg--exec" :style="{ width: `${trace.execSharePct}%` }" />
          <span
            class="lseg"
            :class="trace.recovered ? 'lseg--wait-teal' : 'lseg--wait-rose'"
            :style="{ width: `${trace.waitSharePct}%` }"
          />
        </div>
      </div>
    </div>

    <!-- Exact Telemetry KPI Strip -->
    <div class="kpi-row">
      <div class="kpi-cell">
        <span class="kpi-label mono">总尝试 / 实际重试</span>
        <strong class="kpi-val mono">{{ trace.totalAttempts }} 次 / {{ trace.retriesUsed }} 次</strong>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label mono">累计退避等待</span>
        <strong class="kpi-val mono">{{ formatMs(trace.cumulativeWaitMs) }}</strong>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label mono">单步总耗时</span>
        <strong class="kpi-val mono">{{ formatMs(trace.totalLatencyMs) }}</strong>
      </div>
    </div>

    <!-- Diagnostic Caption -->
    <figcaption
      class="retry-verdict"
      :class="trace.recovered ? 'is-teal' : 'is-rose'"
      aria-live="polite"
    >
      <template v-if="trace.recovered">
        <strong>成功自愈（toolRetryLimit {{ retryLimit }} ≥ 连续故障 {{ failureCount }}）：</strong>
        第 {{ trace.totalAttempts }} 次调用恢复正常并回填有效 <code>tool_result</code>，主循环无需中断。总耗时
        <strong class="mono">{{ formatMs(trace.totalLatencyMs) }}</strong>（其中退避等待占
        <strong class="mono">{{ formatMs(trace.cumulativeWaitMs) }}</strong>），指数退避
        <code>base × 2^(n-1)</code> 既躲开了下游瞬时抖动，又避免了密集重试风暴。
      </template>
      <template v-else>
        <strong>重试耗尽 · 任务失败（toolRetryLimit {{ retryLimit }} &lt; 连续故障 {{ failureCount }}）：</strong>
        执行完 {{ trace.totalAttempts }} 次尝试后仍全部 <code>ETIMEDOUT</code>，Harness
        拒绝无限死循环，直接写入 <code>RETRY_EXHAUSTED</code> 终止或上抛错误。若要自愈，请将重试上限调至
        <strong class="mono">≥ {{ failureCount }} 次</strong>，同时留意退避基数放大后的端到端延迟预算。
      </template>
    </figcaption>
  </figure>
</template>

<style scoped>
.retry-lab {
  margin: 22px 0 0;
  padding: 20px 22px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  min-width: 0;
  max-width: 100%;
}

.lab-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px 14px;
  margin-bottom: 14px;
}

.lab-title {
  font-family: var(--font-display);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin: 4px 0 0;
}

.outcome-pill {
  font-size: 0.72rem;
  font-weight: 700;
  padding: 4px 11px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
}

.outcome-pill.is-teal {
  color: #ffffff;
  background-color: var(--accent-primary);
}

.outcome-pill.is-rose {
  color: #ffffff;
  background-color: #be123c;
}

.knob-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px 14px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 14px;
}

.knob-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.knob-kicker {
  font-size: 0.67rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--ink-muted);
}

.seg-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.seg-pill {
  flex: 1 1 auto;
  min-height: 44px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-secondary);
  font-size: 0.76rem;
  font-weight: 700;
}

.seg-pill:hover {
  border-color: var(--ink-primary);
  color: var(--ink-primary);
}

.seg-pill.is-active {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.seg-pill.is-rose.is-active {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
}

/* Timeline */
.timeline-stage {
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 12px;
}

.timeline-track {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 6px;
  margin-bottom: 14px;
}

.tl-attempt {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 102px;
  padding: 8px 11px;
  border-radius: 8px;
  background-color: var(--surface-card);
  border: 1px solid var(--border-strong);
  border-left: 3px solid var(--accent-primary);
}

.tl-attempt.is-teal {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
  border-left-color: var(--accent-primary);
}

.tl-attempt.is-rose {
  background-color: var(--risk-bg);
  border-color: var(--risk-border);
  border-left-color: #be123c;
}

.tl-attempt-title {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.tl-attempt-status {
  font-size: 0.69rem;
  font-weight: 700;
}

.tl-attempt.is-teal .tl-attempt-status {
  color: var(--accent-primary);
}

.tl-attempt.is-rose .tl-attempt-status {
  color: var(--risk-ink);
}

.tl-attempt-ms {
  font-size: 0.66rem;
  color: var(--ink-muted);
}

.tl-wait {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tl-arrow {
  font-family: var(--font-mono);
  font-size: 0.8rem;
  color: var(--ink-muted);
}

.tl-wait-chip {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 5px 9px;
  border-radius: 6px;
  background-color: var(--surface-subtle);
  border: 1px dashed var(--border-strong);
}

.tl-wait-main {
  font-size: 0.71rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.tl-wait-formula {
  font-size: 0.63rem;
  color: var(--ink-muted);
}

.tl-abort {
  font-size: 0.73rem;
  font-weight: 700;
  color: #ffffff;
  background-color: #be123c;
  padding: 6px 10px;
  border-radius: 6px;
}

/* Latency distribution bar */
.latency-bar-wrap {
  padding-top: 10px;
  border-top: 1px solid var(--border-subtle);
}

.latency-bar-labels {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px;
  font-size: 0.7rem;
  color: var(--ink-muted);
  margin-bottom: 6px;
}

.latency-bar {
  display: flex;
  height: 12px;
  width: 100%;
  border-radius: 999px;
  overflow: hidden;
  background-color: #e4e4e7;
}

.lseg {
  height: 100%;
  transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.lseg--exec {
  background-color: #18181b;
}

.lseg--wait-teal {
  background-color: #0f766e;
}

.lseg--wait-rose {
  background-color: #be123c;
}

/* KPI Row */
.kpi-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}

.kpi-cell {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
}

.kpi-label {
  font-size: 0.67rem;
  color: var(--ink-muted);
}

.kpi-val {
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.retry-verdict {
  padding: 13px 16px;
  border-radius: var(--radius-sm);
  border-left: 3px solid var(--accent-primary);
  background-color: var(--accent-primary-soft);
  font-size: 0.84rem;
  line-height: 1.68;
  color: var(--ink-secondary);
}

.retry-verdict.is-rose {
  border-left-color: #be123c;
  background-color: var(--risk-bg);
}

.retry-verdict strong {
  color: var(--ink-primary);
}

.retry-verdict.is-rose strong {
  color: var(--risk-ink);
}

.retry-verdict code {
  font-family: var(--font-mono);
  font-size: 0.78rem;
  padding: 1px 5px;
  border-radius: 4px;
  background-color: rgba(255, 255, 255, 0.82);
  color: var(--ink-primary);
}

@media (max-width: 820px) {
  .knob-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .retry-lab {
    padding: 16px 14px;
  }

  .kpi-row {
    grid-template-columns: 1fr;
  }

  .tl-attempt {
    min-width: 0;
    flex: 1 1 110px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lseg {
    transition: none;
  }
}
</style>
