<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue'
import gsap from 'gsap'
import CiteLink from './CiteLink.vue'
import ExecutionBenchAnatomy from './anatomy/ExecutionBenchAnatomy.vue'
import ToolIdPairingDemo from './inline/ToolIdPairingDemo.vue'
import TokenBudgetCacheDemo from './inline/TokenBudgetCacheDemo.vue'
import RetryBackoffDemo from './inline/RetryBackoffDemo.vue'
import {
  LIFECYCLE_OVERVIEW,
  LIFECYCLE_SCENARIOS,
  EXECUTION_REGIMES,
  LIFECYCLE_STEPS,
  LIFECYCLE_REGIME_FRAMES,
  MESSAGES_PROTOCOL_SNIPPET,
} from '../data/lifecycleData'

const activeRegimeId = ref('normal')
const activeFrameIdx = ref(0)
const activeScenario = ref('happy') // 'happy' | 'guardrail'
const isPlaying = ref(false)
const inspectorRef = ref(null)
const stackListRef = ref(null)
const scenarioBoxRef = ref(null)
const protocolPreRef = ref(null)

const protoOverflow = ref(false)
const protoAtEnd = ref(false)

let playTimer = null
let protoResizeObserver = null

const updateProtocolScroll = () => {
  const el = protocolPreRef.value
  if (!el) return
  const overflowing = el.scrollWidth > el.clientWidth + 4
  protoOverflow.value = overflowing
  protoAtEnd.value = overflowing && el.scrollLeft + el.clientWidth >= el.scrollWidth - 4
}

const getScrollBehavior = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'

const onProtocolKeydown = (e) => {
  const el = protocolPreRef.value
  if (!el) return
  if (e.key === 'ArrowRight') {
    e.preventDefault()
    el.scrollBy({ left: 72, behavior: getScrollBehavior() })
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    el.scrollBy({ left: -72, behavior: getScrollBehavior() })
  }
}

const nudgeProtocolScroll = (delta) => {
  const el = protocolPreRef.value
  if (!el) return
  el.scrollBy({ left: delta, behavior: getScrollBehavior() })
}

const resetProtocolScroll = () => {
  const el = protocolPreRef.value
  if (!el) return
  el.scrollTo({ left: 0, behavior: getScrollBehavior() })
}

const currentRegime = computed(
  () => EXECUTION_REGIMES.find((r) => r.id === activeRegimeId.value) || EXECUTION_REGIMES[0]
)

const regimeFrames = computed(
  () => LIFECYCLE_REGIME_FRAMES[activeRegimeId.value] || LIFECYCLE_REGIME_FRAMES.normal
)

const totalFrames = computed(() => regimeFrames.value.length)

const currentFrame = computed(
  () => regimeFrames.value[activeFrameIdx.value] || regimeFrames.value[0]
)

const activeStepIdx = computed(() => currentFrame.value.stepIdx)
const currentStep = computed(() => LIFECYCLE_STEPS[activeStepIdx.value])

const currentScenarioText = computed(() =>
  activeScenario.value === 'happy'
    ? currentStep.value.scenarioHappy
    : currentStep.value.scenarioGuardrail
)

const visitedStepSet = computed(() => {
  const visited = new Set()
  for (let i = 0; i < activeFrameIdx.value; i++) {
    visited.add(regimeFrames.value[i].stepIdx)
  }
  return visited
})

const stopAutoPlay = () => {
  isPlaying.value = false
  if (playTimer) {
    clearInterval(playTimer)
    playTimer = null
  }
}

const animateInspector = async () => {
  await nextTick()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (inspectorRef.value) {
    gsap.fromTo(
      inspectorRef.value,
      { opacity: 0.48, y: 8 },
      { opacity: 1, y: 0, duration: 0.34, ease: 'power4.out', clearProps: 'transform,opacity' }
    )
  }
  if (stackListRef.value) {
    const items = stackListRef.value.querySelectorAll('.stack-msg-item')
    if (items.length) {
      gsap.fromTo(
        items,
        { opacity: 0, y: 9 },
        {
          opacity: 1,
          y: 0,
          duration: 0.36,
          stagger: 0.04,
          ease: 'power4.out',
          clearProps: 'transform,opacity',
        }
      )
    }
  }
}

const selectFrame = async (frameIdx, fromAuto = false) => {
  if (!fromAuto) stopAutoPlay()
  if (frameIdx < 0 || frameIdx >= totalFrames.value) return
  if (frameIdx === activeFrameIdx.value && !fromAuto) return
  activeFrameIdx.value = frameIdx
  await animateInspector()
}

