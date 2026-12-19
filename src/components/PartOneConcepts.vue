<script setup>
import { ref, watch, nextTick } from 'vue'
import gsap from 'gsap'
import CiteLink from './CiteLink.vue'
import GuardrailBranchDemo from './inline/GuardrailBranchDemo.vue'
import { PART1_DEFINITION, PART1_PROBLEMS, PART1_WHY } from '../data/part1Data'

// 'all' | 'source' | 'synthesis'
const viewFilter = ref('all')
const showDefSources = ref(false)
const defSourcesRef = ref(null)

const isDimmed = (kind) => {
  if (viewFilter.value === 'all') return false
  return viewFilter.value !== kind
}

const animateDefSources = async () => {
  await nextTick()
  if (defSourcesRef.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.fromTo(
      defSourcesRef.value,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.34, ease: 'power4.out', clearProps: 'transform,opacity' }
    )
  }
}

const toggleDefSources = () => {
  showDefSources.value = !showDefSources.value
  if (showDefSources.value) {
    animateDefSources()
  }
}

watch(viewFilter, (val) => {
  if (val === 'source' && !showDefSources.value) {
    showDefSources.value = true
    animateDefSources()
  }
})
</script>

<template>
  <section id="part-1" class="section-block reveal-section">
    <div class="container">
      <header class="section-header">
        <span class="section-eyebrow">PART 01 · 概念与缘起</span>
        <h2 class="section-title">Agent Harness 是什么、解决了什么问题、为什么需要它</h2>
        <p class="section-lead">
          裸模型只能根据当前窗口预测下一段文本，无法自己读写状态或拦截越权动作。这一章先划清模型与 Harness 的职责边界，再看清长程失效机理与一线实证。
        </p>
      </header>

      <!-- Quiet inline epistemic reading strip -->
      <div class="reading-strip" role="region" aria-label="来源视角筛选">
        <div class="strip-legend">
          <span class="epistemic-badge epistemic-badge--source">公开资料观点</span>
          <span class="strip-sep" aria-hidden="true">/</span>
          <span class="epistemic-badge epistemic-badge--synthesis">综合归纳</span>
        </div>

        <div class="filter-tabs" role="group" aria-label="按来源视角高亮筛选">
          <button
            type="button"
            class="filter-btn"
            :aria-pressed="viewFilter === 'all'"
            :class="{ 'is-active': viewFilter === 'all' }"
            @click="viewFilter = 'all'"
          >
            全部对照
          </button>
          <button
            type="button"
            class="filter-btn filter-btn--source"
            :aria-pressed="viewFilter === 'source'"
            :class="{ 'is-active': viewFilter === 'source' }"
            @click="viewFilter = 'source'"
          >
            聚焦公开资料
          </button>
          <button
            type="button"
            class="filter-btn filter-btn--synthesis"
            :aria-pressed="viewFilter === 'synthesis'"
            :class="{ 'is-active': viewFilter === 'synthesis' }"
            @click="viewFilter = 'synthesis'"
          >
            聚焦综合归纳
          </button>
        </div>
      </div>

      <!-- 1.1 What is Agent Harness -->
      <article class="sub-section reveal-card">
        <div class="sub-header">
          <span class="sub-num mono">1.1</span>
          <div>
            <h3 class="sub-title editorial-h3">Agent Harness 是什么</h3>
            <p class="sub-desc">先建立直观的心智分工，再对照五家一线团队的一手界定与三代演进边界。</p>
          </div>
        </div>

        <!-- Flowing Intuition Prose -->
        <div class="prose-column--left mono-prose" :class="{ 'is-dimmed': isDimmed('synthesis') }">
          <h4 class="editorial-h4">{{ PART1_DEFINITION.intuition.title }}</h4>
          <p>{{ PART1_DEFINITION.intuition.analogy }}</p>
        </div>

        <!-- Clean Hairline 2-Column Comparison Figure (de-cardified) -->
        <div class="wide-figure contrast-figure" :class="{ 'is-dimmed': isDimmed('synthesis') }">
          <div class="contrast-col contrast-col--bare">
            <div class="contrast-head">
              <strong>{{ PART1_DEFINITION.intuition.bareModel.label }}</strong>
              <span class="contrast-tag contrast-tag--muted">
                {{ PART1_DEFINITION.intuition.bareModel.tag }}
              </span>
            </div>
            <ul class="contrast-list">
              <li v-for="(pt, idx) in PART1_DEFINITION.intuition.bareModel.points" :key="idx">
                {{ pt }}
              </li>
            </ul>
          </div>

          <div class="contrast-col contrast-col--harness">
            <div class="contrast-head">
              <strong>{{ PART1_DEFINITION.intuition.withHarness.label }}</strong>
              <span class="contrast-tag contrast-tag--accent">
                {{ PART1_DEFINITION.intuition.withHarness.tag }}
              </span>
            </div>
            <ul class="contrast-list">
              <li v-for="(pt, idx) in PART1_DEFINITION.intuition.withHarness.points" :key="idx">
                {{ pt }}
              </li>
            </ul>
          </div>
        </div>

        <!-- Left-bordered Editorial Callout: 3 Mental Boundaries -->
        <div
          class="editorial-callout synthesis-callout"
          :class="{ 'is-dimmed': isDimmed('synthesis') }"
        >
          <div class="callout-meta">
            <span class="epistemic-badge epistemic-badge--synthesis">综合归纳 · 职责边界</span>
          </div>
          <h4 class="callout-title">{{ PART1_DEFINITION.synthesis.title }}</h4>
          <p class="callout-lead">{{ PART1_DEFINITION.synthesis.lead }}</p>

          <div class="editorial-list boundary-list">
            <div
              v-for="(point, pIdx) in PART1_DEFINITION.synthesis.points"
              :key="point.label"
              class="editorial-row"
            >
              <div class="row-label-col">
                <span class="row-idx mono">0{{ pIdx + 1 }}</span>
                <strong class="point-label">{{ point.label }}</strong>
              </div>
              <p class="point-text">{{ point.text }}</p>
            </div>
          </div>
        </div>

        <!-- Collapsible Primary Source Verification (Editorial Marginalia) -->
        <div
          class="editorial-callout editorial-callout--source sources-drawer"
          :class="{ 'is-dimmed': isDimmed('source') }"
        >
          <div class="sources-drawer-bar">
            <div class="drawer-bar-copy">
              <div class="drawer-badge-row">
                <span class="epistemic-badge epistemic-badge--source">一手出处核验</span>
                <span class="mono drawer-count">5 家机构原始界定</span>
              </div>
              <p class="drawer-hint">
                LangChain、Microsoft Learn、Martin Fowler (Thoughtworks)、Databricks 与 arXiv 70 项目调研各自如何界定 Harness？
              </p>
            </div>
            <button
              type="button"
              class="drawer-toggle-btn"
              :aria-expanded="showDefSources"
              @click="toggleDefSources"
            >
              {{ showDefSources ? '收起一手出处 ↑' : '展开核验 5 家原始表述 ↓' }}
            </button>
          </div>

          <div v-if="showDefSources" ref="defSourcesRef" class="editorial-list drawer-list">
            <div
              v-for="item in PART1_DEFINITION.sources"
              :key="item.sourceId"
              class="source-row"
            >
              <div class="source-row-head">
                <h4 class="source-row-title">{{ item.claimTitle }}</h4>
                <CiteLink :source-id="item.sourceId" />
              </div>
              <p class="source-row-body">{{ item.quoteSummary }}</p>
            </div>
          </div>
        </div>

        <!-- Comparison table -->
        <div class="wide-figure table-section" :class="{ 'is-dimmed': isDimmed('synthesis') }">
          <div class="table-header-row">
            <h4 class="table-title">演进对照：Prompt Engineering → Context Engineering → Harness Engineering</h4>
            <span class="epistemic-badge epistemic-badge--synthesis">综合归纳 · 附来源</span>
          </div>
          <div class="study-table-wrap">
            <table class="study-table">
              <thead>
                <tr>
                  <th>工程层次</th>
                  <th>主要关注点</th>
                  <th>典型产出物</th>
                  <th>边界与说明</th>
                  <th>参考来源</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in PART1_DEFINITION.comparisonTable" :key="row.dimension">
                  <td><strong>{{ row.dimension }}</strong></td>
                  <td>{{ row.focus }}</td>
                  <td>{{ row.artifact }}</td>
                  <td>{{ row.limitation }}</td>
                  <td>
                    <div class="cite-row">
                      <CiteLink
                        v-for="sid in row.sourceIds"
                        :key="sid"
                        :source-id="sid"
                        compact
                      />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </article>

      <!-- 1.2 What problems does it solve (Enriched Monograph Prose + GuardrailBranchDemo) -->
      <article class="sub-section reveal-card">
        <div class="sub-header">
          <span class="sub-num mono">1.2</span>
          <div>
            <h3 class="sub-title editorial-h3">它解决了什么问题</h3>
            <p class="sub-desc">前沿模型在真实长程与生产任务里反复撞上的机制性瓶颈，以及确定性护栏的破局方式。</p>
          </div>
        </div>

        <!-- Enriched Flowing Technical Prose on Long-running Failures, Context Rot & Deterministic Control -->
        <div class="prose-column--left deep-prose-stack" :class="{ 'is-dimmed': isDimmed('source') }">
          <div
            v-for="(block, bIdx) in PART1_PROBLEMS.deepProse"
            :key="bIdx"
            class="prose-block"
          >
            <div class="prose-block-head">
              <h4 class="editorial-h4">{{ block.heading }}</h4>
              <div class="cite-row">
                <CiteLink
                  v-for="sid in block.sourceIds"
                  :key="sid"
                  :source-id="sid"
                  compact
                />
              </div>
            </div>
            <p class="prose-para">{{ block.body }}</p>
          </div>
        </div>

        <!-- Inline Micro-Interactive Lab: Pre-Tool Policy Gate & Pre-Completion Verifier Gate -->
        <div class="wide-figure">
          <GuardrailBranchDemo />
        </div>

        <!-- 3-step Micro Contrast (Hairline figure, de-cardified) -->
        <div class="wide-figure mini-contrast-figure" :class="{ 'is-dimmed': isDimmed('synthesis') }">
          <div class="mini-contrast-head">
            <div>
              <span class="epistemic-badge epistemic-badge--synthesis">综合归纳 · 3 步现场对照</span>
              <h4 class="mini-contrast-title">{{ PART1_PROBLEMS.miniContrast.title }}</h4>
            </div>
            <p class="mini-contrast-scenario mono">{{ PART1_PROBLEMS.miniContrast.scenario }}</p>
          </div>

          <div class="mini-steps-list">
            <div
              v-for="row in PART1_PROBLEMS.miniContrast.steps"
              :key="row.step"
              class="mini-step-row"
            >
              <span class="mini-step-label mono">{{ row.step }}</span>
              <div class="mini-step-cell mini-step-cell--bare">
                <span class="cell-pill cell-pill--risk">裸模型翻车</span>
                <p>{{ row.bare }}</p>
              </div>
              <div class="mini-step-cell mini-step-cell--harness">
                <span class="cell-pill cell-pill--ok">Harness 纠偏</span>
                <p>{{ row.harness }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- De-cardified Hairline Editorial List of Production Failure Modes -->
        <div class="block-label-row" :class="{ 'is-dimmed': isDimmed('source') }">
          <span class="epistemic-badge epistemic-badge--source">公开资料实录</span>
          <span class="block-label-hint">一线工程团队在长程与生产场景中归档的四类高频失效模式</span>
        </div>

        <div class="problem-columns stagger-group" :class="{ 'is-dimmed': isDimmed('source') }">
          <div
            v-for="group in PART1_PROBLEMS.sources"
            :key="group.category"
            class="problem-entry stagger-item"
          >
            <div class="entry-head">
              <h4 class="entry-title">{{ group.category }}</h4>
              <div class="cite-row">
                <CiteLink
                  v-for="sid in group.sourceIds"
                  :key="sid"
                  :source-id="sid"
                  :compact="group.sourceIds.length > 1"
                />
              </div>
            </div>
            <ul class="bullet-list">
              <li v-for="(txt, idx) in group.items" :key="idx">{{ txt }}</li>
            </ul>
          </div>
        </div>

        <!-- Left-bordered Synthesis Callout: 4 Structural Contradictions -->
        <div
          class="editorial-callout synthesis-callout"
          :class="{ 'is-dimmed': isDimmed('synthesis') }"
        >
          <div class="callout-meta">
            <span class="epistemic-badge epistemic-badge--synthesis">综合归纳 · 根因抽象</span>
          </div>
          <h4 class="callout-title">{{ PART1_PROBLEMS.synthesis.title }}</h4>
          <p class="callout-lead">{{ PART1_PROBLEMS.synthesis.lead }}</p>

          <div class="contradictions-grid">
            <div
              v-for="c in PART1_PROBLEMS.synthesis.contradictions"
              :key="c.num"
              class="contradiction-item"
            >
              <span class="contradiction-num mono">{{ c.num }}</span>
              <div>
                <h5 class="contradiction-axis">{{ c.axis }}</h5>
                <p class="contradiction-desc">{{ c.explanation }}</p>
              </div>
            </div>
          </div>
        </div>
      </article>

      <!-- 1.3 Why do we need it -->
      <article class="sub-section reveal-card">
        <div class="sub-header">
          <span class="sub-num mono">1.3</span>
          <div>
            <h3 class="sub-title editorial-h3">为什么需要它</h3>
            <p class="sub-desc">模型越来越强，为什么一线工程团队反而将主要杠杆投向 Harness 工程？</p>
          </div>
        </div>

        <div class="block-label-row" :class="{ 'is-dimmed': isDimmed('source') }">
          <span class="epistemic-badge epistemic-badge--source">公开实证数据</span>
          <span class="block-label-hint">均来自一手工程复盘与公开论文，无虚构数据</span>
        </div>

        <!-- Asymmetric Empirical Specimen Bento (1.25fr / 1fr) -->
        <div class="specimen-bento stagger-group" :class="{ 'is-dimmed': isDimmed('source') }">
          <div
            v-if="PART1_WHY.metrics[0]"
            class="metric-tile metric-tile--featured stagger-item"
          >
            <div class="metric-top">
              <span class="metric-delta mono">{{ PART1_WHY.metrics[0].delta }}</span>
              <CiteLink :source-id="PART1_WHY.metrics[0].sourceId" />
            </div>
            <div class="metric-value metric-value--lg mono">{{ PART1_WHY.metrics[0].value }}</div>
            <h4 class="metric-label">{{ PART1_WHY.metrics[0].label }}</h4>
            <p class="metric-detail">{{ PART1_WHY.metrics[0].detail }}</p>
          </div>

          <div class="metrics-stack">
            <div
              v-for="m in PART1_WHY.metrics.slice(1)"
              :key="m.label"
              class="metric-tile stagger-item"
            >
              <div class="metric-top">
                <span class="metric-delta mono">{{ m.delta }}</span>
                <CiteLink :source-id="m.sourceId" compact />
              </div>
              <div class="metric-value mono">{{ m.value }}</div>
              <h4 class="metric-label">{{ m.label }}</h4>
              <p class="metric-detail">{{ m.detail }}</p>
            </div>
          </div>
        </div>

        <!-- De-cardified Hairline Editorial Rows for Source Arguments -->
        <div class="editorial-list arguments-list stagger-group" :class="{ 'is-dimmed': isDimmed('source') }">
          <div
            v-for="arg in PART1_WHY.sourceArguments"
            :key="arg.sourceId"
            class="arg-row stagger-item"
          >
            <div class="arg-left">
              <CiteLink :source-id="arg.sourceId" />
              <h4 class="arg-title">{{ arg.title }}</h4>
            </div>
            <p class="arg-body">{{ arg.body }}</p>
          </div>
        </div>

        <!-- Closing Synthesis Callout -->
        <div
          class="editorial-callout synthesis-callout"
          :class="{ 'is-dimmed': isDimmed('synthesis') }"
        >
          <div class="callout-meta">
            <span class="epistemic-badge epistemic-badge--synthesis">综合归纳 · 工程结论</span>
          </div>
          <h4 class="callout-title">{{ PART1_WHY.synthesis.title }}</h4>

          <div class="editorial-list takeaways-list">
            <div
              v-for="(t, idx) in PART1_WHY.synthesis.takeaways"
              :key="t.heading"
              class="takeaway-row"
            >
              <span class="row-idx mono">0{{ idx + 1 }}</span>
              <div>
                <strong class="takeaway-heading">{{ t.heading }}</strong>
                <p class="takeaway-body">{{ t.body }}</p>
              </div>
            </div>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
/* Quiet inline reading strip (replaces bulky toolbar card) */
.reading-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 18px;
  padding: 12px 0;
  border-top: 1px solid var(--border-subtle);
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: clamp(2.2rem, 4.5vw, 3.4rem);
}

