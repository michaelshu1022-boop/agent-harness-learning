<script setup>
import { ref, computed, nextTick, onUnmounted } from 'vue'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import CiteLink from './CiteLink.vue'
import PiStackAnatomy from './anatomy/PiStackAnatomy.vue'
import PiTreeAnatomy from './anatomy/PiTreeAnatomy.vue'
import {
  PART3_META,
  PART3_POSITIONING,
  PART3_MINIMAL_CORE,
  PART3_LIFECYCLE_MAP,
  PART3_TREE_SESSIONS,
  PART3_EXTENSIONS,
  PART3_MODES_SECTION,
  PART3_MODES,
  PART3_COMPARISON,
} from '../data/part3Data'

// 3.1 Four-layer architecture interactive state (top-down display, default pi-agent-core)
const layersTopDown = computed(() => [...PART3_POSITIONING.layers].reverse())
const selectedLayerId = ref('pi-agent-core')
const headlessMode = ref(false)
const layerDetailRef = ref(null)

// 3.1 Interactive Steering vs Follow-up live timing micro-lab
const queuePhase = ref('idle') // 'idle' | 'llm' | 't1' | 't2' | 'steer_inject' | 'end_turn' | 'followup_pop' | 'done'
const pendingSteering = ref(false)
const pendingFollowup = ref(false)
const queueLog = ref('点击「启动一轮工具批次」，在 T1/T2 执行中途试试注入 Steering 或排入 Follow-up，观察两者生效时机差异。')
let queueTimer = null

const stopQueueLab = () => {
  if (queueTimer) {
    clearTimeout(queueTimer)
    queueTimer = null
  }
}

const advanceQueuePhase = () => {
  if (queuePhase.value === 'llm') {
    queuePhase.value = 't1'
    queueLog.value = '正在执行工具 T1（read）：此时你可以点击「⚡ 注入 Steering」或「⏭ 排入 Follow-up」插队测试。'
    queueTimer = setTimeout(advanceQueuePhase, 1500)
  } else if (queuePhase.value === 't1') {
    queuePhase.value = 't2'
    queueLog.value = pendingSteering.value
      ? '正在执行同批工具 T2（edit）：现行内核（commit 208a2cc 后）不会粗暴腰斩 T2，待整批收口后立即注入 Steering！'
      : '正在执行同批工具 T2（edit）：批次尚未结束，仍可点击按钮注入队列。'
    queueTimer = setTimeout(advanceQueuePhase, 1500)
  } else if (queuePhase.value === 't2') {
    if (pendingSteering.value) {
      queuePhase.value = 'steer_inject'
      pendingSteering.value = false
      queueLog.value = '⚡ 批次完成！Steering 抢在下一轮 LLM 推理前立即注入纠偏指令，扭转后续方向（无需等本轮自然 end_turn）。'
      queueTimer = setTimeout(() => {
        queuePhase.value = 'done'
      }, 2200)
    } else {
      queuePhase.value = 'end_turn'
      queueLog.value = '工具批次完成 → 下一轮模型自然收敛输出 end_turn 并进入空闲态。'
      queueTimer = setTimeout(advanceQueuePhase, 1400)
    }
  } else if (queuePhase.value === 'end_turn') {
    if (pendingFollowup.value) {
      queuePhase.value = 'followup_pop'
      pendingFollowup.value = false
      queueLog.value = '⏭ 检测到代理已自然空闲！Follow-up 队列按顺序弹出新任务，开启下一轮独立循环。'
      queueTimer = setTimeout(() => {
        queuePhase.value = 'done'
      }, 2200)
    } else {
      queuePhase.value = 'done'
      queueLog.value = '本轮自然结束（无插队指令）。可重新启动批次并中途点击 Steering 或 Follow-up 对比。'
    }
  }
}

const startQueueLab = () => {
  stopQueueLab()
  pendingSteering.value = false
  pendingFollowup.value = false
  queuePhase.value = 'llm'
  queueLog.value = 'LLM 推理完成，派发含 2 个工具的批次 [T1, T2]……'
  queueTimer = setTimeout(advanceQueuePhase, 900)
}

const injectSteering = () => {
  if (queuePhase.value === 'idle' || queuePhase.value === 'done') {
    startQueueLab()
  }
  pendingSteering.value = true
  queueLog.value = '⚡ 已按 Enter 注入 Steering！它正在排队等待当前工具批次（T1 → T2）收口，随后立刻抢占下轮推理。'
}

const enqueueFollowup = () => {
  if (queuePhase.value === 'idle' || queuePhase.value === 'done') {
    startQueueLab()
  }
  pendingFollowup.value = true
  queueLog.value = '⏭ 已按 Alt+Enter 排入 Follow-up！它不会打断当前任务，而是静候本轮自然 end_turn 空闲后再顺延启动。'
}

onUnmounted(() => {
  stopQueueLab()
})

const selectedLayer = computed(
  () =>
    PART3_POSITIONING.layers.find((item) => item.id === selectedLayerId.value) ||
    PART3_POSITIONING.layers[1]
)

// 3.3 7-step lifecycle mapping interactive state
const mapViewMode = ref('step') // 'step' | 'table'
const activeMapIdx = ref(0)
const mapDetailRef = ref(null)

const activeMapStep = computed(() => PART3_LIFECYCLE_MAP[activeMapIdx.value])

// 3.4A Tree session interactive state
const selectedTreeNodeId = ref('verified')
const treeDetailRef = ref(null)

const selectedTreeNode = computed(
  () =>
    PART3_TREE_SESSIONS.nodes.find((n) => n.id === selectedTreeNodeId.value) ||
    PART3_TREE_SESSIONS.nodes[PART3_TREE_SESSIONS.nodes.length - 1]
)

const activeBranchPathIds = computed(() => {
  const id = selectedTreeNodeId.value
  if (id === 'root') return ['root']
  if (id === 'diag') return ['root', 'diag']
  if (id === 'fail-a') return ['root', 'diag', 'fail-a']
  if (id === 'side-quest') return ['root', 'diag', 'side-quest']
  if (id === 'fix-b') return ['root', 'diag', 'fix-b']
  return ['root', 'diag', 'fix-b', 'verified']
})

const isNodeOnPath = (id) => activeBranchPathIds.value.includes(id)
const isJsonlLineActive = (nodeId) =>
  nodeId === 'header' || activeBranchPathIds.value.includes(nodeId)

// 3.4C Four operational modes interactive state
const selectedModeId = ref('interactive')
const modeDetailRef = ref(null)

const selectedMode = computed(
  () => PART3_MODES.find((m) => m.id === selectedModeId.value) || PART3_MODES[0]
)

const animatePanel = async (elRef) => {
  await nextTick()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (elRef.value) {
    gsap.fromTo(
      elRef.value,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.38, ease: 'power4.out', clearProps: 'transform,opacity' }
    )
  }
}

const selectLayer = (id) => {
  if (id === selectedLayerId.value) return
  selectedLayerId.value = id
  animatePanel(layerDetailRef)
}

const selectMapStep = (idx) => {
  if (idx === activeMapIdx.value && mapViewMode.value === 'step') return
  activeMapIdx.value = idx
  mapViewMode.value = 'step'
  animatePanel(mapDetailRef)
}

const switchMapView = (mode) => {
  if (mode === mapViewMode.value) return
  mapViewMode.value = mode
  animatePanel(mapDetailRef)
  nextTick(() => ScrollTrigger.refresh())
}

const selectTreeNode = (id) => {
  if (id === selectedTreeNodeId.value) return
  selectedTreeNodeId.value = id
  animatePanel(treeDetailRef)
}

const selectMode = (id) => {
  if (id === selectedModeId.value) return
  selectedModeId.value = id
  animatePanel(modeDetailRef)
}
</script>