const selectRegime = async (regimeId) => {
  stopAutoPlay()
  if (regimeId === activeRegimeId.value) return
  activeRegimeId.value = regimeId
  activeFrameIdx.value = 0
  const found = EXECUTION_REGIMES.find((r) => r.id === regimeId)
  if (found) activeScenario.value = found.scenarioLink
  await animateInspector()
}

const selectStep = (stepIdx) => {
  const frames = regimeFrames.value
  const curRound = currentFrame.value.round
  let targetIdx = frames.findIndex((f) => f.stepIdx === stepIdx && f.round === curRound)
  if (targetIdx === -1) {
    targetIdx = frames.findIndex((f) => f.stepIdx === stepIdx)
  }
  if (targetIdx !== -1) {
    selectFrame(targetIdx)
  } else {
    // If this step isn't in a condensed fault regime, switch to normal regime and land on that step
    activeRegimeId.value = 'normal'
    const fallbackIdx = LIFECYCLE_REGIME_FRAMES.normal.findIndex((f) => f.stepIdx === stepIdx)
    activeFrameIdx.value = fallbackIdx !== -1 ? fallbackIdx : 0
    animateInspector()
  }
}

const nextFrame = () => {
  const next = activeFrameIdx.value < totalFrames.value - 1 ? activeFrameIdx.value + 1 : 0
  selectFrame(next)
}

const prevFrame = () => {
  if (activeFrameIdx.value > 0) selectFrame(activeFrameIdx.value - 1)
}

const toggleAutoPlay = () => {
  if (isPlaying.value) {
    stopAutoPlay()
    return
  }
  isPlaying.value = true
  playTimer = setInterval(() => {
    const next = activeFrameIdx.value < totalFrames.value - 1 ? activeFrameIdx.value + 1 : 0
    selectFrame(next, true)
  }, 2700)
}

const switchScenario = async (id) => {
  if (id === activeScenario.value) return
  activeScenario.value = id
  await nextTick()
  if (scenarioBoxRef.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.fromTo(
      scenarioBoxRef.value,
      { opacity: 0.25, y: 8 },
      { opacity: 1, y: 0, duration: 0.34, ease: 'power4.out', clearProps: 'transform,opacity' }
    )
  }
}

onMounted(() => {
  nextTick(() => {
    updateProtocolScroll()
    if (typeof ResizeObserver !== 'undefined' && protocolPreRef.value) {
      protoResizeObserver = new ResizeObserver(() => {
        updateProtocolScroll()
      })
      protoResizeObserver.observe(protocolPreRef.value)
    }
  })
  window.addEventListener('resize', updateProtocolScroll, { passive: true })
})

onUnmounted(() => {
  stopAutoPlay()
  if (protoResizeObserver) {
    protoResizeObserver.disconnect()
    protoResizeObserver = null
  }
  window.removeEventListener('resize', updateProtocolScroll)
})
</script>