.strip-legend {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.strip-sep {
  color: var(--ink-muted);
  font-size: 0.85rem;
}

.filter-tabs {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  gap: 3px;
  max-width: 100%;
}

.filter-btn {
  border: none;
  background: transparent;
  min-height: 40px;
  padding: 5px 12px;
  border-radius: 6px;
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--ink-secondary);
}

.filter-btn:hover {
  color: var(--ink-primary);
}

.filter-btn.is-active {
  background-color: var(--surface-card);
  color: var(--ink-primary);
  font-weight: 600;
  box-shadow: 0 1px 4px rgba(24, 24, 27, 0.08);
}

.filter-btn--synthesis.is-active {
  color: var(--accent-primary);
}

.is-dimmed {
  opacity: 0.24;
  transition: opacity 0.24s ease;
}

/* Sub-sections */
.sub-section {
  margin-bottom: clamp(3.2rem, 6vw, 4.8rem);
}

.sub-section:last-child {
  margin-bottom: 0;
}

.sub-header {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 24px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border-subtle);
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
  font-size: clamp(1.28rem, 2vw, 1.54rem);
  font-weight: 700;
  margin-top: 0;
  margin-bottom: 4px;
}

.sub-desc {
  font-size: 0.94rem;
  color: var(--ink-muted);
  max-width: var(--measure-prose);
}

