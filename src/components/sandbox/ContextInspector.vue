<script setup>
import { ref, reactive, computed, watch } from 'vue'
import ModelCallAnatomy from '../anatomy/ModelCallAnatomy.vue'
import { ANATOMY_PARTS } from '../../data/playgroundScenarios.js'
import { formatTokens } from '../../lib/playgroundEngine.js'

const props = defineProps({
  step: { type: Object, default: null },
  config: { type: Object, required: true },
  viewMode: { type: String, default: 'structured' }, // 'structured' | 'anatomy'
  selectedPart: { type: String, default: 'hopper' },
  isPlaying: { type: Boolean, default: false },
  hitlDecision: { type: String, default: 'pending' },
  outcome: { type: Object, default: null },
})

const emit = defineEmits(['update:viewMode', 'select-part'])

// Per-step user accordion overrides (layerId -> boolean)
const layerOverrides = reactive({})
const showReasoning = ref(true)

watch(
  () => props.step?.id,
  () => {
    Object.keys(layerOverrides).forEach((k) => {
      delete layerOverrides[k]
    })
    showReasoning.value = true
  }
)

const isAlertStep = computed(() => {
  const s = props.step
  if (!s) return false
  return Boolean(
    s.faultTriggered ||
      s.requiresApproval ||
      s.guardrailState === 'blocked' ||
      s.guardrailState === 'awaiting' ||
      s.guardrailState === 'rejected' ||
      s.status === 'danger' ||
      s.status === 'blocked' ||
      s.status === 'fault' ||
      s.status === 'rejected' ||
      s.status === 'failed' ||
      s.status === 'aborted' ||
      s.status === 'unsafe' ||
      (Array.isArray(s.events) && s.events.some((ev) => ev?.severity === 'error' || ev?.severity === 'danger'))
  )
})

const stepNumberLabel = computed(() => {
  const idx = Number(props.step?.index ?? 0) + 1
  return `STEP ${String(idx).padStart(2, '0')}`
})

const turnLabel = computed(() => {
  const t = Number(props.step?.turn ?? 0)
  return t > 0 ? `TURN ${String(t).padStart(2, '0')}` : 'INIT'
})

const narrationText = computed(() => {
  const s = props.step
  if (!s) return '选择左侧任意执行步骤以检视完整的上下文分层快照与模型决策。'
  return s.narration || s.summary || s.title
})

// Context Metrics
const contextUsed = computed(() => Number(props.step?.tokens?.contextUsed ?? props.step?.contextTokens ?? 0))
const contextBudget = computed(() =>
  Math.max(1, Number(props.step?.tokens?.contextBudget ?? props.step?.contextBudget ?? props.config?.contextBudget ?? 32000))
)
const contextPct = computed(() => {
  if (props.step?.contextPct !== undefined) return Number(props.step.contextPct)
  return Math.round((contextUsed.value / contextBudget.value) * 100)
})
const cachedPrefixTokens = computed(() => {
  const cp = props.step?.tokens?.cachedPrefix
  if (cp !== undefined && cp !== null) return Number(cp)
  if ((props.step?.turn ?? 0) >= 1) {
    return Number(props.step?.tokens?.system ?? 0) + Number(props.step?.tokens?.tools ?? 0)
  }
  return 0
})
const isContextHigh = computed(
  () => contextPct.value >= 85 || props.step?.faultTriggered === 'contextOverflow'
)

// Context Layers (Native contract + graceful fallback)
const resolvedLayers = computed(() => {
  const s = props.step
  if (!s) return []
  if (Array.isArray(s.contextLayers) && s.contextLayers.length > 0) {
    return s.contextLayers
  }
  // Graceful fallback if legacy engine shape is present
  const fallback = []
  const sysTok = Number(s.tokens?.system ?? 1680)
  const toolTok = Number(s.tokens?.tools ?? 2140)
  fallback.push({
    id: 'sys-fallback',
    layer: 'system',
    title: 'System Prompt & Harness 约束',
    content: 'You are an autonomous Agent Harness worker. Propose minimal safe tool calls; never bypass policy gates.',
    tokens: sysTok,
    delta: s.index === 0 ? 'added' : 'unchanged',
  })
  fallback.push({
    id: 'tools-fallback',
    layer: 'tools',
    title: 'Registered Tool Schemas (JSON)',
    content: (s.payloads?.hopper?.data?.registered_tools || []).join('\n') || 'read_file, edit_file, run_shell, web_search, spawn_subagent',
    tokens: toolTok,
    delta: s.index === 0 ? 'added' : 'unchanged',
  })
  const msgs = s.payloads?.context?.data?.messages || []
  msgs.forEach((m, i) => {
    if (m.role === 'system' && i === 0) return
    fallback.push({
      id: `msg-fallback-${i}`,
      layer: m.role === 'tool' ? 'tool_result' : m.role === 'system' ? 'summary' : m.role,
      title: m.role === 'user' ? 'User Prompt' : m.role === 'assistant' ? 'Assistant Turn' : m.role === 'tool' ? 'Tool Result' : 'Compaction Summary',
      content: m.preview || '',
      tokens: Number(m.tokens || 0),
      delta: i === msgs.length - 1 ? 'added' : 'unchanged',
    })
  })
  return fallback
})