<template>
  <section id="execution-flow" class="section-block lifecycle-section reveal-section">
    <div class="container">
      <header class="section-header">
        <div class="header-eyebrow-row">
          <span class="section-eyebrow">{{ LIFECYCLE_OVERVIEW.eyebrow }}</span>
          <span class="epistemic-badge epistemic-badge--synthesis">
            {{ LIFECYCLE_OVERVIEW.synthesisTag }}
          </span>
        </div>
        <h2 class="section-title">{{ LIFECYCLE_OVERVIEW.title }}</h2>
        <p class="section-lead">{{ LIFECYCLE_OVERVIEW.lead }}</p>
      </header>

      <!-- Golden rule + Scenario prompt editorial callout split -->
      <div class="golden-banner reveal-card">
        <div class="editorial-callout editorial-callout--source banner-rule">
          <span class="rule-badge mono">PROPOSE vs DISPOSE · 控制分工</span>
          <p>{{ LIFECYCLE_OVERVIEW.goldenRule }}</p>
        </div>
        <div class="editorial-callout banner-prompt">
          <span class="prompt-label mono">贯穿演示样例 · 教学推演</span>
          <p class="prompt-quote">{{ LIFECYCLE_OVERVIEW.scenarioPrompt }}</p>
          <p class="illustration-note">{{ LIFECYCLE_OVERVIEW.illustrationNote }}</p>
        </div>
      </div>

      <!-- Interactive Anatomy Execution Bench & Live Inspector -->
      <div
        class="flow-board reveal-card"
        role="region"
        aria-label="Agent Harness 7 工位等轴测物理试验台与多工况实时报文演练"
      >
        <!-- Top Control Deck: 4 Experimental Regimes + Playback -->
        <div class="flow-board-head">
          <div class="regime-switcher" role="tablist" aria-label="切换实验工况">
            <button
              v-for="reg in EXECUTION_REGIMES"
              :key="reg.id"
              type="button"
              role="tab"
              :aria-selected="activeRegimeId === reg.id"
              class="regime-pill"
              :class="{
                'is-active': activeRegimeId === reg.id,
                'is-alert': reg.id === 'guardrail' || reg.id === 'budget_cap',
              }"
              @click="selectRegime(reg.id)"
            >
              <span class="regime-code mono">{{ reg.code }}</span>
              <span>{{ reg.shortLabel }}</span>
            </button>
          </div>

          <div class="flow-playback">
            <button
              type="button"
              class="ctrl-btn"
              :disabled="activeFrameIdx === 0"
              @click="prevFrame"
            >
              ← 上一步
            </button>
            <button
              type="button"
              class="ctrl-btn ctrl-btn--play"
              :aria-pressed="isPlaying"
              @click="toggleAutoPlay"
            >
              {{ isPlaying ? '暂停试验台' : '自动运行工况' }}
            </button>
            <button type="button" class="ctrl-btn" @click="nextFrame">
              {{ activeFrameIdx === totalFrames - 1 ? '重放本工况 ↺' : '下一步 →' }}
            </button>
          </div>
        </div>

        <!-- Regime Brief + Live Frame Status Strip -->
        <div class="replay-status-bar" aria-live="polite">
          <div class="replay-meta">
            <span class="round-badge mono">
              ROUND {{ currentFrame.round }} / {{ currentFrame.totalRounds }}
            </span>
            <span class="frame-counter mono">
              帧 {{ String(activeFrameIdx + 1).padStart(2, '0') }} / {{ String(totalFrames).padStart(2, '0') }}
            </span>
            <span class="round-name">{{ currentFrame.roundTitle }}</span>
          </div>
          <span
            class="transition-pill"
            :class="{
              'is-loop': currentFrame.highlightLoopBack,
              'is-bypass':
                currentFrame.gateState === 'blocked' ||
                currentFrame.gateState === 'tripped' ||
                currentFrame.gateState === 'recheck',
            }"
          >
            {{ currentFrame.transitionTag }}
          </span>
        </div>

        <p class="regime-brief">
          <strong class="mono">{{ currentRegime.label }}</strong>（{{ currentRegime.badge }}）：{{ currentRegime.summary }}
        </p>

        <!-- Anatomy Isometric 7-Station Mechanical Execution Bench -->
        <ExecutionBenchAnatomy
          :frame="currentFrame"
          :regime="currentRegime"
          :is-playing="isPlaying"
          @select-step="selectStep"
          @prev-frame="prevFrame"
          @next-frame="nextFrame"
          @toggle-play="toggleAutoPlay"
          @select-regime="selectRegime"
        />

        <!-- Tactile 7-Station Index Selector Strip (synced 1:1 with isometric stations) -->
        <div class="station-index-bar" role="tablist" aria-label="快捷定位试验台 7 工位">
          <button
            v-for="(step, idx) in LIFECYCLE_STEPS"
            :key="step.id"
            type="button"
            role="tab"
            :aria-selected="activeStepIdx === idx"
            class="station-pill"
            :class="{
              'is-active': activeStepIdx === idx,
              'is-visited': visitedStepSet.has(idx) && activeStepIdx !== idx,
              'is-model': step.actor === 'model',
            }"
            @click="selectStep(idx)"
          >
            <span class="station-pill-num mono">{{ step.num }}</span>
            <span class="station-pill-title">{{ step.shortTitle }}</span>
          </button>
        </div>

        <!-- Synchronized Deep Step Inspector -->
        <div ref="inspectorRef" class="step-inspector" role="tabpanel">
          <div class="inspector-header">
            <div class="inspector-title-wrap">
              <div class="inspector-badges">
                <span class="step-tag mono">STEP {{ currentStep.num }} / 07</span>
                <span class="round-inline-tag mono">ROUND {{ currentFrame.round }}</span>
                <span
                  class="actor-tag"
                  :class="currentStep.actor === 'model' ? 'actor-tag--model' : 'actor-tag--harness'"
                >
                  {{ currentStep.actorLabel }}
                </span>
                <span class="phase-tag">{{ currentStep.benchPart }}</span>
              </div>
              <h3 class="inspector-title">{{ currentStep.title }}</h3>
            </div>
            <div class="inspector-cites-wrap">
              <span class="cites-kicker">理论来源呼应</span>
              <div class="inspector-cites">
                <CiteLink
                  v-for="sid in currentStep.sourceIds"
                  :key="sid"
                  :source-id="sid"
                  compact
                />
              </div>
            </div>
          </div>

          <!-- Input -> Output Contract Strip -->
          <div class="io-strip">
            <div class="io-cell">
              <span class="io-label mono">IN · 进入本工位时的状态</span>
              <p>{{ currentStep.inputState }}</p>
            </div>
            <div class="io-arrow" aria-hidden="true">→</div>
            <div class="io-cell">
              <span class="io-label mono">OUT · 离开本工位后的产物</span>
              <p>{{ currentStep.outputState }}</p>
            </div>
          </div>

          <div class="inspector-grid">
            <!-- Left: Live messages[] Stack + Detailed step-by-step mechanics -->
            <div class="inspector-main">
              <!-- Live Context Messages Stack -->
              <div class="live-stack-panel">
                <div class="stack-head">
                  <div>
                    <span class="stack-title">实时上下文消息栈（与上方物理装置同源联动）</span>
                    <p class="stack-live-note">{{ currentFrame.liveNote }}</p>
                  </div>
                  <span class="stack-count mono">{{ currentFrame.messages.length }} items</span>
                </div>

                <ol ref="stackListRef" class="stack-list">
                  <li
                    v-for="msg in currentFrame.messages"
                    :key="`${currentFrame.id}-${msg.id}`"
                    class="stack-msg-item"
                    :class="`stack-msg--${msg.state}`"
                  >
                    <div class="stack-msg-top">
                      <span class="stack-role mono">{{ msg.role }}</span>
                      <span class="stack-meta mono">{{ msg.meta }}</span>
                    </div>
                    <p class="stack-msg-body">{{ msg.title }}</p>
                  </li>
                </ol>
              </div>

              <h4 class="detail-heading">这一工位内部具体发生了什么</h4>
              <ol class="mechanics-list">
                <li v-for="(item, i) in currentStep.whatHappens" :key="i">
                  <span class="mech-num mono">{{ currentStep.num }}.{{ i + 1 }}</span>
                  <span>{{ item }}</span>
                </li>
              </ol>
            </div>

            <!-- Right: Dual Scenario Simulation + Failure Warning -->
            <div class="inspector-side">
              <div class="scenario-card">
                <div class="scenario-head">
                  <span class="scenario-kicker">实例推演 · 本步现场还原</span>
                  <div class="scenario-switch" role="group" aria-label="切换推演路径">
                    <button
                      v-for="sc in LIFECYCLE_SCENARIOS"
                      :key="sc.id"
                      type="button"
                      class="sc-btn"
                      :aria-pressed="activeScenario === sc.id"
                      :class="{ 'is-active': activeScenario === sc.id }"
                      @click="switchScenario(sc.id)"
                    >
                      {{ sc.id === 'happy' ? '路径 A：正常闭环' : '路径 B：护栏纠偏' }}
                    </button>
                  </div>
                </div>

                <div ref="scenarioBoxRef" class="scenario-body">
                  <p>{{ currentScenarioText }}</p>
                </div>
              </div>

              <div class="risk-card">
                <span class="risk-kicker">如果这一步设计粗糙会怎样</span>
                <p>{{ currentStep.failureIfWeak }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- Synchronized Wire Protocol JSON Slice (live-highlights active primitive!) -->
        <div class="protocol-panel">
          <div class="protocol-code-col">
            <div class="protocol-head">
              <span class="protocol-title">{{ MESSAGES_PROTOCOL_SNIPPET.title }}</span>
              <div class="protocol-head-meta">
                <span class="protocol-badge mono">{{ MESSAGES_PROTOCOL_SNIPPET.badge }}</span>
                <button
                  v-if="protoOverflow && !protoAtEnd"
                  type="button"
                  class="code-scroll-hint"
                  @click="nudgeProtocolScroll(140)"
                >
                  ← 左右滑动查看 →
                </button>
                <button
                  v-else-if="protoOverflow && protoAtEnd"
                  type="button"
                  class="code-scroll-hint code-scroll-hint--end"
                  @click="resetProtocolScroll"
                >
                  已滑至末尾 · ← 左滑返回
                </button>
              </div>
            </div>
            <div class="code-scroll-frame">
              <div
                ref="protocolPreRef"
                class="protocol-pre mono"
                role="region"
                tabindex="0"
                aria-label="实时联动协议报文切片（聚焦后可用左右方向键横向滚动）"
                @scroll="updateProtocolScroll"
                @keydown="onProtocolKeydown"
              >
                <div
                  v-for="ln in MESSAGES_PROTOCOL_SNIPPET.lines"
                  :key="ln.num"
                  class="proto-line"
                  :class="{
                    'is-lit': ln.tag === currentFrame.wireTag && ln.tag !== 'base',
                    'is-gate-lit': ln.tag === 'gate' && currentFrame.wireTag === 'gate',
                  }"
                >
                  <span class="proto-ln">{{ String(ln.num).padStart(2, '0') }}</span>
                  <span class="proto-txt">{{ ln.text }}</span>
                </div>
              </div>
              <div
                class="code-scroll-mask"
                :class="{ 'is-visible': protoOverflow && !protoAtEnd }"
                aria-hidden="true"
              />
            </div>
          </div>
          <div class="protocol-note-col">
            <span class="protocol-note-kicker mono">HOW IT WORKS IN CODE · 看懂 3 个关键原语</span>
            <ul class="protocol-points">
              <li>
                <strong>唯一 ID 配对</strong>：模型发出的 <code class="mono">id: "call_01"</code> 与回填的 <code class="mono">tool_use_id</code> 必须严格一致，模型才能对应「哪次调用拿到了什么结果」。
              </li>
              <li>
                <strong>大输出卸载指针</strong>：把 2,400 行原文写进临时文件 <code class="mono">offloaded_to</code>，只把 40 行关键堆栈塞回 <code class="mono">content</code>，既保上下文清爽又可随时按需回读。
              </li>
              <li>
                <strong>终检打回的原理</strong>：拦截 <code class="mono">end_turn</code> 并不需要黑魔法——只是在校验失败时往 <code class="mono">messages[]</code> 末尾追加一条明确反馈并继续下一轮循环。
              </li>
            </ul>
            <p class="protocol-compat-note">{{ MESSAGES_PROTOCOL_SNIPPET.protocolNote }}</p>
          </div>
        </div>

        <!-- Inline Micro-Interactive Lab: tool_use.id <-> tool_use_id Pairing Invariant -->
        <ToolIdPairingDemo />
      </div>

      <!-- Focused Engineering Micro-Labs: Prefix KV-Cache Cost & Tool Retry Backoff -->
      <div class="lifecycle-extra-labs reveal-card">
        <TokenBudgetCacheDemo />
        <RetryBackoffDemo />
      </div>

      <!-- Compact 7-Step Quick Reference Table -->
      <div class="linear-section reveal-card">
        <div class="linear-head">
          <div>
            <h3 class="linear-title">全链路七步速查表（点击任意行定位上方物理试验台）</h3>
            <p class="linear-sub">快速对照每一步的物理映射部件、输入状态、主要职责与流转去向。</p>
          </div>
        </div>

        <div class="study-table-wrap">
          <table class="study-table">
            <thead>
              <tr>
                <th>步骤 / 试验台工位</th>
                <th>执行主体</th>
                <th>输入状态</th>
                <th>主要动作</th>
                <th>输出 / 流转去向</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(step, idx) in LIFECYCLE_STEPS"
                :key="step.id"
                class="linear-row"
                :class="{ 'is-current': activeStepIdx === idx }"
                @click="selectStep(idx)"
              >
                <td class="mono step-col-cell">
                  <strong>{{ step.num }}</strong> · {{ step.shortTitle }}
                  <span class="table-part-sub">{{ step.benchPart }}</span>
                </td>
                <td>
                  <span
                    class="mini-actor"
                    :class="step.actor === 'model' ? 'mini-actor--model' : 'mini-actor--harness'"
                  >
                    {{ step.actor === 'model' ? 'Model' : 'Harness' }}
                  </span>
                </td>
                <td>{{ step.inputState }}</td>
                <td>{{ step.whatHappens[0] }}</td>
                <td>{{ step.outputState }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.lifecycle-section {
  background-color: var(--surface-subtle);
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

.golden-banner {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  gap: 18px;
  margin-bottom: 24px;
}

.banner-rule,
.banner-prompt {
  margin: 0;
  min-width: 0;
  max-width: 100%;
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-left-width: 3px;
  border-radius: var(--radius-sm);
  padding: 16px 20px;
}

.banner-rule {
  border-left-color: var(--ink-primary);
}

.banner-prompt {
  border-left-color: var(--accent-primary);
  background-color: var(--synthesis-bg);
}

.rule-badge,
.prompt-label {
  display: inline-block;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  margin-bottom: 6px;
}

.rule-badge {
  color: var(--ink-primary);
}

.prompt-label {
  color: var(--accent-primary);
}

.banner-rule p,
.prompt-quote {
  font-size: 0.92rem;
  line-height: 1.7;
  color: var(--ink-primary);
}

.illustration-note {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--border-subtle);
  font-size: 0.8rem;
  line-height: 1.6;
  color: var(--ink-muted);
}

/* Main interactive flow board */
.flow-board {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: 26px 28px 28px;
  box-shadow: var(--shadow-card);
  margin-bottom: 36px;
  min-width: 0;
  max-width: 100%;
}

.flow-board-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: 12px;
}