.mono-prose {
  max-width: 68ch;
  margin-bottom: 20px;
}

.mono-prose h4,
.prose-block-head h4 {
  font-family: var(--font-display);
  font-size: 1.08rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin: 0 0 8px;
}

.mono-prose p,
.prose-para {
  font-size: 0.96rem;
  line-height: 1.84;
  color: var(--ink-secondary);
}

/* Flowing Deep Prose Stack in 1.2 */
.deep-prose-stack {
  display: flex;
  flex-direction: column;
  gap: 24px;
  max-width: 68ch;
  margin-bottom: 24px;
}

.prose-block-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px 14px;
  margin-bottom: 6px;
}

.prose-block-head h4 {
  margin-bottom: 0;
}

/* De-cardified 2-Column Hairline Contrast Figure */
.contrast-figure {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  max-width: 100%;
  margin: 0 0 24px;
  padding: 20px 0;
  border-top: 1px solid var(--border-subtle);
  border-bottom: 1px solid var(--border-subtle);
}

.contrast-col {
  min-width: 0;
  padding-top: 12px;
}

.contrast-col--bare {
  border-top: 2px solid var(--ink-muted);
}

.contrast-col--harness {
  border-top: 2px solid var(--accent-primary);
}

.contrast-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.contrast-head strong {
  font-family: var(--font-display);
  font-size: 0.98rem;
  color: var(--ink-primary);
}