<template>
  <section id="part-3" class="section-block part3-section reveal-section">
    <div class="container">
      <header class="section-header">
        <span class="section-eyebrow">{{ PART3_META.eyebrow }}</span>
        <h2 class="section-title">{{ PART3_META.title }}</h2>
        <p class="section-lead">{{ PART3_META.lead }}</p>
      </header>

      <!-- Motto Callout + Inline Sub-section Quick Jumps -->
      <div class="pi-banner reveal-card">
        <div class="editorial-callout pi-banner-motto">
          <span class="motto-badge mono">MINIMAL · TRANSPARENT · SELF-EXTENDING</span>
          <p class="motto-text">{{ PART3_META.motto }}</p>
          <p class="scope-note">{{ PART3_META.scopeNotice }}</p>
        </div>
        <nav class="pi-subnav" aria-label="第三部分小节导览">
          <a href="#pi-architecture" class="subnav-pill">
            <span class="mono">3.1</span> 定位与四层架构
          </a>
          <a href="#pi-minimal-core" class="subnav-pill">
            <span class="mono">3.2</span> 极简提示与四工具
          </a>
          <a href="#pi-lifecycle-map" class="subnav-pill">
            <span class="mono">3.3</span> 映射 7 步执行链路
          </a>
          <a href="#pi-tree-ext-modes" class="subnav-pill">
            <span class="mono">3.4</span> 树状会话·扩展·四模式
          </a>
          <a href="#pi-comparison" class="subnav-pill">
            <span class="mono">3.5</span> 极简派 vs 全功能派
          </a>
        </nav>
      </div>

      <!-- 3.1 Positioning & Four-Layer Architecture -->
      <article id="pi-architecture" class="sub-section reveal-card">
        <div class="sub-header">
          <span class="sub-num mono">3.1</span>
          <div>
            <h3 class="sub-title">定位与四层解耦架构：pi-ai / pi-agent-core / pi-tui / pi-coding-agent</h3>
            <p class="sub-desc">
              Pi 并不是一个单体黑盒 CLI：它的编码代理栈由自下而上职责分离的四层 TypeScript 包构成（所属仓库原为 badlogic/pi-mono，2026 年 4 月起已迁至 earendil-works/pi、npm 包迁至 @earendil-works/*，同仓还另含 pi-web-ui、pi-mom、pi-pods 等扩展包）。点击架构图中的每一层，查看对应的运行机制与边界。
            </p>
          </div>
        </div>

        <div class="block-label-row">
          <span class="epistemic-badge epistemic-badge--source">公开资料事实</span>
          <span class="block-label-hint">Pi 作者的设计动因与一线社区实践观察</span>
        </div>

        <div class="origin-grid stagger-group">
          <div
            v-for="item in PART3_POSITIONING.origins"
            :key="item.sourceId"
            class="origin-entry stagger-item"
          >
            <div class="entry-meta-row">
              <CiteLink :source-id="item.sourceId" />
            </div>
            <h4 class="entry-title">{{ item.title }}</h4>
            <p class="entry-body">{{ item.body }}</p>
          </div>
        </div>

        <!-- Interactive 4-Layer Architecture Explorer + Anatomy 4-Tier Modular Chassis -->
        <div class="arch-explorer">
          <div class="arch-stack-col">
            <div class="explorer-head">
              <span class="mono explorer-kicker">PI-MONO FOUR-LAYER STACK</span>
              <span class="epistemic-badge epistemic-badge--source badge-inline">公开资料事实</span>
              <span class="explorer-hint">点击等轴测抽屉或下方标签检视</span>
            </div>

            <PiStackAnatomy
              :selected-layer-id="selectedLayerId"
              :headless-mode="headlessMode"
              @select-layer="selectLayer"
              @toggle-headless="headlessMode = !headlessMode"
            />

            <div class="arch-stack arch-stack--compact" role="tablist" aria-label="Pi Agent 四层架构">
              <button
                v-for="layer in layersTopDown"
                :key="layer.id"
                type="button"
                role="tab"
                :aria-selected="selectedLayerId === layer.id"
                class="arch-layer-btn arch-layer-btn--mini"
                :class="{
                  'is-selected': selectedLayerId === layer.id,
                  'is-detached-btn': layer.id === 'pi-tui' && headlessMode,
                }"
                @click="selectLayer(layer.id)"
              >
                <span class="arch-layer-top">
                  <span class="arch-order mono">{{ layer.order }}</span>
                  <span class="arch-name mono">{{ layer.name }}</span>
                </span>
                <span class="arch-role">{{ layer.role }}</span>
              </button>
            </div>
          </div>

          <div ref="layerDetailRef" class="arch-detail-col" role="tabpanel">
            <div class="detail-header-split">
              <div>
                <span class="detail-eyebrow mono">{{ selectedLayer.order }} · {{ selectedLayer.position }}</span>
                <h4 class="detail-heading mono">{{ selectedLayer.name }}</h4>
                <p class="detail-subtitle">{{ selectedLayer.role }}</p>
              </div>
              <div class="cite-row">
                <CiteLink
                  v-for="sid in selectedLayer.sourceIds"
                  :key="sid"
                  :source-id="sid"
                  compact
                />
              </div>
            </div>

            <p class="detail-summary">{{ selectedLayer.summary }}</p>

            <div class="mechanism-box">
              <span class="box-kicker mono">MECHANISMS · 主要运行机制</span>
              <ul class="bullet-list">
                <li v-for="(mech, mIdx) in selectedLayer.mechanisms" :key="mIdx">{{ mech }}</li>
              </ul>
            </div>

            <div class="boundary-box">
              <span class="boundary-label mono">BOUNDARY · 严格边界</span>
              <p>{{ selectedLayer.boundaryNote }}</p>
            </div>
          </div>
        </div>

        <!-- Steering vs Follow-up Timing Comparison Strip -->
        <div class="wide-figure queue-timeline-figure">
          <div class="queue-timeline-head">
            <div>
              <div class="inline-badge-row">
                <span class="epistemic-badge epistemic-badge--source badge-inline">公开资料事实</span>
                <span class="mono explorer-kicker">PI-AGENT-CORE · QUEUE TIMING</span>
              </div>
              <h4 class="table-title">{{ PART3_POSITIONING.queueTimeline.title }}</h4>
              <p class="omissions-sub">{{ PART3_POSITIONING.queueTimeline.subtitle }}</p>
            </div>
            <div class="cite-row">
              <CiteLink
                v-for="sid in PART3_POSITIONING.queueTimeline.sourceIds"
                :key="sid"
                :source-id="sid"
                compact
              />
            </div>
          </div>

          <div class="queue-tracks">
            <div
              v-for="track in PART3_POSITIONING.queueTimeline.tracks"
              :key="track.id"
              class="queue-track"
              :class="`is-${track.tone}`"
            >
              <div class="queue-track-meta">
                <span class="queue-track-badge">{{ track.badge }}</span>
                <span class="queue-track-key mono">{{ track.shortcut }}</span>
              </div>
              <ol class="queue-steps">
                <li
                  v-for="(st, sIdx) in track.steps"
                  :key="sIdx"
                  class="queue-step"
                  :class="{ 'is-inject': st.includes('⚡') || st.includes('⏭') }"
                >
                  <span class="queue-step-pill">{{ st }}</span>
                  <span v-if="sIdx < track.steps.length - 1" class="queue-step-arrow" aria-hidden="true">→</span>
                </li>
              </ol>
              <p class="queue-track-note">{{ track.note }}</p>
            </div>
          </div>

          <!-- Playable Steering vs Follow-up Timing Micro-Lab -->
          <div class="queue-lab-box" role="region" aria-label="Steering 与 Follow-up 实时插队微实验">
            <div class="queue-lab-head">
              <div class="queue-lab-actions">
                <button type="button" class="lab-btn lab-btn--run" @click="startQueueLab">
                  ▶ 启动工具批次 (T1 → T2)
                </button>
                <button
                  type="button"
                  class="lab-btn lab-btn--steer"
                  :class="{ 'is-armed': pendingSteering }"
                  @click="injectSteering"
                >
                  ⚡ 注入 Steering (Enter)
                </button>
                <button
                  type="button"
                  class="lab-btn lab-btn--follow"
                  :class="{ 'is-armed': pendingFollowup }"
                  @click="enqueueFollowup"
                >
                  ⏭ 排入 Follow-up (Alt+Enter)
                </button>
              </div>
              <span class="mono queue-lab-state">
                STATE: {{ queuePhase.toUpperCase() }}
              </span>
            </div>

            <div class="queue-lab-rail" aria-hidden="true">
              <span class="lab-node" :class="{ 'is-on': queuePhase === 'llm' }">LLM 推理</span>
              <span class="lab-arrow">→</span>
              <span class="lab-node" :class="{ 'is-on': queuePhase === 't1' }">工具 T1</span>
              <span class="lab-arrow">→</span>
              <span class="lab-node" :class="{ 'is-on': queuePhase === 't2' }">工具 T2</span>
              <span class="lab-arrow">→</span>
              <span
                class="lab-node lab-node--steer"
                :class="{ 'is-on': queuePhase === 'steer_inject', 'is-queued': pendingSteering }"
              >
                ⚡ Steering 抢占
              </span>
              <span class="lab-sep">/</span>
              <span class="lab-node" :class="{ 'is-on': queuePhase === 'end_turn' }">自然 end_turn</span>
              <span class="lab-arrow">→</span>
              <span
                class="lab-node lab-node--follow"
                :class="{ 'is-on': queuePhase === 'followup_pop', 'is-queued': pendingFollowup }"
              >
                ⏭ Follow-up 顺延
              </span>
            </div>

            <p class="queue-lab-log" aria-live="polite">{{ queueLog }}</p>
          </div>
        </div>

        <div class="editorial-callout synthesis-compact">
          <span class="epistemic-badge epistemic-badge--synthesis">综合归纳</span>
          <p class="synthesis-inline-text">{{ PART3_POSITIONING.architectureSynthesis }}</p>
        </div>
      </article>

      <!-- 3.2 Minimal Core: Sub-1000 Token Prompt + 4 Tools + Design by Subtraction -->
      <article id="pi-minimal-core" class="sub-section reveal-card">
        <div class="sub-header">
          <span class="sub-num mono">3.2</span>
          <div>
            <h3 class="sub-title">极简内核：不足千 Token 的系统提示与四原语工具</h3>
            <p class="sub-desc">
              既然现代前沿模型已经在海量代码与命令行任务上经过深度强化学习，Harness 就不该用臃肿的工具包装和隐藏指令去干扰模型注意力。
            </p>
          </div>
        </div>

        <!-- Asymmetric Bento: Prompt Budget (left) + 4 Core Tools 2x2 (right) -->
        <div class="wide-figure minimal-bento">
          <div class="budget-pane">
            <div class="entry-meta-row entry-meta-row--split">
              <span class="epistemic-badge epistemic-badge--source">公开资料事实</span>
              <div class="cite-row">
                <CiteLink
                  v-for="sid in PART3_MINIMAL_CORE.promptBudget.sourceIds"
                  :key="sid"
                  :source-id="sid"
                  compact
                />
              </div>
            </div>

            <div class="budget-metric mono">{{ PART3_MINIMAL_CORE.promptBudget.metric }}</div>
            <p class="budget-label">{{ PART3_MINIMAL_CORE.promptBudget.label }}</p>
            <p class="entry-body">{{ PART3_MINIMAL_CORE.promptBudget.summary }}</p>

            <div class="override-callout">
              <span class="override-tag mono">EXPLICIT OVERRIDE · 显式覆写机制</span>
              <p>{{ PART3_MINIMAL_CORE.promptBudget.overrideNote }}</p>
            </div>
          </div>

          <div class="tools-panel">
            <div class="tools-panel-head tools-panel-head--split">
              <span class="mono explorer-kicker">THE CORE FOUR · 默认仅保留四个基础工具</span>
              <span class="epistemic-badge epistemic-badge--source badge-inline">公开资料事实</span>
            </div>
            <div class="tools-grid stagger-group">
              <div
                v-for="tool in PART3_MINIMAL_CORE.coreTools"
                :key="tool.name"
                class="tool-cell stagger-item"
                :class="{ 'is-bash': tool.name === 'bash' }"
              >
                <div class="tool-cell-top">
                  <span class="tool-name mono">{{ tool.name }}</span>
                  <span class="tool-tag">{{ tool.tag }}</span>
                </div>
                <strong class="tool-role">{{ tool.role }}</strong>
                <p class="tool-detail">{{ tool.detail }}</p>
              </div>
            </div>
            <p class="tools-footnote">{{ PART3_MINIMAL_CORE.extraReadOnlyNote }}</p>
          </div>
        </div>

        <!-- Minimal <1000 Tokens System Prompt Structure Skeleton -->
        <div class="wide-figure skeleton-figure">
          <div class="skeleton-head">
            <div>
              <div class="inline-badge-row">
                <span class="demo-badge">{{ PART3_MINIMAL_CORE.promptSkeleton.badge }}</span>
                <span class="mono explorer-kicker">SYSTEM PROMPT + 4 TOOLS · SKELETON</span>
              </div>
              <h4 class="table-title">{{ PART3_MINIMAL_CORE.promptSkeleton.title }}</h4>
            </div>
            <span class="skeleton-budget-pill mono">合计 &lt; 1,000 tokens</span>
          </div>

          <pre class="skeleton-pre mono" aria-label="Pi 极简系统提示词结构骨架"><code
            v-for="(line, lIdx) in PART3_MINIMAL_CORE.promptSkeleton.lines"
            :key="lIdx"
            class="skeleton-line"
            :class="`is-${line.kind}`"
          >{{ line.text }}</code></pre>

          <p class="skeleton-footnote">{{ PART3_MINIMAL_CORE.promptSkeleton.contrastNote }}</p>
        </div>

        <!-- Intentional Omissions (Hairline Divider Rows) -->
        <div class="omissions-block">
          <div class="table-header-row">
            <div>
              <div class="inline-badge-row">
                <span class="epistemic-badge epistemic-badge--source badge-inline">公开资料事实</span>
              </div>
              <h4 class="table-title">刻意「不做」清单（Design by Subtraction）：精简背后的工程取舍</h4>
              <p class="omissions-sub">
                理解 Pi 的关键不仅在于它做了什么，更在于它明确拒绝把哪些重型能力硬编码进默认内核。
              </p>
            </div>
            <div class="cite-row">
              <CiteLink
                v-for="sid in PART3_MINIMAL_CORE.sourceIds"
                :key="sid"
                :source-id="sid"
                compact
              />
            </div>
          </div>

          <div class="omission-divider-list">
            <div
              v-for="(item, oIdx) in PART3_MINIMAL_CORE.omissions"
              :key="item.feature"
              class="omission-row"
            >
              <div class="omission-left">
                <span class="row-idx mono">0{{ oIdx + 1 }}</span>
                <strong class="omission-title">{{ item.feature }}</strong>
              </div>
              <div class="omission-right">
                <p class="omission-rationale">{{ item.rationale }}</p>
                <p class="omission-tradeoff">{{ item.tradeoff }}</p>
              </div>
            </div>
          </div>
        </div>
      </article>

      <!-- 3.3 Mapping Pi Agent to the 7-Step Execution Lifecycle -->
      <article id="pi-lifecycle-map" class="sub-section reveal-card">
        <div class="sub-header sub-header--split">
          <div class="sub-header-main">
            <span class="sub-num mono">3.3</span>
            <div>
              <h3 class="sub-title">把 Pi Agent 映射回前文 7 步执行链路</h3>
              <p class="sub-desc">
                对照前面讲过的通用 7 步端到端链路，一步步看清：一条提示词进入 Pi 后，哪一层接管、默认怎么跑、哪些重治理环节被刻意留白交给了扩展。
              </p>
            </div>
          </div>

          <div class="map-controls">
            <span class="epistemic-badge epistemic-badge--source badge-inline">公开资料映射 · 附综合取舍</span>
            <a href="#execution-flow" class="back-flow-link">回顾通用 7 步链路 ↑</a>
            <div class="mode-switch" role="group" aria-label="映射视图切换">
              <button
                type="button"
                class="mode-btn"
                :aria-pressed="mapViewMode === 'step'"
                :class="{ 'is-active': mapViewMode === 'step' }"
                @click="switchMapView('step')"
              >
                逐节点拆解
              </button>
              <button
                type="button"
                class="mode-btn"
                :aria-pressed="mapViewMode === 'table'"
                :class="{ 'is-active': mapViewMode === 'table' }"
                @click="switchMapView('table')"
              >
                7 步对照表
              </button>
            </div>
          </div>
        </div>

        <!-- Step Selector Rail -->
        <div v-if="mapViewMode === 'step'" class="map-step-rail" role="tablist" aria-label="选择 7 步链路节点">
          <button
            v-for="(item, idx) in PART3_LIFECYCLE_MAP"
            :key="item.stepNum"
            type="button"
            role="tab"
            :aria-selected="activeMapIdx === idx"
            class="map-step-btn"
            :class="{ 'is-active': activeMapIdx === idx }"
            @click="selectMapStep(idx)"
          >
            <span class="map-step-num mono">STEP {{ item.stepNum }}</span>
            <span class="map-step-name">{{ item.stepTitle.split('与')[0].split('、')[0] }}</span>
          </button>
        </div>

        <!-- Inspector / Full Table Container -->
        <div ref="mapDetailRef">
          <div v-if="mapViewMode === 'step'" class="map-inspector" role="tabpanel">
            <div class="map-inspector-head">
              <div>
                <div class="map-head-badges">
                  <span class="step-tag mono">STEP {{ activeMapStep.stepNum }} / 07</span>
                  <span class="layer-chip mono">{{ activeMapStep.piLayer }}</span>
                  <span class="gov-chip">{{ activeMapStep.governanceStatus }}</span>
                </div>
                <h4 class="map-inspector-title">{{ activeMapStep.stepTitle }}</h4>
              </div>

              <div class="cite-row">
                <CiteLink
                  v-for="sid in activeMapStep.sourceIds"
                  :key="sid"
                  :source-id="sid"
                  compact
                />
              </div>
            </div>

            <div class="map-compare-grid">
              <div class="map-col map-col--general">
                <span class="map-col-label mono">GENERAL HARNESS · 通用链路标准动作</span>
                <p>{{ activeMapStep.generalRole }}</p>
              </div>
              <div class="map-col map-col--pi">
                <span class="map-col-label mono">PI AGENT DEFAULT · Pi 默认开箱执行过程</span>
                <p>{{ activeMapStep.piDefault }}</p>
              </div>
            </div>

            <div class="map-tradeoff-bar">
              <span class="tradeoff-kicker mono">TRADEOFF &amp; EXTENSION · 取舍与扩展补齐方式</span>
              <p>{{ activeMapStep.piTradeoff }}</p>
            </div>

            <div class="map-nav-footer">
              <button
                type="button"
                class="ctrl-btn"
                :disabled="activeMapIdx === 0"
                @click="selectMapStep(activeMapIdx - 1)"
              >
                ← 上一步
              </button>
              <span class="mono map-counter">{{ activeMapStep.stepNum }} / 07</span>
              <button
                type="button"
                class="ctrl-btn"
                @click="selectMapStep(activeMapIdx < PART3_LIFECYCLE_MAP.length - 1 ? activeMapIdx + 1 : 0)"
              >
                {{ activeMapIdx === PART3_LIFECYCLE_MAP.length - 1 ? '回到 Step 01 ↺' : '下一步 →' }}
              </button>
            </div>
          </div>

          <div v-else class="study-table-wrap">
            <table class="study-table">
              <thead>
                <tr>
                  <th>链路步骤</th>
                  <th>对应 Pi 层级</th>
                  <th>Pi 默认执行过程</th>
                  <th>取舍与扩展补齐</th>
                  <th>来源</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in PART3_LIFECYCLE_MAP" :key="row.stepNum">
                  <td>
                    <span class="mono table-step-num">{{ row.stepNum }}</span>
                    <strong>{{ row.stepTitle }}</strong>
                  </td>
                  <td><span class="layer-chip mono">{{ row.piLayer }}</span></td>
                  <td>{{ row.piDefault }}</td>
                  <td>{{ row.piTradeoff }}</td>
                  <td>
                    <div class="cite-row">
                      <CiteLink v-for="sid in row.sourceIds" :key="sid" :source-id="sid" compact />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </article>

      <!-- 3.4 Tree Sessions, Extension System & Four Execution Modes -->
      <article id="pi-tree-ext-modes" class="sub-section reveal-card">
        <div class="sub-header">
          <span class="sub-num mono">3.4</span>
          <div>
            <h3 class="sub-title">树状会话、扩展机制与四种运行模式</h3>
            <p class="sub-desc">
              极简内核之所以能覆盖从个人编码到外部 IDE、CI 管道乃至自建 Agent 产品的全光谱场景，靠的是这三根工程支柱。
            </p>
          </div>
        </div>

        <!-- 3.4A Tree Sessions -->
        <div class="pillar-panel">
          <div class="pillar-panel-head">
            <div>
              <div class="inline-badge-row">
                <span class="epistemic-badge epistemic-badge--source badge-inline">公开资料事实</span>
                <span class="pillar-kicker mono">PILLAR A · TREE-STRUCTURED SESSIONS</span>
              </div>
              <h4 class="pillar-heading">树状会话：像管理 Git 分支一样管理上下文历史</h4>
              <p class="pillar-lead">{{ PART3_TREE_SESSIONS.lead }}</p>
            </div>
            <div class="cite-row">
              <CiteLink
                v-for="sid in PART3_TREE_SESSIONS.sourceIds"
                :key="sid"
                :source-id="sid"
                compact
              />
            </div>
          </div>

          <div class="tree-workbench">
            <div class="tree-canvas-wrap">
              <div class="tree-legend">
                <span class="demo-badge">教学示例场景 · Anatomy 道岔装置</span>
                <span class="tree-legend-item"><i class="t-dot t-dot--active"></i>当前干净主线上下文</span>
                <span class="tree-legend-item"><i class="t-dot t-dot--abandoned"></i>已隔离的踩坑废弃支线</span>
                <span class="tree-legend-item"><i class="t-dot t-dot--side"></i>旁路探索支线</span>
              </div>

              <PiTreeAnatomy
                :nodes="PART3_TREE_SESSIONS.nodes"
                :selected-node-id="selectedTreeNodeId"
                :active-branch-path-ids="activeBranchPathIds"
                @select-node="selectTreeNode"
              />

              <div class="tree-node-pills" role="tablist" aria-label="快捷切换树状会话节点">
                <button
                  v-for="node in PART3_TREE_SESSIONS.nodes"
                  :key="`pill-${node.id}`"
                  type="button"
                  role="tab"
                  :aria-selected="selectedTreeNodeId === node.id"
                  class="tree-pill-btn"
                  :class="[
                    `is-${node.kind}`,
                    {
                      'is-selected': selectedTreeNodeId === node.id,
                      'is-on-path': isNodeOnPath(node.id),
                    },
                  ]"
                  @click="selectTreeNode(node.id)"
                >
                  {{ node.label }}
                </button>
              </div>
            </div>

            <div ref="treeDetailRef" class="tree-inspector">
              <div class="tree-meta-row">
                <span class="mono tree-node-badge">{{ selectedTreeNode.label }}</span>
                <span class="tree-parent mono">parentId: {{ selectedTreeNode.parent }}</span>
              </div>
              <h5 class="tree-detail-title">{{ selectedTreeNode.title }}</h5>
              <p class="tree-detail-desc">{{ selectedTreeNode.desc }}</p>
              <div class="tree-path-box">
                <span class="tree-path-label mono">ASSEMBLED CONTEXT PATH · 模型实际看到的线性路径</span>
                <span class="tree-path-val mono">{{ selectedTreeNode.contextPath }}</span>
              </div>
            </div>
          </div>

          <!-- Minimal JSONL Tree Structure Snippet (Synced with Active Branch) -->
          <div class="jsonl-snippet-box">
            <div class="jsonl-snippet-head">
              <div class="inline-badge-row">
                <span class="demo-badge">教学切片 · id / parentId</span>
                <strong class="jsonl-snippet-title">{{ PART3_TREE_SESSIONS.jsonlSnippet.title }}</strong>
              </div>
              <span class="mono jsonl-path-chip">当前回溯：{{ selectedTreeNode.contextPath }}</span>
            </div>
            <p class="jsonl-snippet-caption">{{ PART3_TREE_SESSIONS.jsonlSnippet.caption }}</p>
            <div class="jsonl-lines mono" role="region" aria-label="JSONL 树状会话文件结构切片">
              <div
                v-for="entry in PART3_TREE_SESSIONS.jsonlSnippet.lines"
                :key="entry.nodeId"
                class="jsonl-line"
                :class="{
                  'is-active': isJsonlLineActive(entry.nodeId),
                  'is-abandoned': entry.nodeId === 'fail-a' && !isJsonlLineActive(entry.nodeId),
                  'is-header': entry.nodeId === 'header',
                }"
              >
                <span class="jsonl-dot" aria-hidden="true">{{ isJsonlLineActive(entry.nodeId) ? '●' : '○' }}</span>
                <span class="jsonl-raw">{{ entry.raw }}</span>
              </div>
            </div>
          </div>

          <div class="ops-divider-list">
            <div v-for="op in PART3_TREE_SESSIONS.operations" :key="op.cmd" class="ops-row">
              <span class="ops-cmd mono">{{ op.cmd }}</span>
              <strong class="ops-title">{{ op.title }}</strong>
              <p class="ops-desc">{{ op.desc }}</p>
            </div>
          </div>
        </div>

        <!-- 3.4B Extension System & Self-Modification -->
        <div class="pillar-panel">
          <div class="pillar-panel-head">
            <div>
              <div class="inline-badge-row">
                <span class="epistemic-badge epistemic-badge--source badge-inline">公开资料事实</span>
                <span class="pillar-kicker mono">PILLAR B · EXTENSIONS &amp; SELF-EXTENSION</span>
              </div>
              <h4 class="pillar-heading">扩展机制：四层可插拔生态与「让代理改造自己」</h4>
              <p class="pillar-lead">{{ PART3_EXTENSIONS.lead }}</p>
            </div>
            <div class="cite-row">
              <CiteLink
                v-for="sid in PART3_EXTENSIONS.sourceIds"
                :key="sid"
                :source-id="sid"
                compact
              />
            </div>
          </div>

          <div class="ext-divider-list">
            <div v-for="ext in PART3_EXTENSIONS.layers" :key="ext.num" class="ext-row">
              <div class="ext-left">
                <span class="row-idx mono">{{ ext.num }}</span>
                <div>
                  <strong class="ext-name">{{ ext.name }}</strong>
                  <span class="ext-loc">{{ ext.location }}</span>
                </div>
              </div>
              <div class="ext-right">
                <p class="ext-cap">{{ ext.capabilities }}</p>
                <p class="ext-self">{{ ext.selfModHighlight }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- 3.4C Four Execution Modes -->
        <div class="pillar-panel">
          <div class="pillar-panel-head">
            <div>
              <div class="inline-badge-row">
                <span class="epistemic-badge epistemic-badge--source badge-inline">公开资料事实</span>
                <span class="pillar-kicker mono">PILLAR C · FOUR EXECUTION MODES</span>
              </div>
              <h4 class="pillar-heading">四种运行模式：同一套 AgentSession 内核，四种宿主形态</h4>
              <p class="pillar-lead">{{ PART3_MODES_SECTION.lead }}</p>
            </div>
            <div class="cite-row">
              <CiteLink
                v-for="sid in PART3_MODES_SECTION.sourceIds"
                :key="sid"
                :source-id="sid"
                compact
              />
            </div>
          </div>

          <div class="modes-tabs" role="tablist" aria-label="Pi 四种运行模式与进程边界">
            <button
              v-for="mode in PART3_MODES"
              :key="mode.id"
              type="button"
              role="tab"
              :aria-selected="selectedModeId === mode.id"
              class="mode-tab-btn"
              :class="{ 'is-active': selectedModeId === mode.id }"
              @click="selectMode(mode.id)"
            >
              <span class="mode-tab-code mono">{{ mode.code }}</span>
              <span class="mode-tab-name">{{ mode.name.split('（')[0] }}</span>
              <span class="mode-tab-tag">{{ mode.tag }}</span>
              <div class="mode-boundary-mini">
                <span class="mb-node">{{ mode.boundaryHost }}</span>
                <span class="mb-arrow mono">{{ mode.boundaryArrow }}</span>
                <span class="mb-node mb-node--kernel mono">{{ mode.boundaryKernel }}</span>
                <span class="mb-hint">{{ mode.boundaryHint }}</span>
              </div>
            </button>
          </div>

          <div ref="modeDetailRef" class="mode-detail-panel" role="tabpanel">
            <div class="mode-detail-top">
              <div>
                <span class="detail-eyebrow mono">{{ selectedMode.code }} · {{ selectedMode.tag }}</span>
                <h5 class="mode-detail-title">{{ selectedMode.name }}</h5>
              </div>
            </div>

            <div class="mode-meta-grid">
              <div class="mode-meta-cell">
                <span class="framing-kicker">进程与运行时形态</span>
                <p>{{ selectedMode.runtimeShape }}</p>
              </div>
              <div class="mode-meta-cell">
                <span class="framing-kicker">输入 / 输出通信协议</span>
                <p>{{ selectedMode.ioProtocol }}</p>
              </div>
            </div>

            <p class="mode-mechanism">
              <strong>主要运转机制：</strong>{{ selectedMode.mechanism }}
            </p>
            <p class="mode-bestfor">
              <strong>典型适用场景：</strong>{{ selectedMode.bestFor }}
            </p>
          </div>
        </div>
      </article>

      <!-- 3.5 Minimalist Pi vs Full-Featured Harnesses -->
      <article id="pi-comparison" class="sub-section reveal-card">
        <div class="sub-header">
          <span class="sub-num mono">3.5</span>
          <div>
            <h3 class="sub-title">极简派 Pi 与全功能派（Claude Code / LangChain DeepAgents）对比</h3>
            <p class="sub-desc">{{ PART3_COMPARISON.lead }}</p>
          </div>
        </div>

        <div class="table-header-row">
          <h4 class="table-title">三种代表性 Agent Harness 路线多维对照</h4>
          <span class="epistemic-badge epistemic-badge--source">公开资料事实对照</span>
        </div>

        <div class="study-table-wrap">
          <table class="study-table comparison-table">
            <thead>
              <tr>
                <th v-for="col in PART3_COMPARISON.columns" :key="col.key">{{ col.label }}</th>
                <th>来源</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in PART3_COMPARISON.rows" :key="row.dimension">
                <td><strong>{{ row.dimension }}</strong></td>
                <td class="col-pi-highlight">{{ row.pi }}</td>
                <td>{{ row.claudeCode }}</td>
                <td>{{ row.deepAgents }}</td>
                <td>
                  <div class="cite-row">
                    <CiteLink v-for="sid in row.sourceIds" :key="sid" :source-id="sid" compact />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Synthesis & Selection Advice -->
        <div class="editorial-callout synthesis-block">
          <div class="entry-meta-row">
            <span class="epistemic-badge epistemic-badge--synthesis">综合归纳 · 架构选型与取舍</span>
          </div>
          <h4 class="synthesis-title">{{ PART3_COMPARISON.synthesis.title }}</h4>
          <p class="synthesis-lead">{{ PART3_COMPARISON.synthesis.lead }}</p>

          <div class="synthesis-divider-list">
            <div
              v-for="(rule, rIdx) in PART3_COMPARISON.synthesis.rules"
              :key="rule.label"
              class="synthesis-divider-row"
            >
              <div class="row-label-col">
                <span class="row-idx mono">0{{ rIdx + 1 }}</span>
                <strong class="point-label">{{ rule.label }}</strong>
              </div>
              <p class="point-text">{{ rule.text }}</p>
            </div>
          </div>

          <div class="closing-insight">
            <p>{{ PART3_COMPARISON.synthesis.closingInsight }}</p>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.part3-section {
  background-color: var(--surface-canvas);
}

/* Intro banner (de-cardified callout + inline subnav) */
.pi-banner {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.95fr);
  gap: 20px 26px;
  align-items: center;
  padding: 18px 0 22px;
  border-top: 1px solid var(--border-subtle);
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: clamp(2.5rem, 5vw, 3.6rem);
  min-width: 0;
  max-width: 100%;
}

