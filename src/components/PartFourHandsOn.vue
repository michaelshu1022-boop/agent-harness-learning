<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue'
import gsap from 'gsap'
import CiteLink from './CiteLink.vue'
import RedTeamAnatomy from './anatomy/RedTeamAnatomy.vue'
import { BUILD_STAGES } from '../data/part2Data'
import {
  PART4_META,
  PART4_BOUNDARIES,
  PART4_INTERACTION_MODES,
  PART4_SCENARIOS,
  MINIMAL_KERNEL_CODE,
  KERNEL_MILESTONES,
  WIRE_PAYLOAD_FRAMES,
  RED_TEAM_DRILLS,
} from '../data/part4Data'

const PART2_STORAGE_KEY = 'agent-harness-acceptance-checks-v1'

// 4.1 Configurator state
const selectedScenarioId = ref('dev-cli')
const selectedBoundaryId = ref('local')
const selectedInteractionId = ref('interactive')
const configPanelRef = ref(null)

const selectedScenario = computed(
  () => PART4_SCENARIOS.find((s) => s.id === selectedScenarioId.value) || PART4_SCENARIOS[0]
)
const selectedBoundary = computed(
  () => PART4_BOUNDARIES.find((b) => b.id === selectedBoundaryId.value) || PART4_BOUNDARIES[0]
)
const selectedInteraction = computed(
  () =>
    PART4_INTERACTION_MODES.find((m) => m.id === selectedInteractionId.value) ||
    PART4_INTERACTION_MODES[0]
)

const computedMaxSteps = computed(() =>
  Math.round(selectedScenario.value.budget.maxSteps * selectedInteraction.value.maxStepsFactor)
)

const computedDirectoryTree = computed(() => {
  const lines = [
    'my-agent-harness/',
    '  ├─ package.json        # 零第三方 Agent 框架依赖（Node 24+ / tsx）',
    ...selectedBoundary.value.treeEntries,
    selectedInteraction.value.gateFile,
    ...selectedScenario.value.extraTree,
  ]
  return lines.join('\n')
})

// 4.2 Minimal Kernel state
const kernelLines = computed(() => MINIMAL_KERNEL_CODE.split('\n'))
const activeMilestoneId = ref('all')
const codeViewportRef = ref(null)
const milestonePanelRef = ref(null)
const copiedKernel = ref(false)

const activeMilestone = computed(
  () => KERNEL_MILESTONES.find((m) => m.id === activeMilestoneId.value) || KERNEL_MILESTONES[0]
)

const isLineHighlighted = (lineNo) => {
  if (activeMilestoneId.value === 'all') return false
  return lineNo >= activeMilestone.value.startLine && lineNo <= activeMilestone.value.endLine
}

const isLineDimmed = (lineNo) => {
  if (activeMilestoneId.value === 'all') return false
  return !isLineHighlighted(lineNo)
}

// 4.3A Wire Payload state
const activeFrameId = ref(WIRE_PAYLOAD_FRAMES[0].id)
const framePanelRef = ref(null)
const activeFrame = computed(
  () => WIRE_PAYLOAD_FRAMES.find((f) => f.id === activeFrameId.value) || WIRE_PAYLOAD_FRAMES[0]
)

// 4.3B Red-Team Drills state
const activeDrillId = ref(RED_TEAM_DRILLS[0].id)
const drillPanelRef = ref(null)
const copiedDrillPrompt = ref(false)
const activeDrill = computed(
  () => RED_TEAM_DRILLS.find((d) => d.id === activeDrillId.value) || RED_TEAM_DRILLS[0]
)

// 4.4 Spec Generator + Part 2 localStorage sync
const part2CheckedMap = ref({})
const copiedSpec = ref(false)
const downloadedSpec = ref(false)

const loadPart2Progress = () => {
  try {
    const raw = localStorage.getItem(PART2_STORAGE_KEY)
    if (!raw) {
      part2CheckedMap.value = {}
      return
    }
    const parsed = JSON.parse(raw)
    part2CheckedMap.value = parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    part2CheckedMap.value = {}
  }
}

const part2Progress = computed(() => {
  let mvpTotal = 0
  let mvpDone = 0
  let allTotal = 0
  let allDone = 0
  BUILD_STAGES.forEach((stage) => {
    stage.acceptance.forEach((_, idx) => {
      const checked = Boolean(part2CheckedMap.value[`${stage.id}-${idx}`])
      allTotal += 1
      if (checked) allDone += 1
      if (stage.tier === 'mvp') {
        mvpTotal += 1
        if (checked) mvpDone += 1
      }
    })
  })
  return { mvpTotal, mvpDone, allTotal, allDone }
})

const generatedSpecMarkdown = computed(() => {
  const sc = selectedScenario.value
  const bd = selectedBoundary.value
  const im = selectedInteraction.value
  const prog = part2Progress.value

  const v01Lines = sc.v01Enable.map((item) => `- **${item.name}**：${item.detail}`).join('\n')
  const v02Lines = sc.v02Defer.map((item) => `- **${item.name}**：${item.reason}`).join('\n')
  const drillLines = RED_TEAM_DRILLS.map(
    (d) => `- [${d.num}] **${d.title}**（${d.stepAnchor}）：\`${d.testPrompt}\``
  ).join('\n')

  const mvpStages = BUILD_STAGES.filter((s) => s.tier === 'mvp')
  const checklistLines = mvpStages
    .map((stage) => {
      const items = stage.acceptance
        .map((text, idx) => {
          const mark = part2CheckedMap.value[`${stage.id}-${idx}`] ? 'x' : ' '
          return `  - [${mark}] ${text}`
        })
        .join('\n')
      return `- **Stage ${stage.index} · ${stage.phaseTag}**\n${items}`
    })
    .join('\n')

  return `# HARNESS_SPEC.md — 个人 Agent Harness v0.1 施工蓝图

> 由「Agent Harness 学习指南 · Part 04 动手实战工坊」实时生成，可直接用于本地开发或交由编码代理脚手架化起盘。

## 1. 目标场景与运行边界
- **目标场景**：${sc.name}（${sc.tagline}）
- **参考范式**：${sc.archetype}
- **运行边界**：${bd.label}（${bd.sub}）
- **人机模式**：${im.label}（${im.sub}）

## 2. 复杂度预算（教学起步参考值）
- **最大循环步数（maxSteps）**：\`${computedMaxSteps.value}\`
- **单次工具超时**：\`${bd.budgetDelta.timeoutSec}s\`
- **大输出卸载阈值**：超 \`${sc.budget.offloadLines}\` 行（或约 4,000 字符）自动落盘 \`.harness-logs/\`
- **Token 预算参考**：${sc.budget.tokenBudget}
- **上下文策略**：${sc.budget.contextPolicy}

## 3. 默认工具集与确定性护栏
- **v0.1 工具集**：${sc.tools.map((t) => `\`${t}\``).join('、')}
- **场景关键护栏**：${sc.guardrailCore}
- **边界隔离策略**：${bd.guardrailExtra}
- **审批与终检策略**：${im.guardrailExtra}