.contrast-tag {
  font-size: 0.72rem;
  font-weight: 600;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
}

.contrast-tag--muted {
  background-color: var(--surface-subtle);
  color: var(--ink-muted);
}

.contrast-tag--accent {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  border: 1px solid var(--accent-primary-border);
}

.contrast-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.contrast-list li {
  position: relative;
  padding-left: 15px;
  font-size: 0.9rem;
  line-height: 1.72;
  color: var(--ink-secondary);
}

.contrast-list li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 10px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: var(--ink-muted);
}

.contrast-col--harness .contrast-list li::before {
  background-color: var(--accent-primary);
}

/* Left-bordered Editorial Callout (replaces boxed synthesis cards) */
.synthesis-callout {
  margin-top: 24px;
  padding: 20px 24px;
  border-left: 3px solid var(--accent-primary);
  background-color: var(--synthesis-bg);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  min-width: 0;
  max-width: 100%;
}

.callout-meta {
  margin-bottom: 10px;
}

.callout-title {
  font-family: var(--font-display);
  font-size: 1.14rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin: 0 0 8px;
}

.callout-lead {
  font-size: 0.94rem;
  line-height: 1.8;
  color: var(--ink-secondary);
  max-width: 68ch;
  margin-bottom: 18px;
}

.boundary-list,
.takeaways-list,
.drawer-list,
.arguments-list {
  display: flex;
  flex-direction: column;
}