.pi-banner-motto {
  margin: 0;
  padding: 6px 14px 6px 18px;
  border-left: 3px solid var(--accent-primary);
  min-width: 0;
}

.motto-badge {
  display: inline-block;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  margin-bottom: 10px;
}

.motto-text {
  font-family: var(--font-display);
  font-size: 1.04rem;
  font-weight: 600;
  color: var(--ink-primary);
  line-height: 1.55;
  margin-bottom: 8px;
}

.scope-note {
  font-size: 0.86rem;
  color: var(--ink-muted);
  line-height: 1.68;
}

.pi-subnav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}

.subnav-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: var(--tap-min);
  padding: 0 14px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  color: var(--ink-secondary);
  font-size: 0.85rem;
  font-weight: 500;
}

.subnav-pill span {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--accent-primary);
}

.subnav-pill:hover {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
  color: var(--ink-primary);
}

/* Sub-section framing */
.sub-section {
  scroll-margin-top: calc(var(--header-height) + 24px);
}

.sub-section + .sub-section {
  margin-top: clamp(3rem, 5.5vw, 4.5rem);
  padding-top: clamp(2.4rem, 4.5vw, 3.6rem);
  border-top: 1px solid var(--border-subtle);
}

.sub-header {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 24px;
}

.sub-header--split {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px 24px;
}

