<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue'
import gsap from 'gsap'
import CiteLink from './CiteLink.vue'
import {
  LIFECYCLE_OVERVIEW,
  LIFECYCLE_SCENARIOS,
  LIFECYCLE_STEPS,
} from '../data/lifecycleData'

const activeStepIdx = ref(0)
const activeScenario = ref('happy') // 'happy' | 'guardrail'
const isPlaying = ref(false)
const showFullLinear = ref(false)
const inspectorRef = ref(null)
const scenarioBoxRef = ref(null)
const pulsePathRef = ref(null)
const flowBoardRef = ref(null)

let playTimer = null
let loopTween = null
let activeDotTween = null

const currentStep = computed(() => LIFECYCLE_STEPS[activeStepIdx.value])

const currentScenarioText = computed(() =>
  activeScenario.value === 'happy'
    ? currentStep.value.scenarioHappy
    : currentStep.value.scenarioGuardrail
)

const isLoopHighlighted = computed(() => activeStepIdx.value >= 1 && activeStepIdx.value <= 5)
const isEndTurnBypassHighlighted = computed(
  () => activeStepIdx.value === 2 || activeStepIdx.value === 5
)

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
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.42, ease: 'power4.out' }
    )
    const bars = inspectorRef.value.querySelectorAll('.slot-bar')
    if (bars.length) {
      gsap.fromTo(
        bars,
        { scaleX: 0.28, opacity: 0.35 },
        {
          scaleX: 1,
          opacity: 1,
          duration: 0.44,
          stagger: 0.045,
          ease: 'power4.out',
          transformOrigin: 'left center',
        }
      )
    }
  }
}

const selectStep = async (idx, fromAuto = false) => {
  if (!fromAuto) stopAutoPlay()
  if (idx < 0 || idx >= LIFECYCLE_STEPS.length) return
  if (idx === activeStepIdx.value && !fromAuto) return
  activeStepIdx.value = idx
  await animateInspector()
}

const nextStep = () => {
  const next = activeStepIdx.value < LIFECYCLE_STEPS.length - 1 ? activeStepIdx.value + 1 : 0
  selectStep(next)
}

const prevStep = () => {
  if (activeStepIdx.value > 0) selectStep(activeStepIdx.value - 1)
}

const toggleAutoPlay = () => {
  if (isPlaying.value) {
    stopAutoPlay()
    return
  }
  isPlaying.value = true
  playTimer = setInterval(() => {
    const next = activeStepIdx.value < LIFECYCLE_STEPS.length - 1 ? activeStepIdx.value + 1 : 0
    selectStep(next, true)
  }, 2900)
}