.editorial-row {
  display: grid;
  grid-template-columns: minmax(175px, 0.34fr) minmax(0, 1fr);
  gap: 14px;
  padding: 14px 0;
  border-top: 1px solid var(--synthesis-border);
}

.row-label-col {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}

.row-idx {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--accent-primary);
  flex-shrink: 0;
}

.point-label {
  font-size: 0.92rem;
  color: var(--ink-primary);
}

.point-text {
  font-size: 0.9rem;
  line-height: 1.74;
  color: var(--ink-secondary);
}

/* Collapsible Primary Sources Marginalia */
.sources-drawer {
  margin-top: 22px;
  padding: 18px 22px;
  border-left: 3px solid var(--ink-primary);
  background-color: var(--surface-card);
  border-top: 1px solid var(--border-subtle);
  border-right: 1px solid var(--border-subtle);
  border-bottom: 1px solid var(--border-subtle);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}

.sources-drawer-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.drawer-bar-copy {
  flex: 1 1 380px;
  min-width: 0;
}

.drawer-badge-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 5px;
}

.drawer-count {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.drawer-hint {
  font-size: 0.88rem;
  line-height: 1.66;
  color: var(--ink-secondary);
}

.drawer-toggle-btn {
  min-height: var(--tap-min);
  padding: 9px 16px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-primary);
  font-size: 0.84rem;
  font-weight: 600;
  white-space: nowrap;
}