.sub-header-main {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  max-width: 720px;
}

.sub-num {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 46px;
  height: 32px;
  border-radius: var(--radius-sm);
  background-color: var(--ink-primary);
  color: #ffffff;
  font-size: 0.8rem;
  font-weight: 600;
  margin-top: 2px;
}

.sub-title {
  font-size: clamp(1.24rem, 1.9vw, 1.56rem);
  font-weight: 700;
  margin-bottom: 6px;
}

.sub-desc {
  font-size: 0.94rem;
  color: var(--ink-secondary);
  max-width: var(--measure-prose);
}

.block-label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.block-label-hint {
  font-size: 0.84rem;
  color: var(--ink-muted);
}

.entry-meta-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.entry-meta-row--split {
  justify-content: space-between;
  flex-wrap: wrap;
}

.entry-title {
  font-size: 1.03rem;
  font-weight: 700;
  margin-bottom: 8px;
}

.entry-body {
  font-size: 0.93rem;
  line-height: 1.78;
}

.cite-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

/* 3.1 Origins (hairline editorial entries) & 4-Layer Architecture Explorer */
.origin-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px 32px;
  margin-bottom: 26px;
}

.origin-entry {
  min-width: 0;
  padding-top: 16px;
  border-top: 1.5px solid var(--ink-primary);
}