.regime-switcher {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.regime-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 40px;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.81rem;
  font-weight: 600;
}

.regime-pill:hover {
  color: var(--ink-primary);
  background-color: var(--surface-subtle);
}

.regime-code {
  font-size: 0.69rem;
  padding: 1px 5px;
  border-radius: 4px;
  background-color: var(--surface-subtle);
  color: var(--ink-muted);
}

.regime-pill.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
}

.regime-pill.is-active .regime-code {
  background-color: rgba(255, 255, 255, 0.16);
  color: #ffffff;
}

.regime-pill.is-alert.is-active {
  background-color: var(--risk-ink);
  border-color: var(--risk-ink);
}

.flow-playback {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.ctrl-btn {
  min-height: 40px;
  padding: 7px 13px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-primary);
  font-size: 0.82rem;
  font-weight: 600;
}

.ctrl-btn:hover:not(:disabled) {
  background-color: var(--surface-subtle);
}

.ctrl-btn:disabled {
  opacity: 0.36;
  cursor: not-allowed;
}

.ctrl-btn--play {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.ctrl-btn--play:hover:not(:disabled) {
  background-color: var(--accent-primary-hover);
  border-color: var(--accent-primary-hover);
  color: #ffffff;
}

/* Status strip */
.replay-status-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 10px;
}