const switchScenario = async (id) => {
  if (id === activeScenario.value) return
  activeScenario.value = id
  await nextTick()
  if (scenarioBoxRef.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.fromTo(
      scenarioBoxRef.value,
      { opacity: 0.25, y: 8 },
      { opacity: 1, y: 0, duration: 0.34, ease: 'power4.out' }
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
        <span class="section-eyebrow">{{ LIFECYCLE_OVERVIEW.eyebrow }}</span>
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
          <span class="prompt-label mono">贯穿演示样例</span>
          <p class="prompt-quote">{{ LIFECYCLE_OVERVIEW.scenarioPrompt }}</p>
        </div>
      </div>

      <!-- Interactive Flowchart Canvas -->
      <div
        ref="flowBoardRef"
        class="flow-board reveal-card"
        role="region"
        aria-label="Agent Harness 七步端到端执行流程图"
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
            <button
              type="button"
              class="ctrl-btn"
              :disabled="activeStepIdx === 0"
              @click="prevStep"
            >
              ← 上一步
            </button>
            <button
              type="button"
              class="ctrl-btn ctrl-btn--play"
              :aria-pressed="isPlaying"
              @click="toggleAutoPlay"
            >
              {{ isPlaying ? '暂停演练' : '自动单步演示' }}
            </button>
            <button type="button" class="ctrl-btn" @click="nextStep">
              {{ activeStepIdx === LIFECYCLE_STEPS.length - 1 ? '回到起点 ↺' : '下一步 →' }}
            </button>
          </div>
        </div>

        <!-- Upper branch indicator: Model end_turn -> Pre-Completion Gate -->
        <div class="loop-svg-wrap loop-svg-wrap--top" aria-hidden="true">
          <svg viewBox="0 0 980 46" preserveAspectRatio="none" class="loop-svg">
            <path
              d="M 350 42 C 350 10, 770 10, 770 42"
              fill="none"
              :stroke="isEndTurnBypassHighlighted ? '#0f766e' : '#d4d4d8'"
              :stroke-width="isEndTurnBypassHighlighted ? 2.1 : 1.4"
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
                'is-visited': idx < activeStepIdx,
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
              :class="{ 'is-passed': idx < activeStepIdx }"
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
              :stroke-width="isLoopHighlighted ? 2.2 : 1.5"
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
            主闭环回跳：有新 tool_result 待消化 / 终检未通过打回 / 触发压缩或纠偏 → 回到 Step 02 重新组装上下文进入下一轮
          </span>
        </div>

        <!-- Synchronized Deep Step Inspector -->
        <div ref="inspectorRef" class="step-inspector" role="tabpanel">
          <div class="inspector-header">
            <div class="inspector-title-wrap">
              <div class="inspector-badges">
                <span class="step-tag mono">STEP {{ currentStep.num }} / 07</span>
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
            <div class="inspector-cites">
              <CiteLink
                v-for="sid in currentStep.sourceIds"
                :key="sid"
                :source-id="sid"
                compact
              />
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
            <!-- Left: Detailed step-by-step mechanics -->
            <div class="inspector-main">
              <h4 class="detail-heading">这一步内部具体发生了什么</h4>
              <ol class="mechanics-list">
                <li v-for="(item, i) in currentStep.whatHappens" :key="i">
                  <span class="mech-num mono">{{ currentStep.num }}.{{ i + 1 }}</span>
                  <span>{{ item }}</span>
                </li>
              </ol>

              <!-- Context / Pipeline visual bar -->
              <div class="context-meter">
                <div class="meter-head">
                  <span class="meter-title">当前环节载荷 / 处理重心分布示意（概念模型）</span>
                  <span class="meter-sub mono">NO CODE · STATE VIEW</span>
                </div>
                <div class="slots-track">
                  <div
                    v-for="slot in currentStep.contextSlots"
                    :key="slot.name"
                    class="slot-bar"
                    :class="`slot-bar--${slot.state}`"
                    :style="{ flexGrow: slot.weight }"
                  >
                    <span class="slot-name">{{ slot.name }}</span>
                  </div>
                </div>
              </div>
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
      </div>

      <!-- Full 7-Step Linear Reading Reference -->
      <div class="linear-section reveal-card">
        <div class="linear-head">
          <div>
            <h3 class="linear-title">全链路七步顺序速览（点击任意步骤定位上方交互面板）</h3>
            <p class="linear-sub">适合连续通读整条数据流：从用户输入进入 Harness，到多轮循环收敛并最终输出。</p>
          </div>
          <button
            type="button"
            class="expand-btn"
            :aria-expanded="showFullLinear"
            @click="showFullLinear = !showFullLinear"
          >
            {{ showFullLinear ? '收起完整逐条文字' : '展开全部 7 步完整分步说明' }}
          </button>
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

        <div v-if="showFullLinear" class="full-linear-cards">
          <article
            v-for="step in LIFECYCLE_STEPS"
            :key="`full-${step.id}`"
            class="linear-prose-card"
          >
            <div class="linear-prose-top">
              <span class="step-tag mono">STEP {{ step.num }}</span>
              <span
                class="actor-tag"
                :class="step.actor === 'model' ? 'actor-tag--model' : 'actor-tag--harness'"
              >
                {{ step.actorLabel }}
              </span>
              <h4 class="linear-prose-title">{{ step.title }}</h4>
            </div>
            <ol class="mechanics-list mechanics-list--compact">
              <li v-for="(item, i) in step.whatHappens" :key="i">
                <span class="mech-num mono">{{ step.num }}.{{ i + 1 }}</span>
                <span>{{ item }}</span>
              </li>
            </ol>
            <div class="linear-prose-foot">
              <p><strong>正常闭环示例：</strong>{{ step.scenarioHappy }}</p>
              <p><strong>异常/纠偏分支：</strong>{{ step.scenarioGuardrail }}</p>
            </div>
          </article>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.lifecycle-section {
  background-color: var(--surface-subtle);
}

.golden-banner {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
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

/* Main interactive flow board */
.flow-board {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: 28px 30px 32px;
  box-shadow: var(--shadow-elevated);
  margin-bottom: 40px;
}

.flow-board-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: 18px;
}

.flow-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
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
  gap: 8px;
}

.ctrl-btn {
  min-height: var(--tap-min);
  padding: 8px 15px;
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

.ctrl-btn--play:hover {
  background-color: var(--accent-primary-hover);
  border-color: var(--accent-primary-hover);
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
  margin-bottom: 24px;
}

.loop-svg {
  width: 100%;
  height: 40px;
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
  padding: 26px 28px;
}

.inspector-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 20px;
}

.inspector-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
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
  font-size: clamp(1.18rem, 2vw, 1.38rem);
  font-weight: 700;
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
  padding: 16px 18px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  margin-bottom: 22px;
}

.io-label {
  display: block;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--accent-primary);
  margin-bottom: 4px;
}