.drawer-toggle-btn:hover {
  background-color: var(--surface-subtle);
  border-color: var(--ink-primary);
}

.drawer-list {
  margin-top: 16px;
}

.source-row {
  padding: 14px 0;
  border-top: 1px solid var(--border-subtle);
}

.source-row-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px 14px;
  margin-bottom: 6px;
}

.source-row-title {
  font-family: var(--font-display);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.source-row-body {
  font-size: 0.9rem;
  line-height: 1.76;
  color: var(--ink-secondary);
  max-width: 72ch;
}

/* Tables */
.table-section {
  max-width: 100%;
  margin: 28px 0 0;
}

.table-header-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.table-title {
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.cite-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

/* 1.2 3-step Micro Contrast Figure */
.mini-contrast-figure {
  max-width: 100%;
  padding: 20px 0 8px;
  border-top: 1px solid var(--border-subtle);
  margin: 24px 0 28px;
}

.mini-contrast-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.mini-contrast-title {
  font-family: var(--font-display);
  font-size: 1.06rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin-top: 6px;
}

.mini-contrast-scenario {
  font-size: 0.78rem;
  color: var(--ink-secondary);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  padding: 5px 11px;
  border-radius: var(--radius-sm);
  overflow-wrap: anywhere;
}

.mini-steps-list {
  display: flex;
  flex-direction: column;
}

.mini-step-row {
  display: grid;
  grid-template-columns: 138px repeat(2, minmax(0, 1fr));
  gap: 14px;
  padding: 14px 0;
  border-top: 1px solid var(--border-subtle);
  align-items: start;
}

.mini-step-label {
  font-size: 0.79rem;
  font-weight: 600;
  color: var(--ink-primary);
  padding-top: 4px;
}

.mini-step-cell {
  min-width: 0;
  padding: 10px 14px;
  border-left: 2.5px solid var(--border-strong);
  background-color: var(--surface-card);
}

.mini-step-cell--bare {
  background-color: var(--risk-bg);
  border-left-color: #be123c;
}

.mini-step-cell--harness {
  background-color: var(--synthesis-bg);
  border-left-color: var(--accent-primary);
}

.mini-step-cell p {
  font-size: 0.87rem;
  line-height: 1.66;
  color: var(--ink-secondary);
  margin-top: 5px;
}

.mini-step-cell--bare p {
  color: var(--risk-ink);
}

.cell-pill {
  display: inline-block;
  font-size: 0.71rem;
  font-weight: 600;
  padding: 1px 8px;
  border-radius: var(--radius-pill);
}

.cell-pill--risk {
  background-color: rgba(190, 18, 60, 0.1);
  color: var(--risk-ink);
}

.cell-pill--ok {
  background-color: rgba(15, 118, 110, 0.12);
  color: var(--accent-primary);
}

.block-label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.block-label-hint {
  font-size: 0.84rem;
  color: var(--ink-muted);
}

/* Hairline 2-column Problem Entries (de-cardified) */
.problem-columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px 32px;
  margin-bottom: 24px;
}

.problem-entry {
  min-width: 0;
  padding-top: 16px;
  border-top: 1.5px solid var(--ink-primary);
}

.entry-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.entry-title {
  font-family: var(--font-display);
  font-size: 1.02rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.bullet-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.bullet-list li {
  position: relative;
  padding-left: 15px;
  font-size: 0.9rem;
  line-height: 1.72;
  color: var(--ink-secondary);
}

.bullet-list li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 11px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: var(--ink-primary);
  opacity: 0.5;
}

.contradictions-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 28px;
  padding-top: 16px;
  border-top: 1px solid var(--synthesis-border);
}