.replay-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.round-badge {
  font-size: 0.72rem;
  font-weight: 700;
  color: #ffffff;
  background-color: var(--ink-primary);
  padding: 3px 9px;
  border-radius: var(--radius-pill);
}

.frame-counter {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.round-name {
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.transition-pill {
  font-size: 0.77rem;
  font-weight: 600;
  color: var(--ink-secondary);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  padding: 3px 11px;
  border-radius: var(--radius-pill);
}

.transition-pill.is-loop {
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
}

.transition-pill.is-bypass {
  color: var(--risk-ink);
  background-color: var(--risk-bg);
  border-color: var(--risk-border);
}

.regime-brief {
  font-size: 0.84rem;
  line-height: 1.62;
  color: var(--ink-secondary);
  margin-bottom: 14px;
}

.regime-brief strong {
  color: var(--ink-primary);
}

/* Compact 7-station selector strip under the Anatomy rig */
.station-index-bar {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 7px;
  margin: 14px 0 20px;
}

.station-pill {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.8rem;
  font-weight: 600;
}

.station-pill:hover {
  border-color: var(--border-strong);
  color: var(--ink-primary);
}

.station-pill.is-visited {
  background-color: var(--surface-subtle);
  border-color: var(--border-strong);
}

.station-pill.is-model {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
  color: var(--accent-primary);
}

.station-pill.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
}

.station-pill.is-model.is-active {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.station-pill-num {
  font-size: 0.7rem;
  opacity: 0.75;
}

/* Deep Inspector */
.step-inspector {
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  padding: 24px 26px;
  min-width: 0;
  max-width: 100%;
}

.inspector-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 18px;
}

.inspector-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.step-tag {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--ink-primary);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-strong);
  padding: 3px 9px;
  border-radius: var(--radius-pill);
}

