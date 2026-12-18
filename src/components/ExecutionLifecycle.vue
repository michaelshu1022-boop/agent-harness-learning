<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue'
import gsap from 'gsap'
import CiteLink from './CiteLink.vue'
import {
  LIFECYCLE_OVERVIEW,
  LIFECYCLE_SCENARIOS,
  LIFECYCLE_STEPS,
  LIFECYCLE_REPLAY_FRAMES,
  MESSAGES_PROTOCOL_SNIPPET,
} from '../data/lifecycleData'

const activeFrameIdx = ref(0)
const activeScenario = ref('happy') // 'happy' | 'guardrail'
const isPlaying = ref(false)
const inspectorRef = ref(null)
const stackListRef = ref(null)
const scenarioBoxRef = ref(null)
const pulsePathRef = ref(null)
const flowBoardRef = ref(null)

let playTimer = null
let loopTween = null
let activeDotTween = null

const totalFrames = LIFECYCLE_REPLAY_FRAMES.length

const currentFrame = computed(() => LIFECYCLE_REPLAY_FRAMES[activeFrameIdx.value])
const activeStepIdx = computed(() => currentFrame.value.stepIdx)
const currentStep = computed(() => LIFECYCLE_STEPS[activeStepIdx.value])

const currentScenarioText = computed(() =>
  activeScenario.value === 'happy'
    ? currentStep.value.scenarioHappy
    : currentStep.value.scenarioGuardrail
)

const isLoopHighlighted = computed(() => currentFrame.value.highlightLoopBack)
const isEndTurnBypassHighlighted = computed(() => currentFrame.value.highlightBypass)

const visitedStepSet = computed(() => {
  const visited = new Set()
  for (let i = 0; i < activeFrameIdx.value; i++) {
    visited.add(LIFECYCLE_REPLAY_FRAMES[i].stepIdx)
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

const restartActiveDotPulse = async () => {
  if (activeDotTween) {
    activeDotTween.kill()
    activeDotTween = null
  }
  await nextTick()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const dot = flowBoardRef.value?.querySelector('.flow-node.is-active .node-actor-dot')
  if (dot) {
    activeDotTween = gsap.fromTo(
      dot,
      { scale: 1, opacity: 1 },
      {
        scale: 1.5,
        opacity: 0.45,
        duration: 1.1,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      }
    )
  }
}

const animateInspector = async () => {
  await nextTick()
  restartActiveDotPulse()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (inspectorRef.value) {
    gsap.fromTo(
      inspectorRef.value,
      { opacity: 0.4, y: 10 },
      { opacity: 1, y: 0, duration: 0.36, ease: 'power4.out', clearProps: 'transform,opacity' }
    )
  }
  if (stackListRef.value) {
    const items = stackListRef.value.querySelectorAll('.stack-msg-item')
    if (items.length) {
      gsap.fromTo(
        items,
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.38,
          stagger: 0.045,
          ease: 'power4.out',
          clearProps: 'transform,opacity',
        }
      )
    }
  }
}

const selectFrame = async (frameIdx, fromAuto = false) => {
  if (!fromAuto) stopAutoPlay()
  if (frameIdx < 0 || frameIdx >= totalFrames) return
  if (frameIdx === activeFrameIdx.value && !fromAuto) return
  activeFrameIdx.value = frameIdx
  await animateInspector()
}

// Clicking any of the 7 nodes jumps to the best matching frame (preferring current round if available)
const selectStep = (stepIdx) => {
  const curRound = currentFrame.value.round
  let targetIdx = LIFECYCLE_REPLAY_FRAMES.findIndex(
    (f) => f.stepIdx === stepIdx && f.round === curRound
  )
  if (targetIdx === -1) {
    targetIdx = LIFECYCLE_REPLAY_FRAMES.findIndex((f) => f.stepIdx === stepIdx)
  }
  if (targetIdx !== -1) {
    selectFrame(targetIdx)
  }
}

const jumpToRound = (roundNum) => {
  const targetIdx = LIFECYCLE_REPLAY_FRAMES.findIndex((f) => f.round === roundNum)
  if (targetIdx !== -1) {
    selectFrame(targetIdx)
  }
}

const nextFrame = () => {
  const next = activeFrameIdx.value < totalFrames - 1 ? activeFrameIdx.value + 1 : 0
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
    const next = activeFrameIdx.value < totalFrames - 1 ? activeFrameIdx.value + 1 : 0
    selectFrame(next, true)
  }, 3000)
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
  restartActiveDotPulse()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (pulsePathRef.value) {
    loopTween = gsap.to(pulsePathRef.value, {
      strokeDashoffset: -36,
      duration: 2.2,
      repeat: -1,
      ease: 'none',
    })
  }
})