.arch-explorer {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.18fr);
  gap: 22px;
  padding: 22px 24px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  margin-bottom: 22px;
  min-width: 0;
  max-width: 100%;
}

.arch-stack-col {
  min-width: 0;
  max-width: 100%;
}

.explorer-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.explorer-kicker {
  font-size: 0.74rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--accent-primary);
}

.explorer-hint {
  font-size: 0.78rem;
  color: var(--ink-muted);
}

.arch-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.arch-layer-btn {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  min-height: 76px;
  padding: 13px 16px;
  text-align: left;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
}

.arch-layer-btn:hover {
  background-color: var(--surface-hover);
  border-color: var(--border-strong);
}

.arch-layer-btn.is-selected {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary);
  box-shadow: 0 6px 18px -10px rgba(15, 118, 110, 0.35);
}

.arch-layer-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.arch-order {
  font-size: 0.71rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.arch-layer-btn.is-selected .arch-order {
  color: var(--accent-primary);
}

.arch-dep {
  font-size: 0.73rem;
  color: var(--ink-muted);
}

.arch-name {
  font-size: 1rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.arch-role {
  font-size: 0.84rem;
  color: var(--ink-secondary);
}

.arch-detail-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px 22px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  min-width: 0;
  max-width: 100%;
}

.detail-header-split {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.detail-eyebrow {
  display: block;
  font-size: 0.73rem;
  font-weight: 600;
  color: var(--accent-primary);
  margin-bottom: 4px;
}

.detail-heading {
  font-size: 1.32rem;
  font-weight: 700;
  margin-bottom: 4px;
}

.detail-subtitle {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.detail-summary {
  font-size: 0.93rem;
  line-height: 1.76;
}

.mechanism-box {
  padding: 15px 17px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
}

.box-kicker {
  display: block;
  font-size: 0.71rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  color: var(--ink-muted);
  margin-bottom: 10px;
}

.bullet-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.bullet-list li {
  position: relative;
  padding-left: 16px;
  font-size: 0.89rem;
  color: var(--ink-secondary);
  line-height: 1.7;
}

.bullet-list li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0.66em;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--accent-primary);
}

.boundary-box {
  padding: 12px 15px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border-left: 3px solid var(--ink-primary);
}

.boundary-label {
  display: block;
  font-size: 0.71rem;
  font-weight: 600;
  color: var(--ink-primary);
  margin-bottom: 4px;
}

.boundary-box p {
  font-size: 0.87rem;
  line-height: 1.66;
}

.synthesis-compact {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 16px 20px;
  border-left: 3px solid var(--accent-primary);
  background-color: var(--synthesis-bg);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}

.synthesis-inline-text {
  font-size: 0.92rem;
  color: var(--ink-primary);
  line-height: 1.74;
}

/* 3.2 Minimal Core Asymmetric Bento (de-cardified hairline panes) */
.minimal-bento {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.18fr);
  gap: 24px;
  align-items: stretch;
  margin: 0 0 28px;
  min-width: 0;
  max-width: 100%;
}