.contradiction-item {
  display: flex;
  gap: 12px;
  min-width: 0;
}

.contradiction-num {
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--accent-primary);
  padding-top: 2px;
  flex-shrink: 0;
}

.contradiction-axis {
  margin: 0 0 5px;
  font-family: var(--font-display);
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.contradiction-desc {
  font-size: 0.88rem;
  line-height: 1.7;
  color: var(--ink-secondary);
}

/* 1.3 Asymmetric Empirical Specimen Bento */
.specimen-bento {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  gap: 16px;
  margin-bottom: 24px;
}

.metrics-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.metric-tile {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px 22px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-top: 2px solid var(--ink-primary);
  min-width: 0;
}

.metric-tile--featured {
  justify-content: space-between;
  padding: 26px 28px;
  border-top-color: var(--accent-primary);
}

.metric-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.metric-delta {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
}

.metric-value {
  font-size: clamp(1.36rem, 2.2vw, 1.66rem);
  font-weight: 600;
  color: var(--ink-primary);
  letter-spacing: -0.025em;
}

.metric-value--lg {
  font-size: clamp(1.95rem, 3.2vw, 2.68rem);
  color: var(--accent-primary);
  margin: 6px 0 4px;
}

.metric-label {
  font-family: var(--font-display);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.metric-detail {
  font-size: 0.89rem;
  line-height: 1.72;
  color: var(--ink-secondary);
}

/* Hairline Editorial List for Source Arguments */
.arguments-list {
  margin-bottom: 24px;
  border-bottom: 1px solid var(--border-subtle);
}

.arg-row {
  display: grid;
  grid-template-columns: minmax(0, 0.72fr) minmax(0, 1.28fr);
  gap: 14px 28px;
  padding: 18px 0;
  border-top: 1px solid var(--border-subtle);
  align-items: start;
}

.arg-left {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.arg-title {
  font-family: var(--font-display);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink-primary);
  line-height: 1.44;
}

.arg-body {
  font-size: 0.91rem;
  line-height: 1.78;
  color: var(--ink-secondary);
}

.takeaway-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 0;
  border-top: 1px solid var(--synthesis-border);
}

.takeaway-heading {
  display: block;
  font-size: 0.94rem;
  color: var(--ink-primary);
  margin-bottom: 4px;
}

.takeaway-body {
  font-size: 0.9rem;
  line-height: 1.74;
  color: var(--ink-secondary);
}

@media (max-width: 900px) {
  .specimen-bento {
    grid-template-columns: 1fr;
  }

  .mini-step-row,
  .arg-row {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .contrast-figure,
  .problem-columns,
  .contradictions-grid,
  .editorial-row {
    grid-template-columns: 1fr;
  }

  .filter-tabs {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .filter-btn {
    min-height: var(--tap-min);
    padding: 6px 6px;
    font-size: 0.78rem;
  }

  .drawer-toggle-btn {
    width: 100%;
  }

  .synthesis-callout,
  .sources-drawer {
    padding: 16px 15px;
  }

  .metric-tile--featured {
    padding: 20px 18px;
  }
}
</style>