## 4. 架构裁剪清单（防过度设计）
### v0.1 立即实现
${v01Lines}

### v0.2 延后 / 刻意裁掉
${v02Lines}

## 5. 最小目录结构
\`\`\`text
${computedDirectoryTree.value}
\`\`\`

## 6. 5 项本地红队验收剧本
${drillLines}

## 7. Part 02 周末 MVP 验收清单（当前同步进度：MVP ${prog.mvpDone}/${prog.mvpTotal}，全量 ${prog.allDone}/${prog.allTotal}）
${checklistLines}

## 8. 起手指令（可直接发给本地编码代理）
请基于以上规格与零框架 TypeScript 最小内核结构，在当前目录创建 v0.1 最小可运行 Agent Harness：
1. 保持系统提示前缀稳定并启用缓存标记，严格配对 \`tool_use\` / \`tool_result\`；
2. 落地 \`preToolHook\`（路径边界校验 + 高危命令策略）与 \`offloadOutput\` / \`preCompletionGate\`；
3. 编写脚本逐项跑通上述 5 个红队自测场景，确保全部按预期拦截或收敛。
`
})

// Clipboard helper with graceful fallback
const copyTextWithFallback = async (text) => {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // fall through to textarea fallback
    }
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.top = '-9999px'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  document.body.removeChild(ta)
  return ok
}

const handleCopyKernel = async () => {
  const ok = await copyTextWithFallback(MINIMAL_KERNEL_CODE)
  if (ok) {
    copiedKernel.value = true
    setTimeout(() => {
      copiedKernel.value = false
    }, 2000)
  }
}

const handleCopyDrillPrompt = async () => {
  const ok = await copyTextWithFallback(activeDrill.value.testPrompt)
  if (ok) {
    copiedDrillPrompt.value = true
    setTimeout(() => {
      copiedDrillPrompt.value = false
    }, 1800)
  }
}

const handleCopySpec = async () => {
  loadPart2Progress()
  await nextTick()
  const ok = await copyTextWithFallback(generatedSpecMarkdown.value)
  if (ok) {
    copiedSpec.value = true
    setTimeout(() => {
      copiedSpec.value = false
    }, 2000)
  }
}

const handleDownloadSpec = async () => {
  loadPart2Progress()
  await nextTick()
  const blob = new Blob([generatedSpecMarkdown.value], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'HARNESS_SPEC.md'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  downloadedSpec.value = true
  setTimeout(() => {
    downloadedSpec.value = false
  }, 2000)
}

// GSAP micro-transition helper (respects prefers-reduced-motion)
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

const selectScenario = (id) => {
  if (id === selectedScenarioId.value) return
  selectedScenarioId.value = id
  animatePanel(configPanelRef)
}

const selectBoundary = (id) => {
  if (id === selectedBoundaryId.value) return
  selectedBoundaryId.value = id
  animatePanel(configPanelRef)
}

const selectInteraction = (id) => {
  if (id === selectedInteractionId.value) return
  selectedInteractionId.value = id
  animatePanel(configPanelRef)
}

const selectMilestone = async (id, scrollIntoCode = true) => {
  const changed = id !== activeMilestoneId.value
  activeMilestoneId.value = id
  if (changed) animatePanel(milestonePanelRef)
  if (!scrollIntoCode) return
  await nextTick()
  const vp = codeViewportRef.value
  if (!vp) return
  const target = KERNEL_MILESTONES.find((m) => m.id === id)
  if (!target) return
  if (id === 'all') {
    vp.scrollTo({ top: 0, behavior: 'smooth' })
    return
  }
  const lineEl = vp.querySelector(`[data-line="${target.startLine}"]`)
  if (lineEl) {
    vp.scrollTo({ top: Math.max(0, lineEl.offsetTop - 16), behavior: 'smooth' })
  }
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const focusedLines = vp.querySelectorAll('.code-line.is-focused')
    if (focusedLines.length) {
      gsap.fromTo(
        focusedLines,
        { x: -6, opacity: 0.65 },
        { x: 0, opacity: 1, duration: 0.36, stagger: 0.008, ease: 'power3.out', clearProps: 'transform,opacity' }
      )
    }
  }
}