const isLayerDefaultExpanded = (layer) => {
  const d = String(layer?.delta || 'unchanged').toLowerCase()
  return d === 'added' || d === 'compacted' || d === 'offloaded' || d === 'removed'
}

const isLayerExpanded = (layer, idx) => {
  const key = layer?.id || `layer-${idx}`
  if (key in layerOverrides) return layerOverrides[key]
  return isLayerDefaultExpanded(layer)
}

const toggleLayer = (layer, idx) => {
  const key = layer?.id || `layer-${idx}`
  layerOverrides[key] = !isLayerExpanded(layer, idx)
}

const expandAllLayers = () => {
  resolvedLayers.value.forEach((l, idx) => {
    layerOverrides[l?.id || `layer-${idx}`] = true
  })
}

const collapseUnchangedLayers = () => {
  resolvedLayers.value.forEach((l, idx) => {
    const key = l?.id || `layer-${idx}`
    layerOverrides[key] = isLayerDefaultExpanded(l)
  })
}

const LAYER_META = {
  system: { badge: 'SYSTEM', cls: 'role--system' },
  tools: { badge: 'TOOLS', cls: 'role--tools' },
  memory: { badge: 'MEMORY', cls: 'role--memory' },
  user: { badge: 'USER', cls: 'role--user' },
  assistant: { badge: 'ASSISTANT', cls: 'role--assistant' },
  tool_call: { badge: 'TOOL_CALL', cls: 'role--tool' },
  tool_result: { badge: 'TOOL_RESULT', cls: 'role--tool' },
  summary: { badge: 'SUMMARY', cls: 'role--summary' },
}

const getLayerMeta = (layerType) =>
  LAYER_META[String(layerType || 'system').toLowerCase()] || {
    badge: String(layerType || 'LAYER').toUpperCase(),
    cls: 'role--system',
  }

const deltaMeta = (delta) => {
  const d = String(delta || 'unchanged').toLowerCase()
  if (d === 'added') return { label: '+ 新增', cls: 'delta--added' }
  if (d === 'compacted') return { label: '已压缩', cls: 'delta--compacted' }
  if (d === 'offloaded') return { label: '已卸载', cls: 'delta--offloaded' }
  if (d === 'removed') return { label: '已移除', cls: 'delta--removed' }
  return { label: '保留', cls: 'delta--unchanged' }
}

// Model Output (Native contract + graceful fallback)
const resolvedModelOutput = computed(() => {
  const s = props.step
  if (!s) return null
  if (s.modelOutput) return s.modelOutput
  // Graceful fallback for model steps when using legacy engine output
  if (s.actor === 'model') {
    const latest = s.payloads?.core?.data?.latest_call
    const toolCalls = s.payloads?.router?.data?.tool_calls || []
    return {
      text: s.logEntry?.body || latest?.preview || s.summary,
      reasoningText:
        (s.tokens?.reasoningThisCall ?? 0) > 0
          ? `内部思考耗时 ${s.ttftMs || 0}ms，消耗 ${formatTokens(s.tokens?.reasoningThisCall)} reasoning tokens。`
          : null,
      toolCalls: latest?.stop_reason === 'tool_use' ? toolCalls : [],
      stopReason: latest?.stop_reason || 'end_turn',
    }
  }
  return null
})