onUnmounted(() => {
  stopAutoPlay()
  if (loopTween) loopTween.kill()
  if (activeDotTween) activeDotTween.kill()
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

      <!-- Golden rule + Scenario prompt asymmetric banner -->
      <div class="golden-banner reveal-card">
        <div class="banner-rule">
          <span class="rule-badge mono">PROPOSE vs DISPOSE</span>
          <p>{{ LIFECYCLE_OVERVIEW.goldenRule }}</p>
        </div>
        <div class="banner-prompt">
          <span class="prompt-label mono">贯穿演示样例 · 教学推演</span>
          <p class="prompt-quote">{{ LIFECYCLE_OVERVIEW.scenarioPrompt }}</p>
          <p class="illustration-note">{{ LIFECYCLE_OVERVIEW.illustrationNote }}</p>
        </div>
      </div>

      <!-- Interactive Flowchart Canvas -->
      <div
        ref="flowBoardRef"
        class="flow-board reveal-card"
        role="region"
        aria-label="Agent Harness 七步端到端执行流程图与两轮循环演示"
      >
        <div class="flow-board-head">
          <div class="flow-legend">
            <span class="legend-chip">
              <i class="dot dot--harness"></i>Harness 确定性控制节点（01 / 02 / 04 / 05 / 06 / 07）
            </span>
            <span class="legend-chip">
              <i class="dot dot--model"></i>Model 概率推理节点（03）
            </span>
            <span class="legend-chip">
              <i class="line-dash"></i>多轮闭环回跳路径（06 → 02）
            </span>
          </div>

          <div class="flow-playback">
            <div class="round-switcher" role="group" aria-label="切换演示轮次">
              <button
                type="button"
                class="round-pill"
                :aria-pressed="currentFrame.round === 1"
                :class="{ 'is-active': currentFrame.round === 1 }"
                @click="jumpToRound(1)"
              >
                Round 1 · 查日志
              </button>
              <button
                type="button"
                class="round-pill"
                :aria-pressed="currentFrame.round === 2"
                :class="{ 'is-active': currentFrame.round === 2 }"
                @click="jumpToRound(2)"
              >
                Round 2 · 终检纠偏
              </button>
            </div>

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
              {{ isPlaying ? '暂停 2 轮演练' : '自动 2 轮演示' }}
            </button>
            <button type="button" class="ctrl-btn" @click="nextFrame">
              {{ activeFrameIdx === totalFrames - 1 ? '重新演练 ↺' : '下一步 →' }}
            </button>
          </div>
        </div>

        <!-- Live 2-Round Status Strip -->
        <div class="replay-status-bar" aria-live="polite">
          <div class="replay-meta">
            <span class="round-badge mono">ROUND {{ currentFrame.round }} / 2</span>
            <span class="frame-counter mono">
              帧 {{ String(activeFrameIdx + 1).padStart(2, '0') }} / {{ totalFrames }}
            </span>
            <span class="round-name">{{ currentFrame.roundTitle }}</span>
          </div>
          <span
            class="transition-pill"
            :class="{
              'is-loop': currentFrame.highlightLoopBack,
              'is-bypass': currentFrame.highlightBypass && !currentFrame.highlightLoopBack,
            }"
          >
            {{ currentFrame.transitionTag }}
          </span>
        </div>

        <!-- Upper branch indicator: Model end_turn -> Pre-Completion Gate -->
        <div class="loop-svg-wrap loop-svg-wrap--top" aria-hidden="true">
          <svg viewBox="0 0 980 46" preserveAspectRatio="none" class="loop-svg">
            <path
              d="M 350 42 C 350 10, 770 10, 770 42"
              fill="none"
              :stroke="isEndTurnBypassHighlighted ? '#0f766e' : '#d4d4d8'"
              :stroke-width="isEndTurnBypassHighlighted ? 2.2 : 1.4"
              stroke-dasharray="5 5"
            />
            <polygon
              points="765,36 775,36 770,44"
              :fill="isEndTurnBypassHighlighted ? '#0f766e' : '#d4d4d8'"
            />
          </svg>
          <span
            class="loop-caption loop-caption--top mono"
            :class="{ 'is-active': isEndTurnBypassHighlighted }"
          >
            分支 B：模型声明 end_turn（候选终稿）→ 跳过工具，直达 Step 06 退出前终检闸门
          </span>
        </div>

        <!-- 7-Node Interactive Pipeline -->
        <div class="flow-nodes-rail" role="tablist" aria-label="选择链路步骤查看详情">
          <template v-for="(step, idx) in LIFECYCLE_STEPS" :key="step.id">
            <button
              type="button"
              role="tab"
              :aria-selected="activeStepIdx === idx"
              class="flow-node"
              :class="{
                'is-active': activeStepIdx === idx,
                'is-visited': visitedStepSet.has(idx) && activeStepIdx !== idx,
                'is-model': step.actor === 'model',
              }"
              @click="selectStep(idx)"
            >
              <span class="node-top">
                <span class="node-num mono">{{ step.num }}</span>
                <span class="node-actor-dot" :title="step.actorLabel"></span>
              </span>
              <span class="node-title">{{ step.shortTitle }}</span>
              <span class="node-role">{{ step.actor === 'model' ? 'Model 推理' : 'Harness 控制' }}</span>
            </button>

            <span
              v-if="idx < LIFECYCLE_STEPS.length - 1"
              class="flow-connector"
              :class="{ 'is-passed': visitedStepSet.has(idx) }"
              aria-hidden="true"
            >
              →
            </span>
          </template>
        </div>

        <!-- Lower loop-back indicator: Step 06 -> Step 02 -->
        <div class="loop-svg-wrap loop-svg-wrap--bottom" aria-hidden="true">
          <svg viewBox="0 0 980 54" preserveAspectRatio="none" class="loop-svg">
            <path
              ref="pulsePathRef"
              d="M 770 4 C 770 44, 210 44, 210 4"
              fill="none"
              :stroke="isLoopHighlighted ? '#0f766e' : '#a1a1aa'"
              :stroke-width="isLoopHighlighted ? 2.4 : 1.5"
              stroke-dasharray="7 5"
            />
            <polygon
              points="205,10 215,10 210,2"
              :fill="isLoopHighlighted ? '#0f766e' : '#a1a1aa'"
            />
          </svg>
          <span
            class="loop-caption loop-caption--bottom mono"
            :class="{ 'is-active': isLoopHighlighted }"
          >
            主闭环回跳：Round 1 有新 tool_result 待消化 / Round 2 终检未过打回补测 → 回到 Step 02 重装上下文进入下一轮
          </span>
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
                <span class="phase-tag">{{ currentStep.phaseRole }}</span>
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
              <span class="io-label mono">IN · 进入本步时的状态</span>
              <p>{{ currentStep.inputState }}</p>
            </div>
            <div class="io-arrow" aria-hidden="true">→</div>
            <div class="io-cell">
              <span class="io-label mono">OUT · 离开本步后的产物</span>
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
                    <span class="stack-title">实时上下文消息栈（Live <code class="mono">messages[]</code> Stack）</span>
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

              <h4 class="detail-heading">这一步内部具体发生了什么</h4>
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

        <!-- Minimal Language-Agnostic Wire Protocol JSON Slice -->
        <div class="protocol-panel">
          <div class="protocol-code-col">
            <div class="protocol-head">
              <span class="protocol-title">{{ MESSAGES_PROTOCOL_SNIPPET.title }}</span>
              <span class="protocol-badge mono">{{ MESSAGES_PROTOCOL_SNIPPET.badge }}</span>
            </div>
            <pre class="protocol-pre"><code class="mono">{{ MESSAGES_PROTOCOL_SNIPPET.code }}</code></pre>
          </div>
          <div class="protocol-note-col">
            <span class="protocol-note-kicker mono">HOW IT WORKS IN CODE · 看懂 3 个关键原语</span>
            <ul class="protocol-points">
              <li>
                <strong>唯一 ID 配对</strong>：模型发出的 <code class="mono">id: "call_01"</code> 与回填的 <code class="mono">tool_use_id</code> 必须严格一致，模型才能对应“哪次调用拿到了什么结果”。
              </li>
              <li>
                <strong>大输出卸载指针</strong>：把 2,400 行原文写进临时文件 <code class="mono">offloaded_to</code>，只把 40 行核心堆栈塞回 <code class="mono">content</code>，既保上下文清爽又可随时按需回读。
              </li>
              <li>
                <strong>终检打回的本质</strong>：拦截 <code class="mono">end_turn</code> 并不需要黑魔法——只是在校验失败时往 <code class="mono">messages[]</code> 末尾追加一条明确反馈并继续下一轮循环。
              </li>
            </ul>
            <p class="protocol-compat-note">{{ MESSAGES_PROTOCOL_SNIPPET.protocolNote }}</p>
          </div>
        </div>
      </div>

      <!-- Compact 7-Step Quick Reference Table (Redundant prose cards removed) -->
      <div class="linear-section reveal-card">
        <div class="linear-head">
          <div>
            <h3 class="linear-title">全链路七步速查表（点击任意行定位上方交互面板）</h3>
            <p class="linear-sub">快速对照每一步的输入状态、核心职责与流转去向。</p>
          </div>
        </div>

        <div class="study-table-wrap">
          <table class="study-table">
            <thead>
              <tr>
                <th>步骤</th>
                <th>执行主体</th>
                <th>输入状态</th>
                <th>核心动作</th>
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
                <td class="mono step-col-cell"><strong>{{ step.num }}</strong> · {{ step.shortTitle }}</td>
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
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 20px 24px;
  box-shadow: var(--shadow-card);
}