.budget-pane {
  display: flex;
  flex-direction: column;
  padding: 20px 22px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-top: 2px solid var(--ink-primary);
  min-width: 0;
}

.budget-metric {
  font-size: clamp(2rem, 3.2vw, 2.75rem);
  font-weight: 700;
  color: var(--accent-primary);
  letter-spacing: -0.03em;
  line-height: 1.15;
  margin-top: 4px;
  margin-bottom: 6px;
}

.budget-label {
  font-family: var(--font-display);
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--ink-primary);
  margin-bottom: 14px;
}

.override-callout {
  margin-top: auto;
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  margin-top: 18px;
}

.override-tag {
  display: block;
  font-size: 0.71rem;
  font-weight: 600;
  color: var(--accent-primary);
  margin-bottom: 5px;
}

.override-callout p {
  font-size: 0.87rem;
  color: var(--ink-primary);
  line-height: 1.68;
}

.tools-panel {
  display: flex;
  flex-direction: column;
  padding: 20px 22px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  min-width: 0;
}

.tools-panel-head {
  margin-bottom: 14px;
}

.tools-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px 20px;
  flex: 1;
}

.tool-cell {
  padding: 12px 0 4px;
  border-top: 1.5px solid var(--border-strong);
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.tool-cell.is-bash {
  border-top-color: var(--accent-primary);
}

.tool-cell-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.tool-name {
  font-size: 1rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.tool-cell.is-bash .tool-name {
  color: var(--accent-primary);
}

.tool-tag {
  font-size: 0.72rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  color: var(--ink-secondary);
}

.tool-role {
  font-size: 0.88rem;
  color: var(--ink-primary);
}

.tool-detail {
  font-size: 0.85rem;
  line-height: 1.66;
}

.tools-footnote {
  margin-top: 12px;
  font-size: 0.82rem;
  color: var(--ink-muted);
  line-height: 1.62;
}

/* Intentional Omissions Hairline Rows */
.omissions-block {
  padding: 20px 0 4px;
  border-top: 1px solid var(--border-subtle);
}

.table-header-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
}

.table-title {
  font-size: 1.06rem;
  font-weight: 700;
  margin-bottom: 4px;
}

.omissions-sub {
  font-size: 0.88rem;
  color: var(--ink-muted);
}

.omission-divider-list {
  display: flex;
  flex-direction: column;
}

.omission-row {
  display: grid;
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.35fr);
  gap: 18px 26px;
  padding: 18px 0;
  border-top: 1px solid var(--border-subtle);
}

.omission-left {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.row-idx {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--accent-primary);
  padding-top: 3px;
}

.omission-title {
  font-size: 0.94rem;
  color: var(--ink-primary);
  line-height: 1.5;
}

.omission-right {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.omission-rationale {
  font-size: 0.9rem;
  line-height: 1.72;
}

.omission-tradeoff {
  font-size: 0.84rem;
  line-height: 1.64;
  color: var(--risk-ink);
  background-color: var(--risk-bg);
  border: 1px solid var(--risk-border);
  border-radius: var(--radius-sm);
  padding: 8px 12px;
}

/* 3.3 7-Step Lifecycle Mapping */
.map-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.back-flow-link {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-min);
  padding: 0 12px;
  font-size: 0.84rem;
  font-weight: 600;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-strong);
  color: var(--ink-primary);
}

.back-flow-link:hover {
  border-color: var(--accent-primary);
  color: var(--accent-primary);
}

.mode-switch {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
}

.mode-btn {
  min-height: 38px;
  padding: 0 14px;
  border: none;
  border-radius: 6px;
  background-color: transparent;
  color: var(--ink-secondary);
  font-size: 0.84rem;
  font-weight: 600;
}

.mode-btn.is-active {
  background-color: var(--surface-card);
  color: var(--accent-primary);
  box-shadow: 0 1px 3px rgba(24, 24, 27, 0.08);
}

.map-step-rail {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 18px;
}

.map-step-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-height: 62px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  text-align: left;
}

.map-step-btn:hover {
  border-color: var(--border-strong);
}

.map-step-btn.is-active {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary);
}

.map-step-num {
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.map-step-btn.is-active .map-step-num {
  color: var(--accent-primary);
}

.map-step-name {
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--ink-primary);
  line-height: 1.35;
}

.map-inspector {
  padding: 22px 24px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  min-width: 0;
  max-width: 100%;
}

.map-inspector-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: 18px;
}

.map-head-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.step-tag {
  font-size: 0.72rem;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background-color: var(--ink-primary);
  color: #ffffff;
}

.layer-chip {
  display: inline-block;
  font-size: 0.73rem;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  border: 1px solid var(--accent-primary-border);
}

.gov-chip {
  font-size: 0.75rem;
  font-weight: 500;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--surface-subtle);
  color: var(--ink-secondary);
}

.map-inspector-title {
  font-size: 1.18rem;
  font-weight: 700;
}

.map-compare-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.82fr) minmax(0, 1.18fr);
  gap: 16px;
  margin-bottom: 16px;
}

.map-col {
  padding: 16px 18px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
}

.map-col--general {
  background-color: var(--surface-subtle);
}

.map-col--pi {
  background-color: var(--surface-canvas);
  border-color: var(--accent-primary-border);
}

.map-col-label {
  display: block;
  font-size: 0.71rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  color: var(--ink-muted);
  margin-bottom: 8px;
}

.map-col--pi .map-col-label {
  color: var(--accent-primary);
}

.map-col p {
  font-size: 0.92rem;
  color: var(--ink-primary);
  line-height: 1.74;
}

.map-tradeoff-bar {
  padding: 14px 18px;
  border-radius: var(--radius-md);
  background-color: var(--synthesis-bg);
  border: 1px solid var(--synthesis-border);
  margin-bottom: 18px;
}

.tradeoff-kicker {
  display: block;
  font-size: 0.71rem;
  font-weight: 600;
  color: var(--accent-primary);
  margin-bottom: 5px;
}

.map-tradeoff-bar p {
  font-size: 0.9rem;
  color: var(--ink-primary);
  line-height: 1.72;
}

.map-nav-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ctrl-btn {
  min-height: var(--tap-min);
  padding: 0 16px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-primary);
  font-size: 0.85rem;
  font-weight: 600;
}