// Events (Native contract + graceful synthesis for banner chips)
const resolvedEvents = computed(() => {
  const s = props.step
  if (!s) return []
  if (Array.isArray(s.events) && s.events.length > 0) {
    return s.events
  }
  const list = []
  if (s.compacting) {
    list.push({
      type: 'COMPACTION',
      severity: 'warning',
      label: '自动压缩已触发',
      detail: `已累计节省 ${formatTokens(s.compactedSavedTokens || 0)} tokens，保持上下文水位安全。`,
    })
  }
  if (s.faultTriggered) {
    list.push({
      type: String(s.faultTriggered).toUpperCase(),
      severity: s.faultTriggered === 'promptInjection' && s.status !== 'unsafe' ? 'warning' : 'error',
      label: `故障注入生效：${s.stageLabel || s.faultTriggered}`,
      detail: s.summary,
    })
  }
  if (s.requiresApproval) {
    list.push({
      type: 'HITL_GATE',
      severity: props.hitlDecision === 'pending' ? 'error' : 'info',
      label: props.hitlDecision === 'pending' ? '等待人工审批决策' : `审批已分叉 (${props.hitlDecision})`,
      detail: s.approvalPrompt?.reason || '高危命令已拦截，请在左侧选择批准、拒绝或修改参数分叉。',
    })
  }
  return list
})

const eventSeverityClass = (sev) => {
  const s = String(sev || 'info').toLowerCase()
  if (s === 'error' || s === 'danger' || s === 'critical') return 'ev--error'
  if (s === 'success' || s === 'pass') return 'ev--success'
  if (s === 'warning' || s === 'warn') return 'ev--warn'
  return 'ev--info'
}

// Anatomy Selected Part Payload (only shown in anatomy view mode)
const activePartMeta = computed(
  () => ANATOMY_PARTS.find((p) => p.id === props.selectedPart) || ANATOMY_PARTS[0]
)

const activePartPayload = computed(() => {
  const s = props.step
  if (!s || !s.payloads) return null
  return s.payloads[props.selectedPart] || null
})

// Safe JSON Highlighter
const escapeHtml = (str) =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

const highlightJson = (data) => {
  let raw = ''
  try {
    raw = typeof data === 'string' ? data : JSON.stringify(data ?? {}, null, 2)
  } catch {
    raw = String(data)
  }
  const escaped = escapeHtml(raw)
  return escaped.replace(
    /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
    (match) => {
      if (match.startsWith('"')) {
        if (match.endsWith(':')) return `<span class="jk">${match}</span>`
        return `<span class="js">${match}</span>`
      }
      if (match === 'true' || match === 'false') return `<span class="jb">${match}</span>`
      if (match === 'null') return `<span class="jn">${match}</span>`
      return `<span class="jnum">${match}</span>`
    }
  )
}
</script>