.banner-rule {
  border-top: 2.5px solid var(--ink-primary);
}

.banner-prompt {
  border-top: 2.5px solid var(--accent-primary);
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
  padding: 28px 30px 30px;
  box-shadow: var(--shadow-elevated);
  margin-bottom: 36px;
}

.flow-board-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: 14px;
}

.flow-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}

.legend-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 0.8rem;
  color: var(--ink-secondary);
}

.dot {
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.dot--harness {
  background-color: var(--ink-primary);
}

.dot--model {
  background-color: var(--accent-primary);
}

.line-dash {
  display: inline-block;
  width: 18px;
  height: 0;
  border-top: 2px dashed var(--accent-primary);
}

.flow-playback {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.round-switcher {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  gap: 3px;
}

.round-pill {
  border: none;
  background: transparent;
  min-height: 38px;
  padding: 6px 11px;
  border-radius: 6px;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink-secondary);
}

.round-pill:hover {
  color: var(--ink-primary);
}

.round-pill.is-active {
  background-color: var(--surface-card);
  color: var(--accent-primary);
  box-shadow: 0 1px 4px rgba(24, 24, 27, 0.08);
}

.ctrl-btn {
  min-height: var(--tap-min);
  padding: 8px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-primary);
  font-size: 0.84rem;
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

/* 2-Round Live Status Bar */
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
  margin-bottom: 14px;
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
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.transition-pill {
  font-size: 0.78rem;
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

/* Loop SVG paths */
.loop-svg-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.loop-svg-wrap--top {
  margin-bottom: 6px;
}

.loop-svg-wrap--bottom {
  margin-top: 6px;
  margin-bottom: 22px;
}

.loop-svg {
  width: 100%;
  height: 38px;
  display: block;
}

.loop-caption {
  font-size: 0.74rem;
  color: var(--ink-muted);
  text-align: center;
  padding: 3px 12px;
  border-radius: var(--radius-pill);
  transition: color 0.2s ease, background-color 0.2s ease;
}

.loop-caption.is-active {
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
}

/* 7 nodes horizontal rail */
.flow-nodes-rail {
  display: flex;
  align-items: stretch;
  gap: 6px;
}

.flow-node {
  flex: 1 1 0;
  min-width: 0;
  min-height: 82px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  text-align: left;
  padding: 13px 12px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1.5px solid var(--border-subtle);
}

.flow-node:hover {
  border-color: var(--border-strong);
  transform: translateY(-2px);
}

.flow-node.is-visited {
  border-color: var(--border-strong);
  background-color: var(--surface-subtle);
}

.flow-node.is-model {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
}

.flow-node.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  box-shadow: 0 12px 24px -12px rgba(24, 24, 27, 0.45);
  transform: translateY(-2px);
}

.flow-node.is-model.is-active {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
}

.node-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.node-num {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.flow-node.is-active .node-num {
  color: rgba(255, 255, 255, 0.78);
}

.node-actor-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: var(--ink-primary);
  will-change: transform, opacity;
}

.flow-node.is-model .node-actor-dot {
  background-color: var(--accent-primary);
}

.flow-node.is-active .node-actor-dot {
  background-color: #ffffff;
}

.node-title {
  font-family: var(--font-display);
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--ink-primary);
  line-height: 1.3;
}