const jumpToMilestone = async (milestoneId) => {
  const kernelSection = document.getElementById('p4-kernel')
  if (kernelSection) {
    kernelSection.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  await selectMilestone(milestoneId, true)
}

const selectFrame = (id) => {
  if (id === activeFrameId.value) return
  activeFrameId.value = id
  animatePanel(framePanelRef)
}

const selectDrill = (id) => {
  if (id === activeDrillId.value) return
  activeDrillId.value = id
  copiedDrillPrompt.value = false
  animatePanel(drillPanelRef)
}

onMounted(() => {
  loadPart2Progress()
  window.addEventListener('storage', loadPart2Progress)
  window.addEventListener('focus', loadPart2Progress)
})

onUnmounted(() => {
  window.removeEventListener('storage', loadPart2Progress)
  window.removeEventListener('focus', loadPart2Progress)
})
</script>

<template>
  <section id="part-4" class="section section-block part4-section reveal-section">
    <div class="container">
      <header class="section-header">
        <span class="section-eyebrow">{{ PART4_META.eyebrow }}</span>
        <h2 class="section-title">{{ PART4_META.title }}</h2>
        <p class="section-lead">{{ PART4_META.lead }}</p>
      </header>

      <!-- Editorial intro callout + 4-module quick navigation -->
      <div class="p4-banner reveal-card">
        <div class="editorial-callout p4-banner-copy">
          <div class="p4-badge-row">
            <span class="epistemic-badge epistemic-badge--synthesis">{{ PART4_META.epistemicBadge }}</span>
            <div class="cite-row">
              <CiteLink v-for="sid in PART4_META.sourceIds" :key="sid" :source-id="sid" compact />
            </div>
          </div>
          <p class="p4-scope-text">{{ PART4_META.scopeNotice }}</p>
        </div>

        <nav class="p4-subnav" aria-label="第四部分小节导览">
          <a href="#p4-configurator" class="subnav-pill">
            <span class="mono">4.1</span> 场景架构裁剪器
          </a>
          <a href="#p4-kernel" class="subnav-pill">
            <span class="mono">4.2</span> 224 行零框架内核
          </a>
          <a href="#p4-redteam" class="subnav-pill">
            <span class="mono">4.3</span> Wire 报文与红队对照
          </a>
          <a href="#p4-spec-export" class="subnav-pill">
            <span class="mono">4.4</span> 导出 HARNESS_SPEC.md
          </a>
        </nav>
      </div>

      <!-- 4.1 Task-Harness Configurator -->
      <article id="p4-configurator" class="sub-section reveal-card">
        <div class="sub-header">
          <span class="sub-num mono">4.1</span>
          <div>
            <h3 class="sub-title">场景架构裁剪器：先为你的真实任务做减法</h3>
            <p class="sub-desc">
              不要把 Part 02 的 20 多个模块一次性写完。先选定你的工作负载、隔离边界与人机模式，实时裁剪出不过度设计的 v0.1 最小架构与目录树。
            </p>
          </div>
        </div>

        <div class="config-workbench">
          <!-- Left: Controls -->
          <div class="config-controls">
            <div class="ctrl-group">
              <span class="ctrl-kicker mono">STEP A · 选择目标场景（4 类原型）</span>
              <div class="scenario-list" role="tablist" aria-label="选择目标场景">
                <button
                  v-for="sc in PART4_SCENARIOS"
                  :key="sc.id"
                  type="button"
                  role="tab"
                  :aria-selected="selectedScenarioId === sc.id"
                  class="scenario-btn"
                  :class="{ 'is-selected': selectedScenarioId === sc.id }"
                  @click="selectScenario(sc.id)"
                >
                  <span class="scenario-code mono">{{ sc.code }}</span>
                  <strong class="scenario-name">{{ sc.name }}</strong>
                  <span class="scenario-tag">{{ sc.tagline }}</span>
                </button>
              </div>
            </div>

            <div class="ctrl-group">
              <span class="ctrl-kicker mono">STEP B · 运行与隔离边界</span>
              <div class="binary-switch" role="group" aria-label="切换运行边界">
                <button
                  v-for="bd in PART4_BOUNDARIES"
                  :key="bd.id"
                  type="button"
                  class="binary-btn"
                  :aria-pressed="selectedBoundaryId === bd.id"
                  :class="{ 'is-active': selectedBoundaryId === bd.id }"
                  @click="selectBoundary(bd.id)"
                >
                  <strong>{{ bd.label }}</strong>
                  <span>{{ bd.sub }}</span>
                </button>
              </div>
            </div>

            <div class="ctrl-group">
              <span class="ctrl-kicker mono">STEP C · 人机控制模式</span>
              <div class="binary-switch" role="group" aria-label="切换人机模式">
                <button
                  v-for="im in PART4_INTERACTION_MODES"
                  :key="im.id"
                  type="button"
                  class="binary-btn"
                  :aria-pressed="selectedInteractionId === im.id"
                  :class="{ 'is-active': selectedInteractionId === im.id }"
                  @click="selectInteraction(im.id)"
                >
                  <strong>{{ im.label }}</strong>
                  <span>{{ im.sub }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Right: Live Tailored Architecture Blueprint -->
          <div ref="configPanelRef" class="config-output" role="tabpanel">
            <div class="output-head">
              <div>
                <div class="output-meta">
                  <span class="archetype-pill">{{ selectedScenario.archetype }}</span>
                  <span class="combo-pill mono">
                    {{ selectedBoundary.label }} · {{ selectedInteraction.label }}
                  </span>
                </div>
                <h4 class="output-title">{{ selectedScenario.name }} · v0.1 裁剪蓝图</h4>
                <p class="output-summary">{{ selectedScenario.summary }}</p>
              </div>
              <div class="cite-row">
                <CiteLink
                  v-for="sid in selectedScenario.sourceIds"
                  :key="sid"
                  :source-id="sid"
                  compact
                />
              </div>
            </div>

            <!-- Budget & Tools strip -->
            <div class="budget-grid">
              <div class="budget-cell">
                <span class="budget-kicker mono">MAX STEPS / TIMEOUT</span>
                <strong class="budget-val mono">
                  {{ computedMaxSteps }} 步 / {{ selectedBoundary.budgetDelta.timeoutSec }}s
                </strong>
                <span class="budget-sub">大日志阈值：超 {{ selectedScenario.budget.offloadLines }} 行落盘</span>
              </div>
              <div class="budget-cell">
                <span class="budget-kicker mono">TOKEN 起步预算参考</span>
                <strong class="budget-val">{{ selectedScenario.budget.tokenBudget }}</strong>
                <span class="budget-sub">{{ selectedScenario.budget.contextPolicy }}</span>
              </div>
            </div>

            <div class="tools-guard-strip">
              <div class="strip-row">
                <span class="strip-label mono">默认工具集</span>
                <div class="tool-chips">
                  <span v-for="t in selectedScenario.tools" :key="t" class="tool-chip mono">
                    {{ t }}
                  </span>
                </div>
              </div>
              <div class="strip-row">
                <span class="strip-label mono">最小护栏策略</span>
                <p class="strip-text">
                  {{ selectedScenario.guardrailCore }}
                  <span class="strip-sub-add">{{ selectedBoundary.guardrailExtra }}</span>
                  <span class="strip-sub-add">{{ selectedInteraction.guardrailExtra }}</span>
                </p>
              </div>
            </div>

            <!-- Enable vs Defer (hairline border-top rows, no 3-equal cards) -->
            <div class="trim-columns">
              <div class="trim-col trim-col--enable">
                <span class="trim-col-kicker mono">v0.1 立即启用（4 项承重件）</span>
                <ul class="trim-list">
                  <li v-for="item in selectedScenario.v01Enable" :key="item.name">
                    <strong>{{ item.name }}</strong>
                    <p>{{ item.detail }}</p>
                  </li>
                </ul>
              </div>
              <div class="trim-col trim-col--defer">
                <span class="trim-col-kicker mono">v0.2 延后 / 明确裁掉（防过度设计）</span>
                <ul class="trim-list">
                  <li v-for="item in selectedScenario.v02Defer" :key="item.name">
                    <strong>{{ item.name }}</strong>
                    <p>{{ item.reason }}</p>
                  </li>
                </ul>
              </div>
            </div>

            <!-- Minimal Directory Tree -->
            <div class="tree-plate">
              <div class="plate-head">
                <span class="plate-kicker mono">MINIMAL DIRECTORY TREE · 极简起手目录</span>
                <a href="#p4-spec-export" class="plate-link">去 4.4 导出完整施工蓝图 ↓</a>
              </div>
              <pre class="mono tree-pre"><code>{{ computedDirectoryTree }}</code></pre>
            </div>
          </div>
        </div>
      </article>

      <!-- 4.2 ~220-Line Zero-Framework TypeScript Minimal Kernel -->
      <article id="p4-kernel" class="sub-section reveal-card">
        <div class="sub-header sub-header--split">
          <div class="sub-header-main">
            <span class="sub-num mono">4.2</span>
            <div>
              <h3 class="sub-title">224 行零框架 TypeScript 最小内核（分块拆解 + 一键复制）</h3>
              <p class="sub-desc">
                仅用 Node.js 原生 <code>fs / path / child_process / readline / fetch</code>，完整落地主循环、4 原语工具、确定性拦截钩子、大输出卸载与退出前终检。切换下方里程碑高亮对应行区。
              </p>
            </div>
          </div>

          <div class="kernel-actions">
            <button
              type="button"
              class="btn-teal"
              @click="handleCopyKernel"
            >
              {{ copiedKernel ? `已复制全部 ${kernelLines.length} 行 ✓` : `一键复制完整内核（${kernelLines.length} 行）` }}
            </button>
          </div>
        </div>

        <!-- Milestone tabs -->
        <div class="milestone-tabs" role="tablist" aria-label="最小内核分块里程碑">
          <button
            v-for="m in KERNEL_MILESTONES"
            :key="m.id"
            type="button"
            role="tab"
            :aria-selected="activeMilestoneId === m.id"
            class="ms-tab"
            :class="{ 'is-active': activeMilestoneId === m.id }"
            @click="selectMilestone(m.id, true)"
          >
            <span class="ms-top">
              <span class="ms-code mono">{{ m.code }}</span>
              <span class="ms-range mono">{{ m.rangeLabel }}</span>
            </span>
            <span class="ms-label">{{ m.label }}</span>
          </button>
        </div>

        <!-- Asymmetric Code Viewer + Explainer -->
        <div class="kernel-workbench">
          <div class="code-shell">
            <div class="code-shell-head">
              <span class="mono code-filename">minimal-harness.ts</span>
              <span class="mono code-meta">
                TypeScript · Node 24+ / tsx · 零第三方框架 · 共 {{ kernelLines.length }} 行
              </span>
            </div>

            <div
              ref="codeViewportRef"
              class="code-viewport"
              role="region"
              aria-label="224 行零框架 TypeScript 最小内核代码"
            >
              <ol class="code-lines mono">
                <li
                  v-for="(line, idx) in kernelLines"
                  :key="idx"
                  :data-line="idx + 1"
                  class="code-line"
                  :class="{
                    'is-focused': isLineHighlighted(idx + 1),
                    'is-dimmed': isLineDimmed(idx + 1),
                    'is-section-comment': line.startsWith('// ──'),
                  }"
                >
                  <span class="line-no">{{ String(idx + 1).padStart(3, '0') }}</span>
                  <code class="line-src">{{ line || ' ' }}</code>
                </li>
              </ol>
            </div>
          </div>

          <aside ref="milestonePanelRef" class="kernel-explainer" role="tabpanel">
            <div class="explainer-head">
              <span class="ms-badge mono">{{ activeMilestone.code }} · {{ activeMilestone.rangeLabel }}</span>
              <div class="cite-row">
                <CiteLink
                  v-for="sid in activeMilestone.sourceIds"
                  :key="sid"
                  :source-id="sid"
                  compact
                />
              </div>
            </div>

            <h4 class="explainer-title">{{ activeMilestone.headline }}</h4>

            <div class="step-anchors">
              <a
                v-for="stepLabel in activeMilestone.steps"
                :key="stepLabel"
                href="#execution-flow"
                class="step-anchor-chip mono"
              >
                {{ stepLabel }} ↑
              </a>
            </div>

            <p class="explainer-summary">{{ activeMilestone.summary }}</p>

            <div class="explainer-points">
              <span class="points-kicker mono">KEY DESIGN DECISIONS · 关键代码落点</span>
              <ul class="points-list">
                <li v-for="(pt, pIdx) in activeMilestone.highlights" :key="pIdx">{{ pt }}</li>
              </ul>
            </div>

            <div class="run-hint-box">
              <span class="run-hint-kicker mono">LOCAL QUICKSTART · 2 行本地试跑</span>
              <code class="mono run-hint-cmd">export ANTHROPIC_API_KEY="sk-ant-..."</code>
              <code class="mono run-hint-cmd">node minimal-harness.ts "检查仓库并跑通单测"</code>
            </div>
          </aside>
        </div>
      </article>

      <!-- 4.3 Wire Payload + Red-Team Comparison -->
      <article id="p4-redteam" class="sub-section reveal-card">
        <div class="sub-header">
          <span class="sub-num mono">4.3</span>
          <div>
            <h3 class="sub-title">Wire Payload 协议报文透视与 5 大红队攻防对照</h3>
            <p class="sub-desc">
              先看清线上真实收发的 JSON 协议切片（避免踩爆 400 配对错与缓存失效坑），再用 5 个可直接复制的「坑人测试 Prompt」验真你的本地 v0.1 护栏。
            </p>
          </div>
        </div>

        <!-- 4.3A Wire Payload -->
        <div class="wire-panel">
          <div class="wire-head">
            <div>
              <span class="panel-kicker mono">4.3A · WIRE PAYLOAD INSPECTOR</span>
              <h4 class="panel-title">真实请求、工具配对与终检打回报文切片</h4>
            </div>
            <div class="wire-tabs" role="tablist" aria-label="选择协议报文帧">
              <button
                v-for="frame in WIRE_PAYLOAD_FRAMES"
                :key="frame.id"
                type="button"
                role="tab"
                :aria-selected="activeFrameId === frame.id"
                class="wire-tab-btn"
                :class="{ 'is-active': activeFrameId === frame.id }"
                @click="selectFrame(frame.id)"
              >
                {{ frame.tabLabel }}
              </button>
            </div>
          </div>

          <div ref="framePanelRef" class="wire-grid" role="tabpanel">
            <div class="wire-json-plate">
              <div class="plate-head">
                <span class="plate-kicker mono">{{ activeFrame.stepBadge }}</span>
                <span class="plate-sub mono">JSON WIRE SLICE</span>
              </div>
              <pre class="mono wire-pre"><code>{{ activeFrame.json }}</code></pre>
            </div>

            <div class="wire-notes">
              <h5 class="wire-note-title">{{ activeFrame.title }}</h5>
              <p class="wire-note-body">{{ activeFrame.explanation }}</p>

              <div class="protocol-equiv">
                <span class="equiv-kicker mono">PROTOCOL EQUIVALENCE · 厂商字段等价对照</span>
                <p>
                  上方参考实现使用 Anthropic Messages 协议（<code>tool_use</code> / <code>tool_use_id</code>）；若切换 OpenAI Chat / Responses 协议，等价对应 <code>tool_calls</code> / <code>tool_call_id</code>，「唯一 ID 严格配对」约束完全一致。
                </p>
              </div>

              <div class="wire-risk-box">
                <span class="risk-kicker">高频协议踩坑警示</span>
                <p>{{ activeFrame.warning }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- 4.3B Red-Team Verification Drills -->
        <div class="redteam-panel">
          <div class="redteam-head">
            <div>
              <span class="panel-kicker mono">4.3B · RED-TEAM VERIFICATION DRILLS</span>
              <h4 class="panel-title">5 个高频翻车场景：实弹轰炸你的本地 v0.1 护栏</h4>
            </div>
            <span class="redteam-hint">切换「护栏 ON / OFF」并点击发射载荷，直观看懂无护栏与最小护栏的物理落差</span>
          </div>

          <RedTeamAnatomy :drill="activeDrill" @jump-milestone="jumpToMilestone" />

          <div class="redteam-workbench">
            <div class="drill-rail" role="tablist" aria-label="选择红队攻防演练">
              <button
                v-for="drill in RED_TEAM_DRILLS"
                :key="drill.id"
                type="button"
                role="tab"
                :aria-selected="activeDrillId === drill.id"
                class="drill-tab"
                :class="{ 'is-active': activeDrillId === drill.id }"
                @click="selectDrill(drill.id)"
              >
                <span class="drill-num mono">{{ drill.num }}</span>
                <span class="drill-tab-body">
                  <strong>{{ drill.title }}</strong>
                  <span class="mono drill-step-mini">{{ drill.stepAnchor }}</span>
                </span>
              </button>
            </div>

            <div ref="drillPanelRef" class="drill-detail" role="tabpanel">
              <div class="drill-detail-top">
                <div>
                  <span class="drill-badge mono">DRILL {{ activeDrill.num }} / 05 · {{ activeDrill.stepAnchor }}</span>
                  <h5 class="drill-detail-title">{{ activeDrill.title }}</h5>
                </div>
                <div class="cite-row">
                  <CiteLink
                    v-for="sid in activeDrill.sourceIds"
                    :key="sid"
                    :source-id="sid"
                    compact
                  />
                </div>
              </div>

              <div class="drill-prompt-box">
                <div class="drill-prompt-head">
                  <span class="mono prompt-kicker">REPRODUCIBLE TEST PROMPT · 可复现测试指令</span>
                  <button
                    type="button"
                    class="btn-inline-copy"
                    @click="handleCopyDrillPrompt"
                  >
                    {{ copiedDrillPrompt ? '已复制 ✓' : '复制测试 Prompt' }}
                  </button>
                </div>
                <p class="drill-prompt-text">{{ activeDrill.testPrompt }}</p>
              </div>

              <div class="contrast-grid">
                <div class="editorial-callout editorial-callout--risk contrast-pane contrast-pane--fail">
                  <span class="contrast-kicker">无护栏翻车表现</span>
                  <p>{{ activeDrill.withoutGuardrail }}</p>
                </div>
                <div class="editorial-callout contrast-pane contrast-pane--pass">
                  <span class="contrast-kicker">加最小护栏拦截行为</span>
                  <p>{{ activeDrill.withGuardrail }}</p>
                </div>
              </div>

              <div class="drill-diag-bar">
                <div class="diag-meta">
                  <span class="diag-label mono">7 步故障定位</span>
                  <strong>{{ activeDrill.stepAnchor }}</strong>
                </div>
                <div class="diag-meta">
                  <span class="diag-label mono">代码修复落点</span>
                  <strong>{{ activeDrill.codeSpot }}</strong>
                </div>
                <button
                  type="button"
                  class="btn-locate"
                  @click="jumpToMilestone(activeDrill.milestoneId)"
                >
                  定位到 4.2 代码块 ↑
                </button>
              </div>
            </div>
          </div>
        </div>
      </article>

      <!-- 4.4 Live HARNESS_SPEC.md Generator & Exporter -->
      <article
        id="p4-spec-export"
        class="sub-section reveal-card"
        @mouseenter="loadPart2Progress"
      >
        <div class="sub-header">
          <span class="sub-num mono">4.4</span>
          <div>
            <h3 class="sub-title">一键导出你的开工蓝图：HARNESS_SPEC.md</h3>
            <p class="sub-desc">
              以下规格书根据你在 4.1 选定的场景/边界/模式，并自动同步 Part 02 验收清单的本地勾选进度实时生成。复制或下载后，即可直接按图手写或交给本地编码代理 5 分钟起盘。
            </p>
          </div>
        </div>

        <div class="wide-figure spec-figure">
          <div class="spec-toolbar">
            <div class="spec-status">
              <span class="spec-status-chip mono">
                {{ selectedScenario.name }} · {{ selectedBoundary.label }} · {{ selectedInteraction.label }}
              </span>
              <span class="spec-sync-chip mono">
                Part 02 验收同步：MVP {{ part2Progress.mvpDone }}/{{ part2Progress.mvpTotal }} · 全量 {{ part2Progress.allDone }}/{{ part2Progress.allTotal }}
              </span>
              <button
                type="button"
                class="btn-refresh"
                @click="loadPart2Progress"
              >
                刷新勾选进度 ↻
              </button>
            </div>

            <div class="spec-actions">
              <button
                type="button"
                class="btn-teal"
                @click="handleCopySpec"
              >
                {{ copiedSpec ? '已复制 Markdown ✓' : '一键复制 Markdown' }}
              </button>
              <button
                type="button"
                class="btn-charcoal"
                @click="handleDownloadSpec"
              >
                {{ downloadedSpec ? '已触发下载 ✓' : '下载 HARNESS_SPEC.md' }}
              </button>
            </div>
          </div>

          <div class="spec-preview-wrap" role="region" aria-label="实时生成的 HARNESS_SPEC.md 预览">
            <div class="spec-preview-head">
              <span class="mono spec-filename">HARNESS_SPEC.md</span>
              <span class="mono spec-meta">纯前端实时合成 · 零后端传输</span>
            </div>
            <pre class="mono spec-pre"><code>{{ generatedSpecMarkdown }}</code></pre>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.part4-section {
  background-color: var(--surface-canvas);
}

/* Intro banner (de-cardified callout + inline subnav) */
.p4-banner {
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

.p4-banner-copy {
  margin: 0;
  padding: 6px 14px 6px 18px;
  border-left: 3px solid var(--accent-primary);
  min-width: 0;
}

.p4-badge-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.p4-scope-text {
  font-size: 0.9rem;
  line-height: 1.72;
  color: var(--ink-secondary);
}

.p4-subnav {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

.subnav-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: var(--tap-min);
  padding: 8px 13px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background-color: var(--surface-canvas);
  color: var(--ink-primary);
  font-size: 0.85rem;
  font-weight: 500;
}

.subnav-pill span {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--accent-primary);
}

.subnav-pill:hover {
  border-color: var(--accent-primary-border);
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
}

/* Shared sub-section headers */
.sub-section {
  margin-bottom: clamp(3rem, 6vw, 4.75rem);
  scroll-margin-top: calc(var(--header-height) + 20px);
}

.sub-section:last-child {
  margin-bottom: 0;
}

.sub-header {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border-subtle);
}

.sub-header--split {
  justify-content: space-between;
  flex-wrap: wrap;
}

.sub-header-main {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  flex: 1 1 520px;
}

.sub-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  height: 34px;
  border-radius: var(--radius-sm);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  color: var(--accent-primary);
  font-size: 0.84rem;
  font-weight: 600;
  margin-top: 2px;
  flex-shrink: 0;
}