<template>
  <div class="ci-root">
    <!-- Top Mode Switcher Bar (Abstraction Level Toggle) -->
    <div class="ci-header">
      <div class="ci-mode-switch" role="tablist" aria-label="检视抽象层级切换">
        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'structured'"
          class="ci-mode-btn"
          :class="{ 'is-active': viewMode === 'structured' }"
          @click="emit('update:viewMode', 'structured')"
        >
          结构视图（默认）
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'anatomy'"
          class="ci-mode-btn"
          :class="{ 'is-active': viewMode === 'anatomy' }"
          @click="emit('update:viewMode', 'anatomy')"
        >
          等轴测机械装置
        </button>
      </div>

      <div v-if="step" class="ci-step-meta mono">
        <span>{{ stepNumberLabel }}</span>
        <span aria-hidden="true">·</span>
        <span>{{ turnLabel }}</span>
        <span aria-hidden="true">·</span>
        <span class="ci-stage-code" :class="{ 'is-alert': isAlertStep }">
          {{ step.stageCode || 'STAGE' }}
        </span>
      </div>
    </div>

    <!-- Always-Visible Reader Narration Banner -->
    <div v-if="step" class="ci-narration" :class="{ 'is-alert': isAlertStep }">
      <div class="ci-narration-top">
        <span class="ci-narration-kicker mono">
          {{ isAlertStep ? 'RUNTIME ALERT · 当前状态解说' : 'STEP NARRATION · 这一步发生了什么' }}
        </span>
        <div v-if="resolvedEvents.length" class="ci-event-chips">
          <span
            v-for="(ev, idx) in resolvedEvents"
            :key="idx"
            class="ci-chip mono"
            :class="eventSeverityClass(ev.severity)"
          >
            {{ ev.label || ev.type }}
          </span>
        </div>
      </div>
      <p class="ci-narration-text">{{ narrationText }}</p>
    </div>

    <!-- MODE 1: STRUCTURED VIEW (DEFAULT) -->
    <div v-if="viewMode === 'structured' && step" class="ci-body">
      <!-- Section 1: Context Window Layered Payload -->
      <section class="ci-section" aria-label="上下文窗口分层快照">
        <div class="ci-sec-head">
          <div class="ci-sec-title-row">
            <span class="ci-sec-num mono">01</span>
            <h3 class="ci-sec-title">Context Window 分层快照</h3>
            <span class="ci-ctx-pill mono" :class="{ 'is-alert': isContextHigh }">
              {{ formatTokens(contextUsed) }} / {{ formatTokens(contextBudget) }} ({{ contextPct }}%)
            </span>
            <span v-if="cachedPrefixTokens > 0" class="ci-cache-pill mono">
              Prefix Cache · {{ formatTokens(cachedPrefixTokens) }}
            </span>
          </div>
          <div class="ci-layer-tools">
            <button type="button" class="ci-text-btn" @click="expandAllLayers">展开全部</button>
            <span class="ci-tool-sep" aria-hidden="true">/</span>
            <button type="button" class="ci-text-btn" @click="collapseUnchangedLayers">仅看变更</button>
          </div>
        </div>

        <!-- Mini Utilization Bar + Delta Legend -->
        <div class="ci-ctx-meter">
          <div
            class="ci-meter-track"
            role="progressbar"
            :aria-valuenow="Math.min(100, contextPct)"
            :aria-valuetext="`上下文水位 ${contextPct}%`"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div
              class="ci-meter-fill"
              :class="{ 'is-alert': isContextHigh }"
              :style="{ width: `${Math.min(100, Math.max(2, contextPct))}%` }"
            ></div>
          </div>
          <div class="ci-delta-legend mono">
            <span class="ci-leg ci-leg--added"><i></i>新增</span>
            <span class="ci-leg ci-leg--compacted"><i></i>已压缩 / 卸载</span>
            <span class="ci-leg ci-leg--removed"><i></i>已移除</span>
          </div>
        </div>

        <!-- Stacked Context Layers -->
        <div class="ci-layers">
          <div
            v-for="(layer, idx) in resolvedLayers"
            :key="layer.id || idx"
            class="ci-layer"
            :class="[
              `is-delta-${layer.delta || 'unchanged'}`,
              { 'is-expanded': isLayerExpanded(layer, idx) },
            ]"
          >
            <button
              type="button"
              class="ci-layer-trigger"
              :aria-expanded="isLayerExpanded(layer, idx)"
              @click="toggleLayer(layer, idx)"
            >
              <span class="ci-role-tag mono" :class="getLayerMeta(layer.layer).cls">
                {{ getLayerMeta(layer.layer).badge }}
              </span>
              <span class="ci-layer-title">{{ layer.title }}</span>
              <span
                v-if="layer.delta && layer.delta !== 'unchanged'"
                class="ci-delta-tag mono"
                :class="deltaMeta(layer.delta).cls"
              >
                {{ deltaMeta(layer.delta).label }}
              </span>
              <span class="ci-layer-tok mono">{{ formatTokens(layer.tokens) }}</span>
              <svg
                class="ci-layer-chev"
                :class="{ 'is-open': isLayerExpanded(layer, idx) }"
                width="13"
                height="13"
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

            <div v-if="isLayerExpanded(layer, idx)" class="ci-layer-body">
              <pre class="ci-layer-content">{{ layer.content }}</pre>
              <div v-if="layer.meta" class="ci-layer-meta mono">
                <span v-if="typeof layer.meta === 'string'">{{ layer.meta }}</span>
                <template v-else>
                  <span v-for="(val, key) in layer.meta" :key="key" class="ci-meta-kv">
                    {{ key }}: <strong>{{ val }}</strong>
                  </span>
                </template>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Section 2: Model Output & Decision -->
      <section class="ci-section" aria-label="模型产出与决策">
        <div class="ci-sec-head">
          <div class="ci-sec-title-row">
            <span class="ci-sec-num mono">02</span>
            <h3 class="ci-sec-title">
              {{ resolvedModelOutput ? 'Model Output & Decision · 模型产出' : 'Stage Execution Output · 阶段执行结果' }}
            </h3>
            <span
              v-if="resolvedModelOutput?.stopReason"
              class="ci-stop-pill mono"
              :class="{
                'is-alert': String(resolvedModelOutput.stopReason).includes('block') || String(resolvedModelOutput.stopReason).includes('error'),
              }"
            >
              stop_reason: {{ resolvedModelOutput.stopReason }}
            </span>
          </div>
        </div>

        <!-- When step has structured modelOutput -->
        <div v-if="resolvedModelOutput" class="ci-output-stack">
          <!-- Collapsible Reasoning Snippet -->
          <div v-if="resolvedModelOutput.reasoningText" class="ci-reasoning-box">
            <button
              type="button"
              class="ci-reasoning-toggle"
              :aria-expanded="showReasoning"
              @click="showReasoning = !showReasoning"
            >
              <span class="mono ci-reasoning-kicker">REASONING · 内部思考链</span>
              <span class="mono ci-reasoning-tok">
                {{ formatTokens(step.tokens?.reasoning ?? step.tokens?.reasoningThisCall ?? 0) }} tok
              </span>
              <span class="mono">{{ showReasoning ? '收起' : '展开' }}</span>
            </button>
            <p v-if="showReasoning" class="ci-reasoning-text">
              {{ resolvedModelOutput.reasoningText }}
            </p>
          </div>

          <!-- Assistant Text Output -->
          <div v-if="resolvedModelOutput.text" class="ci-assistant-text">
            {{ resolvedModelOutput.text }}
          </div>

          <!-- Structured Tool Calls -->
          <div v-if="resolvedModelOutput.toolCalls?.length" class="ci-toolcalls">
            <div
              v-for="(tc, idx) in resolvedModelOutput.toolCalls"
              :key="tc.id || idx"
              class="ci-tc-card"
            >
              <div class="ci-tc-head mono">
                <span class="ci-tc-badge">TOOL_CALL</span>
                <strong class="ci-tc-name">{{ tc.name }}</strong>
                <span v-if="tc.id" class="ci-tc-id">{{ tc.id }}</span>
              </div>
              <pre class="ci-json-pre mono" v-html="highlightJson(tc.arguments ?? tc.input ?? {})"></pre>
            </div>
          </div>
        </div>

        <!-- Fallback for non-model steps (Tool / Harness / Guardrail / Verifier) -->
        <div v-else class="ci-stage-fallback">
          <p class="ci-fallback-summary">
            {{ step.logEntry?.body || step.summary }}
          </p>
          <pre
            v-if="step.logEntry?.codeSnippet"
            class="ci-json-pre mono"
            v-html="highlightJson(step.logEntry.codeSnippet)"
          ></pre>
        </div>
      </section>

      <!-- Section 3: Structured Events (when present) -->
      <section v-if="resolvedEvents.length" class="ci-section" aria-label="Harness 运行时事件">
        <div class="ci-sec-head">
          <div class="ci-sec-title-row">
            <span class="ci-sec-num mono">03</span>
            <h3 class="ci-sec-title">Harness Events · 护栏与自愈事件</h3>
          </div>
        </div>
        <div class="ci-events-list">
          <div
            v-for="(ev, idx) in resolvedEvents"
            :key="idx"
            class="ci-event-item"
            :class="eventSeverityClass(ev.severity)"
          >
            <div class="ci-event-top">
              <span class="ci-event-type mono">{{ ev.type || 'EVENT' }}</span>
              <strong class="ci-event-label">{{ ev.label }}</strong>
            </div>
            <p v-if="ev.detail" class="ci-event-detail">{{ ev.detail }}</p>
          </div>
        </div>
      </section>
    </div>

    <!-- MODE 2: MECHANICAL ANATOMY VIEW (Optional Toggle) -->
    <div v-else-if="viewMode === 'anatomy' && step" class="ci-anatomy-wrap">
      <ModelCallAnatomy
        :step="step"
        :config="config"
        :selected-part="selectedPart"
        :is-playing="isPlaying"
        @select-part="emit('select-part', $event)"
      />

      <!-- Selected Anatomy Part Payload Only (No duplicated telemetry or part tabs) -->
      <div v-if="activePartPayload" class="ci-anatomy-payload">
        <div class="ci-ap-head">
          <span class="ci-ap-code mono">{{ activePartMeta?.code || 'PART' }}</span>
          <strong class="ci-ap-title">{{ activePartPayload.title || activePartMeta?.name }}</strong>
          <span v-if="activePartPayload.subtitle" class="ci-ap-sub">
            {{ activePartPayload.subtitle }}
          </span>
        </div>
        <pre class="ci-json-pre mono" v-html="highlightJson(activePartPayload.data)"></pre>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ci-root {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background-color: var(--surface-card, #ffffff);
}

/* Top Abstraction Switcher Header */
.ci-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-canvas, #f9fafb);
}