.flow-node.is-active .node-title {
  color: #ffffff;
}

.node-role {
  font-size: 0.73rem;
  color: var(--ink-muted);
}

.flow-node.is-active .node-role {
  color: rgba(255, 255, 255, 0.78);
}

.flow-connector {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-mono);
  font-size: 0.86rem;
  color: var(--ink-muted);
  opacity: 0.55;
  flex-shrink: 0;
}

.flow-connector.is-passed {
  color: var(--accent-primary);
  opacity: 1;
}

/* Deep Inspector */
.step-inspector {
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  padding: 24px 26px;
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
}

/* Live messages[] Stack */
.live-stack-panel {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 16px 18px;
  margin-bottom: 20px;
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

.stack-msg--new {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
  border-left-color: var(--accent-primary);
}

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

/* Scenario & risk side cards */
.inspector-side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.scenario-card {
  background-color: var(--synthesis-bg);
  border: 1px solid var(--synthesis-border);
  border-radius: var(--radius-md);
  padding: 18px 20px;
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
  border-radius: var(--radius-md);
  padding: 18px 20px;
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

/* Wire Protocol JSON Slice */
.protocol-panel {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 0.85fr);
  gap: 20px;
  margin-top: 20px;
  padding: 20px 22px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
}

.protocol-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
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
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  background-color: #18181b;
  color: #e4e4e7;
  font-size: 0.78rem;
  line-height: 1.6;
  overflow-x: auto;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.protocol-note-col {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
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
}

.protocol-compat-note {
  padding-top: 10px;
  border-top: 1px solid var(--border-subtle);
  font-size: 0.8rem;
  line-height: 1.62;
  color: var(--ink-muted);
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

  .flow-nodes-rail {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .flow-connector,
  .loop-svg {
    display: none;
  }

  .loop-svg-wrap--top {
    margin-bottom: 10px;
  }

  .loop-svg-wrap--bottom {
    margin-top: 10px;
  }
}

@media (max-width: 768px) {
  .flow-nodes-rail {
    grid-template-columns: 1fr;
  }

  .flow-playback {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr;
  }

  .round-switcher {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .round-pill {
    min-height: var(--tap-min);
  }

  .flow-board,
  .step-inspector,
  .protocol-panel {
    padding: 18px 16px;
  }

  .io-strip {
    grid-template-columns: 1fr;
  }

  .io-arrow {
    transform: rotate(90deg);
  }
}
</style>