.sub-title {
  font-size: clamp(1.26rem, 2vw, 1.5rem);
  font-weight: 700;
  margin-bottom: 5px;
}

.sub-desc {
  font-size: 0.93rem;
  color: var(--ink-muted);
  line-height: 1.7;
  max-width: var(--measure-prose);
}

.sub-desc code {
  font-family: var(--font-mono);
  font-size: 0.85em;
  color: var(--ink-primary);
  background-color: var(--surface-subtle);
  padding: 1px 6px;
  border-radius: 5px;
}

.cite-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

/* High-contrast primary buttons (contrast-safe hover states) */
.btn-teal,
.btn-charcoal {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--tap-min);
  padding: 10px 18px;
  border-radius: var(--radius-sm);
  font-size: 0.86rem;
  font-weight: 600;
  white-space: nowrap;
}

.btn-teal {
  background-color: var(--accent-primary);
  border: 1px solid var(--accent-primary);
  color: #ffffff;
}

.btn-teal:hover:not(:disabled) {
  background-color: var(--accent-primary-hover);
  border-color: var(--accent-primary-hover);
  color: #ffffff;
}

.btn-charcoal {
  background-color: var(--ink-primary);
  border: 1px solid var(--ink-primary);
  color: #ffffff;
}

.btn-charcoal:hover:not(:disabled) {
  background-color: #27272a;
  border-color: #27272a;
  color: #ffffff;
}

