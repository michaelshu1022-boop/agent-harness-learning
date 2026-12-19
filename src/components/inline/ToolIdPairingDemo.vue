<script setup>
import { ref, computed } from 'vue'

const mode = ref('normal') // 'normal' | 'missing' | 'schema_err'
const focusedCall = ref('call_01')

const MODES = [
  { id: 'normal', label: '正常配对', code: '200 OK' },
  { id: 'missing', label: '缺失配对 ID', code: '400 ERR' },
  { id: 'schema_err', label: 'Schema 报错回灌', code: 'SELF-FIX' },
]

const modeInfo = computed(() => {
  if (mode.value === 'missing') {
    return {
      tone: 'risk',
      status: 'HTTP 400 · 协议校验失败',
      headline: '压缩或裁剪历史时误删了 call_02 的 tool_result',
      detail:
        '消息队列里出现悬空的 assistant tool_use（id: "call_02"），但紧随其后的 user 消息未返回匹配 tool_use_id。模型 API 会直接拒收整个请求，而不是“忽略这条工具”。',
      takeaway: '铁律：裁剪、折叠或分支回溯 messages[] 时，必须把成对的 tool_use 与 tool_result 当作原子单元一起保留或一起折叠。',
    }
  }
  if (mode.value === 'schema_err') {
    return {
      tone: 'accent',
      status: 'IS_ERROR: TRUE · 1 轮自愈',
      headline: 'call_02 参数不合法，但仍严格按原 ID 回灌结构化校验错误',
      detail:
        '模型把 timeout 传成了字符串 "30s" 而非整数。Harness 不崩进程、也不丢弃该调用，而是用 tool_use_id: "call_02" + is_error: true 返回精准 Schema 报错，模型下一轮自动修正为 30000 并重试。',
      takeaway: '铁律：把参数校验失败变成可读的 tool_result 观察值，让模型靠一轮推理自修，比直接抛异常中断任务可靠得多。',
    }
  }
  return {
    tone: 'accent',
    status: 'PROTOCOL VALID · 严格 1:1 绑定',
    headline: '每个 tool_use.id 与下一条 user 消息的 tool_use_id 一一闭合',
    detail:
      '单轮推理允许模型并行提出多个工具调用（call_01 与 call_02）。Harness 依次或并行执行后，在紧邻的 user 消息中用完全一致的 tool_use_id 回填结果，模型据此把观察值准确挂回对应意图。',
    takeaway: '铁律：Anthropic 使用 tool_use.id ↔ tool_use_id，OpenAI 使用 tool_calls[].id ↔ tool_call_id，底层配对不变量完全相同。',
  }
})
</script>