.round-inline-tag {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 3px 9px;
  border-radius: var(--radius-pill);
}

.actor-tag {
  font-size: 0.75rem;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
}

.actor-tag--harness {
  background-color: var(--ink-primary);
  color: #ffffff;
}

.actor-tag--model {
  background-color: var(--accent-primary);
  color: #ffffff;
}

.phase-tag {
  font-size: 0.8rem;
  color: var(--ink-muted);
}

.inspector-title {
  font-size: clamp(1.16rem, 2vw, 1.36rem);
  font-weight: 700;
}

.inspector-cites-wrap {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
}

.cites-kicker {
  font-size: 0.72rem;
  color: var(--ink-muted);
}

.inspector-cites {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.io-strip {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 28px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  padding: 14px 18px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  margin-bottom: 20px;
  min-width: 0;
  max-width: 100%;
}

.io-cell {
  min-width: 0;
}

.io-label {
  display: block;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--accent-primary);
  margin-bottom: 4px;
}

.io-cell p {
  font-size: 0.88rem;
  line-height: 1.62;
  color: var(--ink-primary);
  overflow-wrap: anywhere;
}

.io-arrow {
  text-align: center;
  font-family: var(--font-mono);
  font-weight: 700;
  color: var(--ink-muted);
}

.inspector-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.85fr);
  gap: 22px;
  align-items: start;
  min-width: 0;
  max-width: 100%;
}