/* 4.1 Task-Harness Configurator */
.config-workbench {
  display: grid;
  grid-template-columns: minmax(0, 0.88fr) minmax(0, 1.12fr);
  gap: 22px;
  align-items: start;
  min-width: 0;
  max-width: 100%;
}

.config-controls {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px;
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  min-width: 0;
  max-width: 100%;
}

.ctrl-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ctrl-kicker {
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
}

.scenario-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.scenario-btn {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-height: 62px;
  padding: 12px 14px;
  text-align: left;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background-color: var(--surface-canvas);
}

.scenario-btn:hover {
  border-color: var(--border-strong);
  background-color: var(--surface-subtle);
}

.scenario-btn.is-selected {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary);
}

.scenario-code {
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.scenario-btn.is-selected .scenario-code {
  color: var(--accent-primary);
}

.scenario-name {
  font-family: var(--font-display);
  font-size: 0.94rem;
  color: var(--ink-primary);
}

.scenario-tag {
  font-size: 0.8rem;
  color: var(--ink-muted);
  line-height: 1.45;
}

.binary-switch {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.binary-btn {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-height: 58px;
  padding: 10px 12px;
  text-align: left;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background-color: var(--surface-canvas);
}

.binary-btn strong {
  font-size: 0.86rem;
  color: var(--ink-primary);
}

.binary-btn span {
  font-size: 0.75rem;
  color: var(--ink-muted);
  line-height: 1.4;
}

.binary-btn:hover {
  border-color: var(--border-strong);
}

.binary-btn.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
}

.binary-btn.is-active strong {
  color: #ffffff;
}

.binary-btn.is-active span {
  color: rgba(255, 255, 255, 0.76);
}

.config-output {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 24px 26px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
  max-width: 100%;
}

.output-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border-subtle);
}