.ci-mode-switch {
  display: inline-flex;
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
}

.ci-mode-btn {
  min-height: 32px;
  padding: 4px 12px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-secondary, #52525b);
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
}

.ci-mode-btn:hover {
  color: var(--ink-primary, #18181b);
}

.ci-mode-btn.is-active {
  background-color: var(--surface-card, #ffffff);
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.28));
  color: var(--accent-primary, #0f766e);
  box-shadow: 0 1px 2px rgba(24, 24, 27, 0.06);
}

.ci-step-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.71rem;
  font-weight: 600;
  color: var(--ink-muted, #71717a);
}

.ci-stage-code {
  color: var(--accent-primary, #0f766e);
  font-weight: 700;
}

.ci-stage-code.is-alert {
  color: #be123c;
}

/* Reader Narration Banner */
.ci-narration {
  padding: 12px 16px;
  background-color: var(--accent-primary-soft, #f0fdfa);
  border-bottom: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.22));
  border-left: 3px solid var(--accent-primary, #0f766e);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ci-narration.is-alert {
  background-color: var(--risk-bg, #fff1f2);
  border-bottom-color: var(--risk-border, rgba(190, 18, 60, 0.22));
  border-left-color: #be123c;
}

.ci-narration-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}

.ci-narration-kicker {
  font-size: 0.67rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  color: var(--accent-primary, #0f766e);
}

.ci-narration.is-alert .ci-narration-kicker {
  color: #be123c;
}

.ci-narration-text {
  font-size: 0.88rem;
  font-weight: 500;
  line-height: 1.55;
  color: var(--ink-primary, #18181b);
}

.ci-event-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.ci-chip {
  font-size: 0.66rem;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
}

.ci-chip.ev--error {
  background-color: #be123c;
  color: #ffffff;
}

.ci-chip.ev--warn {
  background-color: #ccfbf1;
  color: #115e59;
  border: 1px solid rgba(15, 118, 110, 0.3);
}

.ci-chip.ev--success {
  background-color: var(--accent-primary, #0f766e);
  color: #ffffff;
}

.ci-chip.ev--info {
  background-color: var(--surface-card, #ffffff);
  color: var(--ink-secondary, #52525b);
  border: 1px solid var(--border-strong, #d4d4d8);
}

/* Structured View Body */
.ci-body {
  padding: 14px 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.ci-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.ci-sec-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}

.ci-sec-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.ci-sec-num {
  font-size: 0.68rem;
  font-weight: 700;
  color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.24));
  padding: 1px 6px;
  border-radius: 5px;
}

.ci-sec-title {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--ink-primary, #18181b);
  margin: 0;
}

.ci-ctx-pill {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--ink-primary, #18181b);
  background-color: var(--surface-subtle, #f4f4f5);
  padding: 2px 8px;
  border-radius: 6px;
}

.ci-ctx-pill.is-alert {
  background-color: var(--risk-bg, #fff1f2);
  color: #be123c;
}

.ci-cache-pill {
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.24));
  padding: 2px 7px;
  border-radius: 6px;
}

.ci-layer-tools {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.73rem;
}

.ci-text-btn {
  border: none;
  background: transparent;
  padding: 2px 4px;
  font-size: 0.73rem;
  font-weight: 600;
  color: var(--ink-muted, #71717a);
}

.ci-text-btn:hover {
  color: var(--accent-primary, #0f766e);
}

.ci-tool-sep {
  color: var(--border-strong, #d4d4d8);
}

/* Context Meter & Delta Legend */
.ci-ctx-meter {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ci-meter-track {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background-color: var(--surface-subtle, #f4f4f5);
  overflow: hidden;
}

.ci-meter-fill {
  height: 100%;
  border-radius: 999px;
  background-color: var(--accent-primary, #0f766e);
  transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.ci-meter-fill.is-alert {
  background-color: #be123c;
}

.ci-delta-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 0.67rem;
  color: var(--ink-muted, #71717a);
}

.ci-leg {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.ci-leg i {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.ci-leg--added i {
  background-color: #0f766e;
}

.ci-leg--compacted i {
  background-color: #a1a1aa;
}

.ci-leg--removed i {
  background-color: #be123c;
}

/* Layered Context Accordion */
.ci-layers {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.ci-layer {
  border-radius: 9px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-canvas, #f9fafb);
  overflow: hidden;
  min-width: 0;
}

.ci-layer.is-delta-added {
  border-left: 3px solid var(--accent-primary, #0f766e);
  background-color: var(--surface-card, #ffffff);
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.28));
  border-left-color: var(--accent-primary, #0f766e);
}

.ci-layer.is-delta-compacted,
.ci-layer.is-delta-offloaded {
  border-left: 3px solid #a1a1aa;
  background-color: var(--surface-subtle, #f4f4f5);
}

.ci-layer.is-delta-removed {
  border-left: 3px solid #be123c;
  background-color: var(--risk-bg, #fff1f2);
  border-color: rgba(190, 18, 60, 0.25);
  border-left-color: #be123c;
}

.ci-layer-trigger {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 38px;
  padding: 7px 11px;
  border: none;
  background: transparent;
  text-align: left;
  color: var(--ink-primary, #18181b);
  min-width: 0;
}

.ci-layer-trigger:hover {
  background-color: rgba(24, 24, 27, 0.025);
}

.ci-role-tag {
  font-size: 0.64rem;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 4px;
  letter-spacing: 0.04em;
  flex: none;
}

.role--system {
  background-color: #eceef0;
  color: #27272a;
}

.role--tools {
  background-color: #f4f4f5;
  color: #52525b;
  border: 1px solid #d4d4d8;
}

.role--memory,
.role--summary {
  background-color: #ccfbf1;
  color: #115e59;
}

.role--user {
  background-color: #18181b;
  color: #ffffff;
}

.role--assistant {
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.26));
}

.role--tool {
  background-color: #f4f4f5;
  color: #18181b;
  border: 1px solid #d4d4d8;
}

.ci-layer-title {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 0.8rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ci-layer.is-delta-compacted .ci-layer-title,
.ci-layer.is-delta-offloaded .ci-layer-title,
.ci-layer.is-delta-removed .ci-layer-title {
  text-decoration: line-through;
  opacity: 0.78;
}

.ci-delta-tag {
  font-size: 0.64rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  flex: none;
}

.delta--added {
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.28));
}

.delta--compacted,
.delta--offloaded {
  background-color: #e4e4e7;
  color: #52525b;
}

.delta--removed {
  background-color: #be123c;
  color: #ffffff;
}

.ci-layer-tok {
  font-size: 0.71rem;
  font-weight: 600;
  color: var(--ink-muted, #71717a);
  flex: none;
  font-variant-numeric: tabular-nums;
}

.ci-layer-chev {
  color: var(--ink-muted, #71717a);
  flex: none;
  transition: transform 0.18s ease;
}

.ci-layer-chev.is-open {
  transform: rotate(180deg);
}

.ci-layer-body {
  padding: 0 11px 10px;
  border-top: 1px dashed rgba(24, 24, 27, 0.08);
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.ci-layer-content {
  margin: 8px 0 0;
  padding: 8px 10px;
  border-radius: 6px;
  background-color: var(--surface-canvas, #f9fafb);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  font-family: var(--font-mono);
  font-size: 0.74rem;
  line-height: 1.55;
  color: var(--ink-secondary, #52525b);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-x: auto;
  max-height: 180px;
  overflow-y: auto;
}

.ci-layer.is-delta-compacted .ci-layer-content,
.ci-layer.is-delta-offloaded .ci-layer-content {
  opacity: 0.76;
}

.ci-layer.is-delta-removed .ci-layer-content {
  color: #9f1239;
  text-decoration: line-through;
}

.ci-layer-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  font-size: 0.68rem;
  color: var(--ink-muted, #71717a);
}

.ci-meta-kv strong {
  color: var(--ink-primary, #18181b);
  font-weight: 600;
}

/* Section 2: Model Output & Decision */
.ci-stop-pill {
  font-size: 0.69rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 6px;
  background-color: var(--accent-primary-soft, #f0fdfa);
  color: var(--accent-primary, #0f766e);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.25));
}

.ci-stop-pill.is-alert {
  background-color: var(--risk-bg, #fff1f2);
  color: #be123c;
  border-color: var(--risk-border, rgba(190, 18, 60, 0.25));
}

.ci-output-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.ci-reasoning-box {
  border-radius: 9px;
  background-color: var(--surface-subtle, #f4f4f5);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  overflow: hidden;
}

.ci-reasoning-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 34px;
  padding: 6px 11px;
  border: none;
  background: transparent;
  font-size: 0.71rem;
  font-weight: 600;
  color: var(--ink-secondary, #52525b);
}

.ci-reasoning-kicker {
  font-weight: 700;
  letter-spacing: 0.05em;
}

.ci-reasoning-tok {
  margin-left: auto;
  color: var(--ink-muted, #71717a);
}

.ci-reasoning-text {
  padding: 0 11px 10px;
  font-size: 0.8rem;
  line-height: 1.6;
  color: var(--ink-secondary, #52525b);
  white-space: pre-wrap;
}

.ci-assistant-text {
  padding: 10px 12px;
  border-radius: 9px;
  background-color: var(--surface-canvas, #f9fafb);
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  font-size: 0.84rem;
  line-height: 1.65;
  color: var(--ink-primary, #18181b);
  white-space: pre-wrap;
}

.ci-toolcalls {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.ci-tc-card {
  border-radius: 9px;
  border: 1px solid var(--border-strong, #d4d4d8);
  background-color: var(--surface-card, #ffffff);
  overflow: hidden;
  min-width: 0;
}

.ci-tc-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  padding: 7px 11px;
  background-color: var(--surface-subtle, #f4f4f5);
  border-bottom: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  font-size: 0.74rem;
}

.ci-tc-badge {
  font-size: 0.64rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
  background-color: var(--accent-primary, #0f766e);
  color: #ffffff;
}

.ci-tc-name {
  color: var(--ink-primary, #18181b);
  font-weight: 700;
}

.ci-tc-id {
  margin-left: auto;
  font-size: 0.68rem;
  color: var(--ink-muted, #71717a);
}

.ci-stage-fallback {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.ci-fallback-summary {
  font-size: 0.83rem;
  line-height: 1.6;
  color: var(--ink-secondary, #52525b);
}

/* JSON / Code Pre Block (Strict overflow-x: auto) */
.ci-json-pre {
  margin: 0;
  padding: 10px 12px;
  background-color: #18181b;
  color: #e4e4e7;
  font-size: 0.74rem;
  line-height: 1.55;
  overflow-x: auto;
  max-width: 100%;
  border-radius: 0 0 8px 8px;
  white-space: pre;
}

.ci-stage-fallback .ci-json-pre,
.ci-anatomy-payload .ci-json-pre {
  border-radius: 8px;
}

.ci-json-pre :deep(.jk) {
  color: #5eead4;
}

.ci-json-pre :deep(.js) {
  color: #e4e4e7;
}

.ci-json-pre :deep(.jnum) {
  color: #99f6e4;
}

.ci-json-pre :deep(.jb) {
  color: #fda4af;
}

.ci-json-pre :deep(.jn) {
  color: #a1a1aa;
}

/* Section 3: Structured Events */
.ci-events-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.ci-event-item {
  padding: 9px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-canvas, #f9fafb);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ci-event-item.ev--error {
  background-color: var(--risk-bg, #fff1f2);
  border-color: rgba(190, 18, 60, 0.28);
}

.ci-event-item.ev--success,
.ci-event-item.ev--warn {
  background-color: var(--accent-primary-soft, #f0fdfa);
  border-color: var(--accent-primary-border, rgba(15, 118, 110, 0.28));
}

.ci-event-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.ci-event-type {
  font-size: 0.65rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
  background-color: #ffffff;
  border: 1px solid var(--border-strong, #d4d4d8);
  color: var(--ink-secondary, #52525b);
}

.ci-event-item.ev--error .ci-event-type {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
}

.ci-event-item.ev--success .ci-event-type,
.ci-event-item.ev--warn .ci-event-type {
  background-color: var(--accent-primary, #0f766e);
  border-color: var(--accent-primary, #0f766e);
  color: #ffffff;
}

.ci-event-label {
  font-size: 0.8rem;
  color: var(--ink-primary, #18181b);
}

.ci-event-detail {
  font-size: 0.78rem;
  line-height: 1.55;
  color: var(--ink-secondary, #52525b);
}

/* Mode 2: Mechanical Anatomy View */
.ci-anatomy-wrap {
  padding: 14px 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.ci-anatomy-payload {
  border-radius: 10px;
  border: 1px solid var(--border-subtle, rgba(228, 228, 231, 0.88));
  background-color: var(--surface-canvas, #f9fafb);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.ci-ap-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.ci-ap-code {
  font-size: 0.66rem;
  font-weight: 700;
  color: var(--accent-primary, #0f766e);
  background-color: var(--accent-primary-soft, #f0fdfa);
  border: 1px solid var(--accent-primary-border, rgba(15, 118, 110, 0.24));
  padding: 1px 6px;
  border-radius: 4px;
}

.ci-ap-title {
  font-size: 0.82rem;
  color: var(--ink-primary, #18181b);
}

.ci-ap-sub {
  font-size: 0.74rem;
  color: var(--ink-muted, #71717a);
}

.ci-root button:focus-visible {
  outline: 2px solid var(--accent-primary, #0f766e);
  outline-offset: 2px;
}

@media (max-width: 768px) {
  .ci-header,
  .ci-narration,
  .ci-body,
  .ci-anatomy-wrap {
    padding-left: 12px;
    padding-right: 12px;
  }

  .ci-mode-btn,
  .ci-layer-trigger,
  .ci-reasoning-toggle {
    min-height: 44px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ci-meter-fill,
  .ci-layer-chev {
    transition: none;
  }
}
</style>