.inspector-main {
  min-width: 0;
  max-width: 100%;
}

/* Live messages[] Stack */
.live-stack-panel {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 16px 18px;
  margin-bottom: 20px;
  min-width: 0;
  max-width: 100%;
}

.stack-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 12px;
}

.stack-title {
  display: block;
  font-size: 0.86rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin-bottom: 3px;
}

.stack-live-note {
  font-size: 0.82rem;
  line-height: 1.58;
  color: var(--ink-secondary);
}

.stack-count {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--ink-muted);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
}

.stack-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stack-msg-item {
  padding: 10px 13px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  border-left-width: 3px;
  background-color: var(--surface-canvas);
  will-change: transform, opacity;
}

.stack-msg--cached {
  background-color: var(--surface-subtle);
  border-left-color: var(--ink-secondary);
}

.stack-msg--existing {
  background-color: var(--surface-card);
  border-left-color: var(--border-strong);
}

.stack-msg--pending {
  background-color: var(--surface-canvas);
  border-style: dashed;
  border-left-style: solid;
  border-left-color: var(--ink-muted);
}

.stack-msg--new,
.stack-msg--offloaded {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
  border-left-color: var(--accent-primary);
}

.stack-msg--gate-reject {
  background-color: var(--risk-bg);
  border-color: var(--risk-border);
  border-left-color: var(--risk-ink);
}

.stack-msg--final {
  background-color: var(--synthesis-bg);
  border-color: var(--accent-primary);
  border-left-color: var(--accent-primary);
}

.stack-msg-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}

.stack-role {
  font-size: 0.71rem;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: var(--ink-primary);
}

.stack-msg--new .stack-role,
.stack-msg--offloaded .stack-role,
.stack-msg--final .stack-role {
  color: var(--accent-primary);
}

.stack-msg--gate-reject .stack-role {
  color: var(--risk-ink);
}

.stack-meta {
  font-size: 0.7rem;
  color: var(--ink-muted);
}

.stack-msg--gate-reject .stack-meta {
  color: var(--risk-ink);
  font-weight: 600;
}

.stack-msg-body {
  font-size: 0.84rem;
  line-height: 1.56;
  color: var(--ink-primary);
  overflow-wrap: anywhere;
}

.detail-heading {
  font-family: var(--font-display);
  font-size: 0.94rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin-bottom: 12px;
}

.mechanics-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mechanics-list li {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  font-size: 0.89rem;
  line-height: 1.72;
  color: var(--ink-secondary);
}

.mech-num {
  font-size: 0.73rem;
  font-weight: 600;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 1px 7px;
  border-radius: 5px;
  margin-top: 4px;
  flex-shrink: 0;
}

/* Scenario & risk side callouts */
.inspector-side {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  max-width: 100%;
}

.scenario-card {
  background-color: var(--synthesis-bg);
  border: 1px solid var(--synthesis-border);
  border-left: 3px solid var(--accent-primary);
  border-radius: var(--radius-sm);
  padding: 16px 18px;
  min-width: 0;
}

.scenario-head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 14px;
}

.scenario-kicker {
  font-size: 0.81rem;
  font-weight: 700;
  color: var(--accent-primary);
}

.scenario-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border-radius: var(--radius-sm);
  background-color: rgba(15, 118, 110, 0.1);
}

.sc-btn {
  border: none;
  background: transparent;
  min-height: 40px;
  padding: 6px 8px;
  border-radius: 6px;
  font-size: 0.79rem;
  font-weight: 600;
  color: #115e59;
}

.sc-btn.is-active {
  background-color: #ffffff;
  color: var(--accent-primary);
  box-shadow: 0 1px 3px rgba(24, 24, 27, 0.08);
}

.scenario-body p {
  font-size: 0.89rem;
  line-height: 1.74;
  color: var(--ink-primary);
}

.risk-card {
  background-color: var(--risk-bg);
  border: 1px solid var(--risk-border);
  border-left: 3px solid #be123c;
  border-radius: var(--radius-sm);
  padding: 16px 18px;
  min-width: 0;
}

.risk-kicker {
  display: block;
  font-size: 0.81rem;
  font-weight: 700;
  color: var(--risk-ink);
  margin-bottom: 6px;
}

.risk-card p {
  font-size: 0.87rem;
  line-height: 1.68;
  color: #881337;
}