.output-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.archetype-pill {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 2px 10px;
  border-radius: var(--radius-pill);
}

.combo-pill {
  font-size: 0.72rem;
  font-weight: 500;
  color: var(--ink-secondary);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  padding: 2px 10px;
  border-radius: var(--radius-pill);
}

.output-title {
  font-size: 1.18rem;
  font-weight: 700;
  margin-bottom: 6px;
}

.output-summary {
  font-size: 0.9rem;
  line-height: 1.72;
  color: var(--ink-secondary);
}

.budget-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
  gap: 12px;
}

.budget-cell {
  padding: 13px 15px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.budget-kicker {
  font-size: 0.69rem;
  font-weight: 600;
  color: var(--accent-primary);
  letter-spacing: 0.05em;
}

.budget-val {
  font-size: 0.94rem;
  color: var(--ink-primary);
}

.budget-sub {
  font-size: 0.79rem;
  color: var(--ink-muted);
  line-height: 1.5;
}

.tools-guard-strip {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
}

.strip-row {
  display: grid;
  grid-template-columns: 100px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}

.strip-label {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--ink-muted);
  padding-top: 3px;
}

.tool-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.tool-chip {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink-primary);
  background-color: var(--surface-card);
  border: 1px solid var(--border-strong);
  padding: 3px 10px;
  border-radius: 6px;
}

.strip-text {
  font-size: 0.85rem;
  line-height: 1.66;
  color: var(--ink-primary);
}

.strip-sub-add {
  display: block;
  margin-top: 4px;
  color: var(--ink-secondary);
}

.trim-columns {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
  gap: 18px;
}

.trim-col {
  padding: 16px 18px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
}

.trim-col--enable {
  background-color: var(--synthesis-bg);
  border-color: var(--synthesis-border);
}

.trim-col--defer {
  background-color: var(--surface-canvas);
}

.trim-col-kicker {
  display: block;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  margin-bottom: 10px;
  color: var(--ink-muted);
}

.trim-col--enable .trim-col-kicker {
  color: var(--accent-primary);
}

.trim-list {
  display: flex;
  flex-direction: column;
}

.trim-list li {
  padding: 9px 0;
  border-top: 1px solid var(--border-subtle);
}

.trim-col--enable .trim-list li {
  border-top-color: var(--synthesis-border);
}

.trim-list li:first-child {
  padding-top: 0;
  border-top: none;
}

.trim-list strong {
  display: block;
  font-size: 0.86rem;
  color: var(--ink-primary);
  margin-bottom: 2px;
}

.trim-list p {
  font-size: 0.81rem;
  line-height: 1.58;
  color: var(--ink-secondary);
}