.ctrl-btn:hover:not(:disabled) {
  border-color: var(--accent-primary);
  color: var(--accent-primary);
}

.ctrl-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.map-counter {
  font-size: 0.82rem;
  color: var(--ink-muted);
}

.table-step-num {
  display: inline-block;
  margin-right: 6px;
  color: var(--accent-primary);
  font-weight: 600;
}

/* 3.4 Pillars */
.pillar-panel {
  padding: 24px 26px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  min-width: 0;
  max-width: 100%;
}

.pillar-panel + .pillar-panel {
  margin-top: 22px;
}

.pillar-panel-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 20px;
}

.pillar-kicker {
  display: block;
  font-size: 0.73rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--accent-primary);
  margin-bottom: 6px;
}

.pillar-heading {
  font-size: 1.16rem;
  font-weight: 700;
  margin-bottom: 6px;
}

.pillar-lead {
  font-size: 0.92rem;
  max-width: var(--measure-prose);
}

/* 3.4A Interactive Tree Workbench */
.tree-workbench {
  display: grid;
  grid-template-columns: minmax(0, 1.32fr) minmax(0, 0.88fr);
  gap: 20px;
  align-items: stretch;
  margin-bottom: 20px;
}

.tree-canvas-wrap {
  padding: 16px 18px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
  max-width: 100%;
}

.tree-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin-bottom: 8px;
}

.tree-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  color: var(--ink-secondary);
}

.t-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  display: inline-block;
}

.t-dot--active {
  background-color: var(--accent-primary);
}

.t-dot--abandoned {
  background-color: #be123c;
}

.t-dot--side {
  background-color: #71717a;
}

.tree-svg {
  width: 100%;
  height: auto;
  display: block;
}

.tree-edge {
  fill: none;
  stroke: #d4d4d8;
  stroke-width: 2.2;
  transition: stroke 0.25s ease, stroke-width 0.25s ease;
}

.tree-edge--abandoned {
  stroke-dasharray: 5 5;
}

.tree-edge--side {
  stroke-dasharray: 4 4;
}

.tree-edge.is-path {
  stroke: var(--accent-primary);
  stroke-width: 3;
}

.tree-edge--abandoned.is-path {
  stroke: #be123c;
}

.tree-edge--side.is-path {
  stroke: #52525b;
}

.tree-node-group {
  cursor: pointer;
  outline: none;
}

.tree-node-halo {
  fill: transparent;
  transition: fill 0.2s ease;
}

.tree-node-group.is-selected .tree-node-halo {
  fill: rgba(15, 118, 110, 0.14);
}

.tree-node-group.is-abandoned.is-selected .tree-node-halo {
  fill: rgba(190, 18, 60, 0.14);
}

.tree-node-circle {
  fill: #ffffff;
  stroke: #a1a1aa;
  stroke-width: 2;
  transition: fill 0.2s ease, stroke 0.2s ease;
}

.tree-node-group.is-on-path .tree-node-circle {
  stroke: var(--accent-primary);
  fill: var(--accent-primary-soft);
}

.tree-node-group.is-abandoned .tree-node-circle {
  stroke: #be123c;
  fill: #fff1f2;
}

.tree-node-group.is-selected .tree-node-circle {
  fill: var(--accent-primary);
  stroke: var(--accent-primary);
}

.tree-node-group.is-abandoned.is-selected .tree-node-circle {
  fill: #be123c;
  stroke: #be123c;
}

.tree-node-code {
  font-size: 9.5px;
  font-weight: 700;
  fill: var(--ink-primary);
  pointer-events: none;
}

.tree-node-group.is-selected .tree-node-code {
  fill: #ffffff;
}

.tree-node-caption {
  font-size: 11px;
  font-weight: 500;
  fill: var(--ink-secondary);
  pointer-events: none;
}

.tree-node-group.is-selected .tree-node-caption {
  font-weight: 700;
  fill: var(--ink-primary);
}

.tree-click-hint {
  font-size: 0.78rem;
  color: var(--ink-muted);
  text-align: center;
  margin-top: 6px;
}

.tree-inspector {
  padding: 18px 20px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  max-width: 100%;
}

.tree-meta-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.tree-node-badge {
  font-size: 0.74rem;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--ink-primary);
  color: #ffffff;
}

.tree-parent {
  font-size: 0.74rem;
  color: var(--ink-muted);
}