.io-cell p {
  font-size: 0.89rem;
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

.detail-heading {
  font-family: var(--font-display);
  font-size: 0.96rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin-bottom: 14px;
}

.mechanics-list {
  display: flex;
  flex-direction: column;
  gap: 11px;
  margin-bottom: 22px;
}

.mechanics-list--compact {
  margin-bottom: 16px;
}

.mechanics-list li {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  font-size: 0.9rem;
  line-height: 1.74;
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

/* Context meter */
.context-meter {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 16px 18px;
}

.meter-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.meter-title {
  font-size: 0.83rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.meter-sub {
  font-size: 0.7rem;
  color: var(--ink-muted);
}

.slots-track {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.slot-bar {
  min-width: 96px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  font-size: 0.77rem;
  font-weight: 600;
  text-align: center;
  line-height: 1.3;
  will-change: transform, opacity;
}

.slot-bar--highlight {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  border: 1px solid var(--accent-primary-border);
}

.slot-bar--active {
  background-color: var(--surface-subtle);
  color: var(--ink-primary);
  border: 1px solid var(--border-strong);
}

.slot-bar--pending {
  background-color: var(--surface-canvas);
  color: var(--ink-muted);
  border: 1px dashed var(--border-strong);
}

.slot-bar--model {
  background-color: var(--accent-primary);
  color: #ffffff;
  border: 1px solid var(--accent-primary);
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

/* Linear reference section */
.linear-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 14px;
  margin-bottom: 16px;
}

.linear-title {
  font-family: var(--font-display);
  font-size: 1.2rem;
  font-weight: 700;
  margin-bottom: 4px;
}

.linear-sub {
  font-size: 0.88rem;
  color: var(--ink-muted);
}

.expand-btn {
  min-height: var(--tap-min);
  padding: 8px 16px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-primary);
  font-size: 0.85rem;
  font-weight: 600;
}

.expand-btn:hover {
  background-color: var(--surface-subtle);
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

.full-linear-cards {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 20px;
}

.linear-prose-card {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 22px 24px;
  box-shadow: var(--shadow-card);
}

.linear-prose-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}

.linear-prose-title {
  font-family: var(--font-display);
  font-size: 1.02rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.linear-prose-foot {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 14px;
  border-top: 1px solid var(--border-subtle);
  font-size: 0.87rem;
  line-height: 1.68;
}

.linear-prose-foot p {
  color: var(--ink-secondary);
}

@media (max-width: 980px) {
  .golden-banner,
  .inspector-grid {
    grid-template-columns: 1fr;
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

  .flow-board,
  .step-inspector {
    padding: 18px 16px;
  }

  .io-strip {
    grid-template-columns: 1fr;
  }

  .io-arrow {
    transform: rotate(90deg);
  }

  .expand-btn {
    width: 100%;
  }
}
</style>