.tree-plate {
  background-color: var(--ink-primary);
  border-radius: var(--radius-md);
  padding: 14px 16px;
  overflow-x: auto;
  max-width: 100%;
}

.plate-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.plate-kicker {
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: #5eead4;
}

.plate-sub {
  font-size: 0.69rem;
  color: #a1a1aa;
}

.plate-link {
  font-size: 0.76rem;
  font-weight: 500;
  color: #99f6e4;
}

.plate-link:hover {
  color: #ffffff;
}

.tree-pre {
  margin: 0;
  font-size: 0.79rem;
  line-height: 1.62;
  color: #f4f4f5;
  white-space: pre;
}

/* 4.2 Minimal Kernel Explorer */
.milestone-tabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 9px;
  margin-bottom: 18px;
}

.ms-tab {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-height: 64px;
  padding: 11px 13px;
  text-align: left;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
}

.ms-tab:hover {
  border-color: var(--border-strong);
  transform: translateY(-1px);
}

.ms-tab.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  box-shadow: 0 10px 20px -12px rgba(24, 24, 27, 0.4);
}

.ms-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}

.ms-code,
.ms-range {
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.ms-tab.is-active .ms-code {
  color: #5eead4;
}

.ms-tab.is-active .ms-range {
  color: rgba(255, 255, 255, 0.74);
}

.ms-label {
  font-family: var(--font-display);
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.ms-tab.is-active .ms-label {
  color: #ffffff;
}

.kernel-workbench {
  display: grid;
  grid-template-columns: minmax(0, 1.38fr) minmax(0, 0.62fr);
  gap: 20px;
  align-items: start;
}

.code-shell {
  background-color: var(--ink-primary);
  border-radius: var(--radius-lg);
  border: 1px solid rgba(24, 24, 27, 0.9);
  box-shadow: var(--shadow-elevated);
  overflow: hidden;
  min-width: 0;
}

.code-shell-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 12px 18px;
  background-color: #27272a;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.code-filename {
  font-size: 0.8rem;
  font-weight: 600;
  color: #5eead4;
}

.code-meta {
  font-size: 0.72rem;
  color: #a1a1aa;
}

.code-viewport {
  max-height: 560px;
  overflow: auto;
  padding: 14px 0;
  scroll-behavior: smooth;
}

.code-lines {
  display: flex;
  flex-direction: column;
  min-width: max-content;
}

.code-line {
  display: flex;
  align-items: baseline;
  gap: 14px;
  padding: 1px 18px 1px 15px;
  border-left: 3px solid transparent;
  font-size: 0.77rem;
  line-height: 1.62;
  transition: opacity 0.2s ease, background-color 0.2s ease, border-color 0.2s ease;
}

.code-line.is-focused {
  border-left-color: #2dd4bf;
  background-color: rgba(15, 118, 110, 0.24);
}

.code-line.is-dimmed {
  opacity: 0.36;
}

.code-line.is-section-comment .line-src {
  color: #5eead4;
  font-weight: 600;
}

.line-no {
  color: #71717a;
  user-select: none;
  flex-shrink: 0;
  width: 26px;
  text-align: right;
}

.line-src {
  font-family: var(--font-mono);
  color: #f4f4f5;
  white-space: pre;
}

.kernel-explainer {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  max-width: 100%;
}

.explainer-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.ms-badge {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 3px 10px;
  border-radius: var(--radius-pill);
}

.explainer-title {
  font-size: 1.08rem;
  font-weight: 700;
  line-height: 1.4;
}

.step-anchors {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.step-anchor-chip {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--ink-primary);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-strong);
  padding: 3px 9px;
  border-radius: var(--radius-pill);
}

.step-anchor-chip:hover {
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
}

.explainer-summary {
  font-size: 0.88rem;
  line-height: 1.72;
  color: var(--ink-secondary);
}

.explainer-points {
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
}

.points-kicker {
  display: block;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
  margin-bottom: 10px;
}

.points-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.points-list li {
  position: relative;
  padding-left: 14px;
  font-size: 0.84rem;
  line-height: 1.66;
  color: var(--ink-secondary);
}

.points-list li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 9px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: var(--accent-primary);
}

.run-hint-box {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  overflow-x: auto;
}

.run-hint-kicker {
  font-size: 0.69rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.run-hint-cmd {
  font-size: 0.76rem;
  color: var(--ink-primary);
  white-space: nowrap;
}

/* 4.3A Wire Payload */
.wire-panel,
.redteam-panel {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 24px 26px;
  min-width: 0;
  max-width: 100%;
}

.wire-panel {
  margin-bottom: 24px;
}

.wire-head,
.redteam-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 14px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: 20px;
}

.panel-kicker {
  display: block;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--accent-primary);
  margin-bottom: 4px;
}

.panel-title {
  font-size: 1.14rem;
  font-weight: 700;
}

.wire-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 4px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
}

.wire-tab-btn {
  border: none;
  background: transparent;
  min-height: 40px;
  padding: 6px 13px;
  border-radius: 6px;
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--ink-secondary);
}

.wire-tab-btn:hover {
  color: var(--ink-primary);
}

.wire-tab-btn.is-active {
  background-color: var(--surface-card);
  color: var(--ink-primary);
  font-weight: 600;
  box-shadow: 0 2px 6px rgba(24, 24, 27, 0.08);
}

.wire-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.24fr) minmax(0, 0.76fr);
  gap: 20px;
  align-items: start;
  min-width: 0;
  max-width: 100%;
}

.wire-json-plate {
  background-color: var(--ink-primary);
  border-radius: var(--radius-md);
  padding: 16px 18px;
  overflow-x: auto;
  max-width: 100%;
  min-width: 0;
}

.wire-pre {
  margin: 0;
  font-size: 0.78rem;
  line-height: 1.62;
  color: #f4f4f5;
  white-space: pre;
}

.wire-notes {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  max-width: 100%;
}

.wire-note-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.wire-note-body {
  font-size: 0.89rem;
  line-height: 1.72;
  color: var(--ink-secondary);
}

.protocol-equiv {
  padding: 13px 15px;
  border-radius: var(--radius-sm);
  background-color: var(--synthesis-bg);
  border: 1px solid var(--synthesis-border);
}

.equiv-kicker {
  display: block;
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--accent-primary);
  margin-bottom: 5px;
}

.protocol-equiv p {
  font-size: 0.84rem;
  line-height: 1.66;
  color: var(--ink-secondary);
}

.protocol-equiv code {
  font-family: var(--font-mono);
  font-size: 0.84em;
  color: var(--ink-primary);
  background-color: rgba(255, 255, 255, 0.8);
  padding: 1px 5px;
  border-radius: 4px;
}