.tree-detail-title {
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.tree-detail-desc {
  font-size: 0.88rem;
  line-height: 1.7;
}

.tree-path-box {
  margin-top: auto;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tree-path-label {
  font-size: 0.69rem;
  font-weight: 600;
  color: var(--accent-primary);
}

.tree-path-val {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.ops-divider-list {
  display: flex;
  flex-direction: column;
}

.ops-row {
  display: grid;
  grid-template-columns: 112px 210px minmax(0, 1fr);
  gap: 14px;
  align-items: baseline;
  padding: 13px 0;
  border-top: 1px solid var(--border-subtle);
}

.ops-cmd {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--accent-primary);
}

.ops-title {
  font-size: 0.9rem;
  color: var(--ink-primary);
}

.ops-desc {
  font-size: 0.88rem;
  line-height: 1.66;
}

/* 3.4B Extensions Divider List */
.ext-divider-list {
  display: flex;
  flex-direction: column;
}

.ext-row {
  display: grid;
  grid-template-columns: minmax(0, 0.82fr) minmax(0, 1.38fr);
  gap: 16px 26px;
  padding: 18px 0;
  border-top: 1px solid var(--border-subtle);
}

.ext-left {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.ext-name {
  display: block;
  font-size: 0.95rem;
  color: var(--ink-primary);
  margin-bottom: 4px;
}

.ext-loc {
  display: block;
  font-size: 0.8rem;
  color: var(--ink-muted);
}

.ext-right {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ext-cap {
  font-size: 0.9rem;
  line-height: 1.72;
}

.ext-self {
  font-size: 0.85rem;
  line-height: 1.66;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  border-radius: var(--radius-sm);
  padding: 8px 12px;
}

/* 3.4C Four Execution Modes */
.modes-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}

.mode-tab-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  min-height: 76px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  text-align: left;
}

.mode-tab-btn:hover {
  border-color: var(--border-strong);
}

.mode-tab-btn.is-active {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary);
}

.mode-tab-code {
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.mode-tab-btn.is-active .mode-tab-code {
  color: var(--accent-primary);
}

.mode-tab-name {
  font-size: 0.94rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.mode-tab-tag {
  font-size: 0.76rem;
  color: var(--ink-muted);
}

.mode-detail-panel {
  padding: 20px 22px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  min-width: 0;
  max-width: 100%;
}

.mode-detail-title {
  font-size: 1.12rem;
  font-weight: 700;
  margin-bottom: 14px;
}

.mode-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 14px;
}

.mode-meta-cell {
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
}

.framing-kicker {
  display: block;
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--ink-muted);
  margin-bottom: 4px;
}

.mode-meta-cell p {
  font-size: 0.88rem;
  color: var(--ink-primary);
  line-height: 1.62;
}

.mode-mechanism,
.mode-bestfor {
  font-size: 0.9rem;
  line-height: 1.72;
  color: var(--ink-secondary);
}

.mode-mechanism {
  margin-bottom: 8px;
}

.mode-mechanism strong,
.mode-bestfor strong {
  color: var(--ink-primary);
}

/* 3.5 Comparison Table & Closing Synthesis */
.col-pi-highlight {
  background-color: rgba(240, 253, 250, 0.58);
  color: var(--ink-primary) !important;
  font-weight: 500;
}

.synthesis-block {
  margin-top: 24px;
  padding: 20px 24px;
  border-left: 3px solid var(--accent-primary);
  background-color: var(--synthesis-bg);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  min-width: 0;
  max-width: 100%;
}

.synthesis-title {
  font-size: 1.14rem;
  font-weight: 700;
  margin-bottom: 8px;
}

.synthesis-lead {
  font-size: 0.94rem;
  margin-bottom: 16px;
}

.synthesis-divider-list {
  display: flex;
  flex-direction: column;
}

.synthesis-divider-row {
  display: grid;
  grid-template-columns: minmax(0, 0.72fr) minmax(0, 1.48fr);
  gap: 14px 24px;
  padding: 16px 0;
  border-top: 1px solid var(--synthesis-border);
}

.row-label-col {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.point-label {
  font-size: 0.94rem;
  color: var(--ink-primary);
}

.point-text {
  font-size: 0.92rem;
  color: var(--ink-primary);
  line-height: 1.74;
}

.closing-insight {
  margin-top: 16px;
  padding: 14px 18px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--synthesis-border);
}

.closing-insight p {
  font-size: 0.92rem;
  font-weight: 500;
  color: var(--ink-primary);
  line-height: 1.76;
}

/* Inline epistemic & teaching badges */
.inline-badge-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.inline-badge-row .pillar-kicker {
  margin-bottom: 0;
}

.badge-inline {
  font-size: 0.7rem;
  padding: 2px 8px;
}

.demo-badge {
  display: inline-flex;
  align-items: center;
  font-size: 0.7rem;
  font-weight: 600;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background-color: var(--surface-subtle);
  color: var(--ink-secondary);
  border: 1px dashed var(--border-strong);
}

.tools-panel-head--split {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

/* 3.1 Steering vs Follow-up Queue Timing Strip */
.queue-timeline-figure {
  padding: 20px 22px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  margin: 0 0 20px;
  min-width: 0;
  max-width: 100%;
}

.queue-timeline-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
}

.queue-tracks {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.queue-track {
  padding: 14px 16px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
}

.queue-track.is-accent {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
}

.queue-track-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.queue-track-badge {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.queue-track.is-accent .queue-track-badge {
  color: var(--accent-primary);
}

.queue-track-key {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--ink-muted);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
}

.queue-steps {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  list-style: none;
  padding: 0;
}

.queue-step {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.queue-step-pill {
  font-size: 0.8rem;
  font-weight: 500;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  color: var(--ink-secondary);
}

.queue-step.is-inject .queue-step-pill {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
  font-weight: 600;
}

.queue-track.is-accent .queue-step.is-inject .queue-step-pill {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
}

.queue-step-arrow {
  font-size: 0.8rem;
  color: var(--ink-muted);
}

.queue-track-note {
  font-size: 0.82rem;
  color: var(--ink-secondary);
  line-height: 1.6;
}

/* 3.2 Minimal System Prompt Skeleton */
.skeleton-figure {
  padding: 20px 22px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  margin: 0 0 28px;
  min-width: 0;
  max-width: 100%;
}

.skeleton-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 14px;
}

.skeleton-budget-pill {
  font-size: 0.76rem;
  font-weight: 700;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 4px 12px;
  border-radius: var(--radius-pill);
}

.skeleton-pre {
  margin: 0;
  padding: 16px 18px;
  border-radius: var(--radius-md);
  background-color: #18181b;
  color: #e4e4e7;
  font-size: 0.8rem;
  line-height: 1.72;
  overflow-x: auto;
  max-width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.skeleton-line {
  display: block;
  white-space: pre;
}

.skeleton-line.is-comment {
  color: #a1a1aa;
  margin-top: 6px;
}

.skeleton-line.is-comment:first-child {
  margin-top: 0;
}

.skeleton-line.is-highlight {
  color: #5eead4;
  font-weight: 600;
}

.skeleton-footnote {
  margin-top: 12px;
  font-size: 0.84rem;
  color: var(--ink-secondary);
  line-height: 1.66;
}

/* 3.4A JSONL Tree Node Snippet */
.jsonl-snippet-box {
  padding: 16px 18px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 20px;
  min-width: 0;
  max-width: 100%;
}

.jsonl-snippet-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 14px;
  margin-bottom: 6px;
}

.jsonl-snippet-head .inline-badge-row {
  margin-bottom: 0;
}

.jsonl-snippet-title {
  font-size: 0.9rem;
  color: var(--ink-primary);
}

.jsonl-path-chip {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 2px 10px;
  border-radius: var(--radius-pill);
}

.jsonl-snippet-caption {
  font-size: 0.82rem;
  color: var(--ink-muted);
  line-height: 1.62;
  margin-bottom: 10px;
}

.jsonl-lines {
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background-color: #18181b;
  color: #a1a1aa;
  font-size: 0.76rem;
  line-height: 1.68;
  overflow-x: auto;
  max-width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.jsonl-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  white-space: pre;
  opacity: 0.5;
  transition: opacity 0.2s ease, color 0.2s ease;
}

.jsonl-line.is-active {
  opacity: 1;
  color: #f4f4f5;
}

.jsonl-line.is-active .jsonl-dot {
  color: #5eead4;
}

.jsonl-line.is-header {
  color: #a1a1aa;
  opacity: 0.82;
}

.jsonl-line.is-abandoned {
  color: #fda4af;
  opacity: 0.55;
  text-decoration: line-through;
}

.jsonl-dot {
  font-size: 0.68rem;
  flex-shrink: 0;
}

/* 3.4C Process Boundary Mini-Diagram inside Mode Cards */
.mode-boundary-mini {
  width: 100%;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--border-strong);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mb-node {
  display: block;
  font-size: 0.73rem;
  font-weight: 600;
  color: var(--ink-primary);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  padding: 3px 8px;
}

.mb-node--kernel {
  color: var(--accent-primary);
  border-color: var(--accent-primary-border);
  background-color: var(--surface-card);
}

.mb-arrow {
  font-size: 0.68rem;
  color: var(--ink-muted);
  padding-left: 4px;
}

.mb-hint {
  font-size: 0.72rem;
  color: var(--ink-muted);
  line-height: 1.45;
  margin-top: 2px;
}

/* Compact stack tabs under Anatomy chassis */
.arch-stack--compact {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.arch-layer-btn--mini {
  min-height: 58px;
  padding: 9px 11px;
}

.arch-layer-btn--mini .arch-name {
  font-size: 0.84rem;
}

.arch-layer-btn--mini .arch-role {
  font-size: 0.74rem;
}

.arch-layer-btn.is-detached-btn {
  opacity: 0.48;
  border-style: dashed;
}

/* Interactive Steering vs Follow-up Queue Timing Micro-Lab */
.queue-lab-box {
  margin-top: 14px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
}

.queue-lab-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.queue-lab-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.lab-btn {
  min-height: 38px;
  padding: 6px 11px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-primary);
  font-size: 0.78rem;
  font-weight: 600;
}

.lab-btn--run {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
}

.lab-btn--steer.is-armed {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.lab-btn--follow.is-armed {
  background-color: var(--surface-subtle);
  border-color: var(--ink-primary);
  color: var(--ink-primary);
}

.queue-lab-state {
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 3px 8px;
  border-radius: var(--radius-pill);
}

.queue-lab-rail {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
}

.lab-node {
  padding: 5px 10px;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--ink-muted);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  transition: background-color 200ms ease, color 200ms ease, border-color 200ms ease, transform 200ms ease;
}

.lab-node.is-on {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
  transform: translateY(-1px);
}

.lab-node--steer.is-queued {
  border-color: var(--accent-primary);
  border-style: dashed;
  color: var(--accent-primary);
}

.lab-node--steer.is-on {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.lab-node--follow.is-queued {
  border-color: var(--ink-primary);
  border-style: dashed;
  color: var(--ink-primary);
}

.lab-arrow,
.lab-sep {
  font-family: var(--font-mono);
  font-size: 0.76rem;
  color: var(--ink-muted);
}

.queue-lab-log {
  font-size: 0.82rem;
  line-height: 1.6;
  color: var(--ink-primary);
}

/* Tree Node Quick-Selector Pills */
.tree-node-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 12px;
}

.tree-pill-btn {
  min-height: 36px;
  padding: 5px 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border-subtle);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.76rem;
  font-weight: 600;
}

.tree-pill-btn.is-on-path {
  border-color: var(--accent-primary-border);
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
}

.tree-pill-btn.is-abandoned.is-on-path,
.tree-pill-btn.is-abandoned.is-selected {
  border-color: var(--risk-border);
  background-color: var(--risk-bg);
  color: var(--risk-ink);
}

.tree-pill-btn.is-selected {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.tree-pill-btn.is-abandoned.is-selected {
  background-color: var(--risk-ink);
  border-color: var(--risk-ink);
  color: #ffffff;
}

/* Responsive Breakpoints */
@media (max-width: 1024px) {
  .pi-banner,
  .arch-explorer,
  .minimal-bento,
  .tree-workbench {
    grid-template-columns: 1fr;
  }

  .pi-subnav {
    justify-content: flex-start;
  }

  .map-step-rail {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .modes-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .arch-explorer,
  .queue-timeline-figure,
  .skeleton-figure,
  .map-inspector,
  .pillar-panel,
  .synthesis-block {
    padding: 16px 14px;
  }

  .origin-grid,
  .tools-grid,
  .map-compare-grid,
  .mode-meta-grid,
  .omission-row,
  .ext-row,
  .ops-row,
  .synthesis-divider-row {
    grid-template-columns: 1fr;
  }

  .arch-stack--compact {
    grid-template-columns: 1fr;
  }

  .map-step-rail {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .modes-tabs {
    grid-template-columns: 1fr;
  }

  .synthesis-compact {
    flex-direction: column;
    gap: 10px;
  }

  .sub-header {
    gap: 12px;
  }
}
</style>