/* Wire Protocol JSON Slice with synchronized live line highlights */
.protocol-panel {
  display: grid;
  grid-template-columns: minmax(0, 1.32fr) minmax(0, 0.85fr);
  gap: 20px;
  margin-top: 20px;
  padding: 20px 22px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  min-width: 0;
  max-width: 100%;
}

.protocol-code-col {
  min-width: 0;
  max-width: 100%;
}

.protocol-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.protocol-head-meta {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.protocol-title {
  font-family: var(--font-display);
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.protocol-badge {
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.protocol-pre {
  margin: 0;
  padding: 12px 0;
  border-radius: var(--radius-sm);
  background-color: #18181b;
  color: #d4d4d8;
  font-size: 0.77rem;
  line-height: 1.62;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  max-width: 100%;
  min-width: 0;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.proto-line {
  display: flex;
  gap: 12px;
  padding: 1px 24px 1px 14px;
  border-left: 2.5px solid transparent;
  transition: background-color 220ms ease, border-color 220ms ease, color 220ms ease;
  white-space: pre;
  min-width: max-content;
}

.proto-line.is-lit {
  background-color: rgba(15, 118, 110, 0.24);
  border-left-color: #2dd4bf;
  color: #ffffff;
}

.proto-line.is-gate-lit {
  background-color: rgba(190, 18, 60, 0.26);
  border-left-color: #fb7185;
  color: #ffffff;
}

.proto-ln {
  color: #71717a;
  user-select: none;
  flex-shrink: 0;
}

.proto-line.is-lit .proto-ln {
  color: #5eead4;
}

.proto-line.is-gate-lit .proto-ln {
  color: #fda4af;
}

.protocol-note-col {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
  max-width: 100%;
}

.protocol-note-kicker {
  display: block;
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--accent-primary);
  letter-spacing: 0.04em;
}

.protocol-points {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.protocol-points li {
  font-size: 0.84rem;
  line-height: 1.62;
  color: var(--ink-secondary);
  overflow-wrap: anywhere;
}

.protocol-points strong {
  color: var(--ink-primary);
}

.protocol-points code {
  font-size: 0.78rem;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  padding: 1px 5px;
  border-radius: 4px;
  overflow-wrap: anywhere;
}

.protocol-compat-note {
  padding-top: 10px;
  border-top: 1px solid var(--border-subtle);
  font-size: 0.8rem;
  line-height: 1.62;
  color: var(--ink-muted);
}

/* Extra Inline Micro-Labs Container */
.lifecycle-extra-labs {
  display: flex;
  flex-direction: column;
  gap: 20px;
  margin-bottom: 36px;
  min-width: 0;
  max-width: 100%;
}

.lifecycle-extra-labs :deep(.inline-lab) {
  margin: 0;
}

/* Linear reference section */
.linear-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 14px;
  margin-bottom: 14px;
}

.linear-title {
  font-family: var(--font-display);
  font-size: 1.14rem;
  font-weight: 700;
  margin-bottom: 4px;
}

.linear-sub {
  font-size: 0.86rem;
  color: var(--ink-muted);
}

.linear-row {
  cursor: pointer;
}

.linear-row.is-current {
  background-color: var(--accent-primary-soft);
}

.step-col-cell {
  white-space: nowrap;
}

.table-part-sub {
  display: block;
  font-family: var(--font-sans);
  font-size: 0.74rem;
  font-weight: 400;
  color: var(--ink-muted);
  margin-top: 2px;
}

.mini-actor {
  display: inline-block;
  font-family: var(--font-mono);
  font-size: 0.74rem;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: var(--radius-pill);
}

.mini-actor--harness {
  background-color: var(--surface-subtle);
  color: var(--ink-primary);
  border: 1px solid var(--border-strong);
}

.mini-actor--model {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  border: 1px solid var(--accent-primary-border);
}

@media (max-width: 980px) {
  .golden-banner,
  .inspector-grid,
  .protocol-panel {
    grid-template-columns: 1fr;
  }

  .inspector-cites-wrap {
    align-items: flex-start;
  }

  .station-index-bar {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .station-index-bar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .regime-switcher {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .regime-pill {
    min-height: var(--tap-min);
    justify-content: center;
    padding: 6px 8px;
    font-size: 0.77rem;
  }

  .flow-playback {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .ctrl-btn {
    min-height: var(--tap-min);
    padding: 6px 6px;
    font-size: 0.76rem;
  }

  .flow-board,
  .step-inspector,
  .protocol-panel {
    padding: 16px 14px;
  }

  .io-strip {
    grid-template-columns: 1fr;
  }

  .io-arrow {
    transform: rotate(90deg);
  }
}
</style>