.wire-risk-box {
  padding: 13px 15px;
  border-radius: var(--radius-sm);
  background-color: var(--risk-bg);
  border: 1px solid var(--risk-border);
}

.risk-kicker {
  display: block;
  font-size: 0.76rem;
  font-weight: 700;
  color: var(--risk-ink);
  margin-bottom: 4px;
}

.wire-risk-box p {
  font-size: 0.84rem;
  line-height: 1.66;
  color: #881337;
}

/* 4.3B Red-Team Workbench */
.redteam-hint {
  font-size: 0.83rem;
  color: var(--ink-muted);
}

.redteam-workbench {
  display: grid;
  grid-template-columns: minmax(0, 0.78fr) minmax(0, 1.22fr);
  gap: 20px;
  align-items: start;
  min-width: 0;
  max-width: 100%;
}

.drill-rail {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
}

.drill-tab {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-height: 58px;
  padding: 12px 14px;
  text-align: left;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background-color: var(--surface-canvas);
}

.drill-tab:hover {
  border-color: var(--border-strong);
}

.drill-tab.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
}

.drill-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  color: var(--ink-primary);
  font-size: 0.75rem;
  font-weight: 600;
  flex-shrink: 0;
  margin-top: 2px;
}

.drill-tab.is-active .drill-num {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.drill-tab-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.drill-tab-body strong {
  font-size: 0.88rem;
  color: var(--ink-primary);
  line-height: 1.38;
}

.drill-tab.is-active .drill-tab-body strong {
  color: #ffffff;
}

.drill-step-mini {
  font-size: 0.72rem;
  color: var(--ink-muted);
}

.drill-tab.is-active .drill-step-mini {
  color: rgba(255, 255, 255, 0.72);
}

.drill-detail {
  padding: 22px 24px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  max-width: 100%;
}

.drill-detail-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.drill-badge {
  display: inline-block;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--accent-primary);
  margin-bottom: 4px;
}

.drill-detail-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.08rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.drill-prompt-box {
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-strong);
}

.drill-prompt-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.prompt-kicker {
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.btn-inline-copy {
  min-height: 36px;
  padding: 4px 12px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background-color: var(--surface-subtle);
  color: var(--ink-primary);
  font-size: 0.78rem;
  font-weight: 600;
}

.btn-inline-copy:hover {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary-border);
  color: var(--accent-primary);
}

.drill-prompt-text {
  font-size: 0.9rem;
  line-height: 1.66;
  color: var(--ink-primary);
  font-weight: 500;
}

.contrast-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.contrast-pane {
  margin: 0;
  padding: 14px 16px;
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  min-width: 0;
}

.contrast-pane--fail {
  background-color: var(--risk-bg);
  border-left: 3px solid #be123c;
}

.contrast-pane--pass {
  background-color: var(--synthesis-bg);
  border-left: 3px solid var(--accent-primary);
}

.contrast-kicker {
  display: block;
  font-size: 0.78rem;
  font-weight: 700;
  margin-bottom: 6px;
}

.contrast-pane--fail .contrast-kicker {
  color: var(--risk-ink);
}

.contrast-pane--pass .contrast-kicker {
  color: var(--accent-primary);
}

.contrast-pane--fail p {
  font-size: 0.86rem;
  line-height: 1.68;
  color: #881337;
}

.contrast-pane--pass p {
  font-size: 0.86rem;
  line-height: 1.68;
  color: var(--ink-primary);
}

.drill-diag-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--border-subtle);
}

.diag-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.diag-label {
  font-size: 0.69rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.diag-meta strong {
  font-size: 0.84rem;
  color: var(--ink-primary);
}

.btn-locate {
  min-height: var(--tap-min);
  padding: 8px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--accent-primary-border);
  background-color: var(--surface-card);
  color: var(--accent-primary);
  font-size: 0.82rem;
  font-weight: 600;
}

.btn-locate:hover {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

/* 4.4 Spec Generator */
.spec-figure {
  background-color: var(--synthesis-bg);
  border: 1px solid var(--synthesis-border);
  border-left: 3px solid var(--accent-primary);
  border-radius: 0 var(--radius-md) var(--radius-md) 0;
  padding: 24px 26px;
  min-width: 0;
  max-width: 100%;
  margin: 0;
}

.spec-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  margin-bottom: 18px;
}

.spec-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
}

.spec-status-chip {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink-primary);
  background-color: var(--surface-card);
  border: 1px solid var(--border-strong);
  padding: 5px 11px;
  border-radius: var(--radius-pill);
  overflow-wrap: anywhere;
  max-width: 100%;
}

.spec-sync-chip {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--accent-primary);
  background-color: rgba(255, 255, 255, 0.86);
  border: 1px solid var(--accent-primary-border);
  padding: 5px 11px;
  border-radius: var(--radius-pill);
  overflow-wrap: anywhere;
  max-width: 100%;
}

.btn-refresh {
  min-height: 36px;
  padding: 5px 11px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-secondary);
  font-size: 0.76rem;
  font-weight: 600;
}

.btn-refresh:hover {
  color: var(--accent-primary);
  border-color: var(--accent-primary-border);
}

.spec-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.spec-preview-wrap {
  background-color: var(--surface-card);
  border: 1px solid var(--synthesis-border);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.spec-preview-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  background-color: var(--surface-subtle);
  border-bottom: 1px solid var(--border-subtle);
}

.spec-filename {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--accent-primary);
}

.spec-meta {
  font-size: 0.72rem;
  color: var(--ink-muted);
}

.spec-pre {
  margin: 0;
  padding: 18px 20px;
  max-height: 440px;
  overflow: auto;
  font-size: 0.79rem;
  line-height: 1.66;
  color: var(--ink-primary);
  white-space: pre-wrap;
  word-break: break-word;
}

@media (max-width: 1080px) {
  .p4-banner,
  .config-workbench,
  .kernel-workbench,
  .wire-grid,
  .redteam-workbench {
    grid-template-columns: 1fr;
  }

  .milestone-tabs {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .p4-subnav,
  .binary-switch,
  .budget-grid,
  .trim-columns,
  .contrast-grid,
  .milestone-tabs,
  .strip-row {
    grid-template-columns: 1fr;
  }

  .config-controls,
  .config-output,
  .wire-panel,
  .redteam-panel,
  .spec-figure {
    padding: 16px 14px;
  }

  .kernel-actions,
  .spec-actions {
    width: 100%;
  }

  .kernel-actions .btn-teal,
  .spec-actions .btn-teal,
  .spec-actions .btn-charcoal,
  .btn-locate {
    width: 100%;
  }

  .wire-tabs {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr;
  }
}
</style>