<template>
  <figure class="inline-lab pairing-lab" aria-label="交互图解：tool_use 与 tool_result 唯一 ID 配对不变量">
    <div class="lab-top">
      <div>
        <span class="editorial-kicker mono">INLINE LAB · WIRE PROTOCOL INVARIANT</span>
        <h4 class="lab-title">动手切换：观察 <code class="mono">tool_use.id</code> ↔ <code class="mono">tool_use_id</code> 的配对约束</h4>
      </div>
      <div class="lab-tabs" role="tablist" aria-label="切换协议配对状态">
        <button
          v-for="m in MODES"
          :key="m.id"
          type="button"
          role="tab"
          :aria-selected="mode === m.id"
          class="lab-tab"
          :class="{
            'is-active': mode === m.id,
            'is-risk': m.id === 'missing' && mode === m.id,
          }"
          @click="mode = m.id"
        >
          <span>{{ m.label }}</span>
          <span class="lab-tab-code mono">{{ m.code }}</span>
        </button>
      </div>
    </div>

    <!-- Visual Pairing Board -->
    <div class="pairing-stage">
      <!-- Assistant Column -->
      <div class="msg-col">
        <span class="col-head mono">ASSISTANT · 提出动作意图</span>
        <button
          type="button"
          class="wire-block"
          :class="{ 'is-focus': focusedCall === 'call_01' }"
          @click="focusedCall = 'call_01'"
        >
          <div class="wb-top mono">
            <span class="wb-type">tool_use</span>
            <span class="wb-id">id: "call_01"</span>
          </div>
          <code class="wb-code mono">read({ path: "src/auth.ts" })</code>
        </button>

        <button
          type="button"
          class="wire-block"
          :class="{
            'is-focus': focusedCall === 'call_02',
            'is-warn': mode === 'missing' || mode === 'schema_err',
          }"
          @click="focusedCall = 'call_02'"
        >
          <div class="wb-top mono">
            <span class="wb-type">tool_use</span>
            <span class="wb-id">id: "call_02"</span>
          </div>
          <code class="wb-code mono">
            {{ mode === 'schema_err' ? 'bash({ cmd: "npm test", timeout: "30s" })' : 'bash({ cmd: "npm test", timeout: 30000 })' }}
          </code>
        </button>
      </div>

      <!-- Center SVG Link Curves (desktop/tablet) -->
      <div class="link-svg-wrap" aria-hidden="true">
        <svg viewBox="0 0 120 176" class="link-svg" preserveAspectRatio="none">
          <!-- call_01 curve -->
          <path
            d="M 4 44 C 48 44, 72 44, 116 44"
            class="link-path"
            :class="{ 'is-active': focusedCall === 'call_01' }"
          />
          <circle cx="4" cy="44" r="3.5" class="link-dot" />
          <circle cx="116" cy="44" r="3.5" class="link-dot" />

          <!-- call_02 curve -->
          <path
            d="M 4 132 C 48 132, 72 132, 116 132"
            class="link-path"
            :class="{
              'is-active': focusedCall === 'call_02' && mode === 'normal',
              'is-broken': mode === 'missing',
              'is-warn': mode === 'schema_err',
            }"
          />
          <circle
            cx="4"
            cy="132"
            r="3.5"
            class="link-dot"
            :class="{ 'is-broken': mode === 'missing' }"
          />
          <circle
            v-if="mode !== 'missing'"
            cx="116"
            cy="132"
            r="3.5"
            class="link-dot"
            :class="{ 'is-warn': mode === 'schema_err' }"
          />
          <g v-else transform="translate(60, 132)">
            <circle r="11" fill="#fff1f2" stroke="#be123c" stroke-width="1.5" />
            <text
              x="0"
              y="4"
              text-anchor="middle"
              font-size="11"
              font-weight="700"
              fill="#be123c"
              font-family="JetBrains Mono, monospace"
            >
              ×
            </text>
          </g>
        </svg>
      </div>

      <!-- User Tool Results Column -->
      <div class="msg-col">
        <span class="col-head mono">USER · HARNESS 回填观察结果</span>
        <button
          type="button"
          class="wire-block wire-block--result"
          :class="{ 'is-focus': focusedCall === 'call_01' }"
          @click="focusedCall = 'call_01'"
        >
          <div class="wb-top mono">
            <span class="wb-type">tool_result</span>
            <span class="wb-id">tool_use_id: "call_01"</span>
          </div>
          <code class="wb-code mono">"42: const uid = req.user.id // 缺少判空"</code>
        </button>

        <div
          v-if="mode === 'missing'"
          class="wire-block wire-block--missing"
        >
          <div class="wb-top mono">
            <span class="wb-type wb-type--risk">MISSING RESULT</span>
            <span class="wb-id wb-id--risk">tool_use_id: "call_02" 未找到</span>
          </div>
          <code class="wb-code mono">HTTP 400: tool_use ids found without tool_result blocks</code>
        </div>

        <button
          v-else-if="mode === 'schema_err'"
          type="button"
          class="wire-block wire-block--error-result"
          :class="{ 'is-focus': focusedCall === 'call_02' }"
          @click="focusedCall = 'call_02'"
        >
          <div class="wb-top mono">
            <span class="wb-type wb-type--risk">is_error: true</span>
            <span class="wb-id">tool_use_id: "call_02"</span>
          </div>
          <code class="wb-code mono">"SCHEMA_ERR: timeout 需为整数(ms)，收到 \"30s\"。请传 30000"</code>
        </button>

        <button
          v-else
          type="button"
          class="wire-block wire-block--result"
          :class="{ 'is-focus': focusedCall === 'call_02' }"
          @click="focusedCall = 'call_02'"
        >
          <div class="wb-top mono">
            <span class="wb-type">tool_result</span>
            <span class="wb-id">tool_use_id: "call_02"</span>
          </div>
          <code class="wb-code mono">"[OFFLOADED → .harness-logs/] TAIL: FAIL auth.spec.ts:42"</code>
        </button>
      </div>
    </div>

    <!-- Live Diagnostic Caption -->
    <figcaption
      class="lab-verdict"
      :class="modeInfo.tone === 'risk' ? 'is-risk' : 'is-accent'"
      aria-live="polite"
    >
      <div class="verdict-top">
        <span class="verdict-pill mono">{{ modeInfo.status }}</span>
        <strong class="verdict-head">{{ modeInfo.headline }}</strong>
      </div>
      <p class="verdict-body">{{ modeInfo.detail }}</p>
      <p class="verdict-rule">{{ modeInfo.takeaway }}</p>
    </figcaption>
  </figure>
</template>

<style scoped>
.pairing-lab {
  margin: 24px 0 0;
  padding: 20px 22px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  min-width: 0;
  max-width: 100%;
}

.lab-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  margin-bottom: 16px;
}

.lab-title {
  font-family: var(--font-display);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin: 4px 0 0;
}

.lab-title code {
  font-size: 0.86em;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  padding: 1px 6px;
  border-radius: 4px;
}

.lab-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: 100%;
}

.lab-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-secondary);
  font-size: 0.8rem;
  font-weight: 600;
}

.lab-tab:hover {
  color: var(--ink-primary);
  border-color: var(--ink-primary);
}

.lab-tab.is-active {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.lab-tab.is-risk.is-active {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
}

.lab-tab-code {
  font-size: 0.68rem;
  padding: 1px 5px;
  border-radius: 4px;
  background-color: var(--surface-subtle);
  color: var(--ink-muted);
}

.lab-tab.is-active .lab-tab-code {
  background-color: rgba(255, 255, 255, 0.2);
  color: #ffffff;
}

.pairing-stage {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 88px minmax(0, 1fr);
  gap: 8px;
  align-items: stretch;
  margin-bottom: 14px;
}

.msg-col {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.col-head {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: var(--ink-muted);
}

.wire-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  min-height: 74px;
  padding: 11px 13px;
  text-align: left;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-left: 3px solid var(--ink-primary);
  min-width: 0;
}

.wire-block--result {
  border-left-color: var(--accent-primary);
}

.wire-block.is-focus {
  border-color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
}

.wire-block.is-warn {
  border-left-color: #be123c;
}

.wire-block--missing {
  border: 1.5px dashed #be123c;
  border-left-width: 3px;
  background-color: var(--risk-bg);
}

.wire-block--error-result {
  border-left-color: #be123c;
  background-color: #fff1f2;
  border-color: var(--risk-border);
}

.wb-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: 0.72rem;
}

.wb-type {
  font-weight: 700;
  color: var(--ink-primary);
}

.wb-type--risk {
  color: var(--risk-ink);
}

.wb-id {
  font-weight: 600;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  padding: 1px 6px;
  border-radius: 4px;
}

.wb-id--risk {
  color: var(--risk-ink);
  background-color: rgba(190, 18, 60, 0.12);
}

.wb-code {
  font-size: 0.75rem;
  line-height: 1.52;
  color: var(--ink-secondary);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.link-svg-wrap {
  display: flex;
  align-items: flex-end;
  padding-top: 22px;
}

.link-svg {
  width: 100%;
  height: 164px;
  display: block;
}

.link-path {
  fill: none;
  stroke: var(--border-strong);
  stroke-width: 2;
  transition: stroke 0.2s ease, stroke-width 0.2s ease;
}

.link-path.is-active {
  stroke: var(--accent-primary);
  stroke-width: 2.8;
}

.link-path.is-broken {
  stroke: #be123c;
  stroke-dasharray: 5 4;
  stroke-width: 2.4;
}

.link-path.is-warn {
  stroke: #0f766e;
  stroke-dasharray: 4 3;
  stroke-width: 2.4;
}

.link-dot {
  fill: var(--accent-primary);
}

.link-dot.is-broken {
  fill: #be123c;
}

.link-dot.is-warn {
  fill: #be123c;
}

.lab-verdict {
  padding: 13px 16px;
  border-radius: var(--radius-sm);
  border-left: 3px solid var(--accent-primary);
  background-color: var(--accent-primary-soft);
}

.lab-verdict.is-risk {
  border-left-color: #be123c;
  background-color: var(--risk-bg);
}

.verdict-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
}

.verdict-pill {
  font-size: 0.69rem;
  font-weight: 700;
  color: #ffffff;
  background-color: var(--accent-primary);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.lab-verdict.is-risk .verdict-pill {
  background-color: #be123c;
}

.verdict-head {
  font-size: 0.87rem;
  color: var(--ink-primary);
}

.verdict-body {
  font-size: 0.83rem;
  line-height: 1.66;
  color: var(--ink-secondary);
  margin-bottom: 6px;
}

.verdict-rule {
  font-size: 0.81rem;
  line-height: 1.6;
  font-weight: 600;
  color: var(--ink-primary);
}

.lab-verdict.is-risk .verdict-rule {
  color: var(--risk-ink);
}

@media (max-width: 720px) {
  .pairing-lab {
    padding: 16px 14px;
  }

  .pairing-stage {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .link-svg-wrap {
    display: none;
  }

  .lab-tabs {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr;
  }

  .lab-tab {
    justify-content: space-between;
    width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .link-path {
    transition: none;
  }
}
</style>
