<script setup>
import { ref, watch, nextTick } from 'vue'
import gsap from 'gsap'
import CiteLink from './CiteLink.vue'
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
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.36, ease: 'power4.out' }
    )
  }
}

const toggleDefSources = () => {
  showDefSources.value = !showDefSources.value
  if (showDefSources.value) {
    animateDefSources()
  }
}

// Auto-expand primary sources drawer when user explicitly focuses on public sources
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
          先用 30 秒直觉对比看懂本质，再结合一线团队的一手公开资料相互印证。全章严格区分<strong>公开资料原文观点</strong>与<strong>综合归纳</strong>，可用下方开关按需聚焦。
        </p>
      </header>

      <!-- Epistemic Legend & Interactive Filter -->
      <div class="epistemic-toolbar" role="region" aria-label="信息来源区分说明与视图切换">
        <div class="legend-group">
          <div class="legend-item">
            <span class="epistemic-badge epistemic-badge--source">公开资料观点</span>
            <span class="legend-desc">纪实炭黑锚边 · 来自公开论文、工程博客与官方文档，附原始链接</span>
          </div>
          <div class="legend-item">
            <span class="epistemic-badge epistemic-badge--synthesis">综合归纳</span>
            <span class="legend-desc">青灰强调面板 · 基于多份公开资料提炼的直觉模型与抽象边界</span>
          </div>
        </div>

        <div class="filter-tabs" role="group" aria-label="高亮筛选模式">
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

      <!-- 1.1 What is Agent Harness (Structure inverted: Intuition first -> Synthesis -> Collapsible Primary Sources) -->
      <article class="sub-section reveal-card">
        <div class="sub-header">
          <span class="sub-num mono">1.1</span>
          <div>
            <h3 class="sub-title">Agent Harness 是什么</h3>
            <p class="sub-desc">先用具体对比建立直觉与边界，再按需展开 5 家一线机构的一手定义做交叉核验。</p>
          </div>
        </div>

        <!-- 30-second Intuition Contrast Panel -->
        <div
          class="epistemic-card epistemic-card--synthesis intuition-panel"
          :class="{ 'is-dimmed': isDimmed('synthesis') }"
        >
          <div class="card-meta-row">
            <span class="epistemic-badge epistemic-badge--synthesis">综合归纳 · 30 秒直觉模型</span>
          </div>
          <h4 class="synthesis-title">{{ PART1_DEFINITION.intuition.title }}</h4>
          <p class="intuition-analogy">{{ PART1_DEFINITION.intuition.analogy }}</p>

          <div class="contrast-two-col">
            <div class="contrast-box contrast-box--bare">
              <div class="contrast-box-head">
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

            <div class="contrast-box contrast-box--harness">
              <div class="contrast-box-head">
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
        </div>

        <!-- Synthesis: 3 Mental Boundaries -->
        <div
          class="epistemic-card epistemic-card--synthesis synthesis-block"
          :class="{ 'is-dimmed': isDimmed('synthesis') }"
        >
          <div class="card-meta-row">
            <span class="epistemic-badge epistemic-badge--synthesis">综合归纳</span>
          </div>
          <h4 class="synthesis-title">{{ PART1_DEFINITION.synthesis.title }}</h4>
          <p class="synthesis-lead">{{ PART1_DEFINITION.synthesis.lead }}</p>

          <div class="synthesis-divider-list">
            <div
              v-for="(point, pIdx) in PART1_DEFINITION.synthesis.points"
              :key="point.label"
              class="synthesis-divider-row"
            >
              <div class="row-label-col">
                <span class="row-idx mono">0{{ pIdx + 1 }}</span>
                <strong class="point-label">{{ point.label }}</strong>
              </div>
              <p class="point-text">{{ point.text }}</p>
            </div>
          </div>
        </div>

        <!-- Collapsible Primary Source Verification Drawer -->
        <div class="sources-drawer" :class="{ 'is-dimmed': isDimmed('source') }">
          <div class="sources-drawer-bar">
            <div class="drawer-bar-copy">
              <div class="drawer-badge-row">
                <span class="epistemic-badge epistemic-badge--source">一手出处核验区</span>
                <span class="mono drawer-count">5 家机构原始界定</span>
              </div>
              <p class="drawer-hint">
                LangChain、Microsoft Learn、Martin Fowler (Thoughtworks)、Databricks 与 arXiv 70 项目实证调研如何各自界定 Harness？点击展开逐条核验。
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

          <div v-if="showDefSources" ref="defSourcesRef" class="source-cards-grid drawer-cards-grid">
            <div
              v-for="item in PART1_DEFINITION.sources"
              :key="item.sourceId"
              class="epistemic-card epistemic-card--source"
            >
              <div class="card-meta-row">
                <CiteLink :source-id="item.sourceId" />
              </div>
              <h4 class="card-title">{{ item.claimTitle }}</h4>
              <p class="card-body">{{ item.quoteSummary }}</p>
            </div>
          </div>
        </div>

        <!-- Comparison table (Correctly tagged as synthesis with source references) -->
        <div class="table-section" :class="{ 'is-dimmed': isDimmed('synthesis') }">
          <div class="table-header-row">
            <h4 class="table-title">演进对照：Prompt Engineering → Context Engineering → Harness Engineering</h4>
            <span class="epistemic-badge epistemic-badge--synthesis">综合归纳 · 附参考来源</span>
          </div>
          <div class="study-table-wrap">
            <table class="study-table">
              <thead>
                <tr>
                  <th>工程层次</th>
                  <th>核心关注点</th>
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

      <!-- 1.2 What problems does it solve -->
      <article class="sub-section reveal-card">
        <div class="sub-header">
          <span class="sub-num mono">1.2</span>
          <div>
            <h3 class="sub-title">它解决了什么问题</h3>
            <p class="sub-desc">没有良好 Harness 时，哪怕使用前沿模型，在实际任务里也会反复撞上哪些墙？</p>
          </div>
        </div>

        <!-- 3-step Micro Contrast: Bare Model Failure vs Harness Recovery -->
        <div
          class="epistemic-card epistemic-card--synthesis mini-contrast-card"
          :class="{ 'is-dimmed': isDimmed('synthesis') }"
        >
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

        <div class="block-label-row">
          <span class="epistemic-badge epistemic-badge--source">公开资料观点</span>
          <span class="block-label-hint">一线工程团队在真实长程与生产场景中记录的高频失效模式</span>
        </div>

        <div class="problem-grid stagger-group">
          <div
            v-for="group in PART1_PROBLEMS.sources"
            :key="group.category"
            class="epistemic-card epistemic-card--source stagger-item"
            :class="{ 'is-dimmed': isDimmed('source') }"
          >
            <div class="card-meta-row card-meta-row--split">
              <h4 class="card-title">{{ group.category }}</h4>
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

        <div
          class="epistemic-card epistemic-card--synthesis synthesis-block"
          :class="{ 'is-dimmed': isDimmed('synthesis') }"
        >
          <div class="card-meta-row">
            <span class="epistemic-badge epistemic-badge--synthesis">综合归纳</span>
          </div>
          <h4 class="synthesis-title">{{ PART1_PROBLEMS.synthesis.title }}</h4>
          <p class="synthesis-lead">{{ PART1_PROBLEMS.synthesis.lead }}</p>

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
            <h3 class="sub-title">为什么需要它</h3>
            <p class="sub-desc">模型越来越强，为什么业界反而越来越重视 Harness 工程？</p>
          </div>
        </div>

        <div class="block-label-row">
          <span class="epistemic-badge epistemic-badge--source">公开资料实证与论据</span>
          <span class="block-label-hint">实测数据与工程复盘结论（均附来源，无虚构数据）</span>
        </div>

        <!-- Stitch Asymmetric Empirical Bento (Replaces banned 3-equal-column row) -->
        <div class="metrics-bento stagger-group">
          <div
            v-if="PART1_WHY.metrics[0]"
            class="epistemic-card epistemic-card--source metric-card metric-card--featured stagger-item"
            :class="{ 'is-dimmed': isDimmed('source') }"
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
              class="epistemic-card epistemic-card--source metric-card stagger-item"
              :class="{ 'is-dimmed': isDimmed('source') }"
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

        <div class="arguments-grid stagger-group">
          <div
            v-for="arg in PART1_WHY.sourceArguments"
            :key="arg.sourceId"
            class="epistemic-card epistemic-card--source stagger-item"
            :class="{ 'is-dimmed': isDimmed('source') }"
          >
            <div class="card-meta-row">
              <CiteLink :source-id="arg.sourceId" />
            </div>
            <h4 class="card-title">{{ arg.title }}</h4>
            <p class="card-body">{{ arg.body }}</p>
          </div>
        </div>

        <div
          class="epistemic-card epistemic-card--synthesis synthesis-block"
          :class="{ 'is-dimmed': isDimmed('synthesis') }"
        >
          <div class="card-meta-row">
            <span class="epistemic-badge epistemic-badge--synthesis">综合归纳</span>
          </div>
          <h4 class="synthesis-title">{{ PART1_WHY.synthesis.title }}</h4>

          <div class="takeaways-list">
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
.epistemic-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 22px;
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
  margin-bottom: 48px;
}

.legend-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.legend-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.legend-desc {
  font-size: 0.84rem;
  color: var(--ink-muted);
}

.filter-tabs {
  display: inline-flex;
  padding: 4px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  gap: 4px;
}

.filter-btn {
  border: none;
  background: transparent;
  min-height: 40px;
  padding: 6px 14px;
  border-radius: 6px;
  font-size: 0.84rem;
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
  box-shadow: 0 2px 6px rgba(24, 24, 27, 0.08);
}

.filter-btn--synthesis.is-active {
  color: var(--accent-primary);
}

/* Sub-sections */
.sub-section {
  margin-bottom: clamp(3rem, 6vw, 4.5rem);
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
}

.sub-title {
  font-size: clamp(1.28rem, 2vw, 1.52rem);
  font-weight: 700;
  margin-bottom: 4px;
}

.sub-desc {
  font-size: 0.94rem;
  color: var(--ink-muted);
}

.block-label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
}

.block-label-hint {
  font-size: 0.84rem;
  color: var(--ink-muted);
}

/* 1.1 Intuition contrast panel */
.intuition-panel {
  border-radius: var(--radius-lg);
  padding: 28px 30px;
  margin-bottom: 20px;
}

.intuition-analogy {
  font-size: 0.95rem;
  line-height: 1.8;
  color: var(--ink-secondary);
  max-width: var(--measure-prose);
  margin-bottom: 20px;
}

.contrast-two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.contrast-box {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 18px 20px;
}

.contrast-box--bare {
  border-top: 2.5px solid var(--ink-muted);
}

.contrast-box--harness {
  border-top: 2.5px solid var(--accent-primary);
}

.contrast-box-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.contrast-box-head strong {
  font-family: var(--font-display);
  font-size: 0.96rem;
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
  font-size: 0.89rem;
  line-height: 1.68;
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

.contrast-box--harness .contrast-list li::before {
  background-color: var(--accent-primary);
}

/* Collapsible primary sources verification drawer */
.sources-drawer {
  margin-top: 22px;
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-top: 2.5px solid var(--ink-primary);
  border-radius: var(--radius-lg);
  padding: 20px 24px;
  box-shadow: var(--shadow-card);
  transition: opacity 0.24s ease;
}

.sources-drawer.is-dimmed,
.table-section.is-dimmed {
  opacity: 0.22;
}

.sources-drawer-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.drawer-bar-copy {
  flex: 1 1 420px;
}

.drawer-badge-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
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
  padding: 9px 18px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-primary);
  font-size: 0.85rem;
  font-weight: 600;
  white-space: nowrap;
}

.drawer-toggle-btn:hover {
  background-color: var(--surface-subtle);
  border-color: var(--ink-primary);
}

.drawer-cards-grid {
  margin-top: 20px;
  margin-bottom: 0;
  padding-top: 20px;
  border-top: 1px solid var(--border-subtle);
}

/* Source cards: 2-column grid (avoids 3-equal-column generic layout) */
.source-cards-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  margin-bottom: 22px;
}

.source-cards-grid > :last-child:nth-child(odd) {
  grid-column: 1 / -1;
}

.card-meta-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.card-meta-row--split {
  justify-content: space-between;
  flex-wrap: wrap;
}

.card-title {
  font-family: var(--font-display);
  font-size: 1.04rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin-bottom: 8px;
  line-height: 1.42;
}

.card-meta-row--split .card-title {
  margin-bottom: 0;
}

.card-body {
  font-size: 0.92rem;
  line-height: 1.76;
  color: var(--ink-secondary);
}

/* Synthesis callouts with border-top divider rows */
.synthesis-block {
  margin-top: 20px;
  border-radius: var(--radius-lg);
  padding: 28px 30px;
}

.synthesis-title {
  font-family: var(--font-display);
  font-size: 1.2rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin-bottom: 10px;
}

.synthesis-lead {
  font-size: 0.95rem;
  line-height: 1.8;
  color: var(--ink-secondary);
  max-width: var(--measure-prose);
  margin-bottom: 22px;
}

.synthesis-divider-list {
  display: flex;
  flex-direction: column;
}

.synthesis-divider-row {
  display: grid;
  grid-template-columns: minmax(180px, 0.34fr) minmax(0, 1fr);
  gap: 16px;
  padding: 16px 0;
  border-top: 1px solid var(--synthesis-border);
}

.row-label-col {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.row-idx {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--accent-primary);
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

/* Table section */
.table-section {
  margin-top: 28px;
  transition: opacity 0.24s ease;
}

.table-header-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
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
  gap: 6px;
}

/* 1.2 Micro Contrast: Bare Model Failure vs Harness Recovery */
.mini-contrast-card {
  border-radius: var(--radius-lg);
  padding: 24px 26px;
  margin-bottom: 26px;
}

.mini-contrast-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}

.mini-contrast-title {
  font-family: var(--font-display);
  font-size: 1.08rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin-top: 8px;
}

.mini-contrast-scenario {
  font-size: 0.78rem;
  color: var(--ink-secondary);
  background-color: var(--surface-card);
  border: 1px solid var(--synthesis-border);
  padding: 5px 11px;
  border-radius: var(--radius-sm);
}

.mini-steps-list {
  display: flex;
  flex-direction: column;
}

.mini-step-row {
  display: grid;
  grid-template-columns: 138px repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 14px 0;
  border-top: 1px solid var(--synthesis-border);
  align-items: start;
}

.mini-step-label {
  font-size: 0.79rem;
  font-weight: 600;
  color: var(--ink-primary);
  padding-top: 6px;
}

.mini-step-cell {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  padding: 11px 14px;
}

.mini-step-cell--bare {
  background-color: var(--risk-bg);
  border-color: var(--risk-border);
}

.mini-step-cell--harness {
  border-color: var(--synthesis-border);
}

.mini-step-cell p {
  font-size: 0.87rem;
  line-height: 1.64;
  color: var(--ink-secondary);
  margin-top: 6px;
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
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  border: 1px solid var(--accent-primary-border);
}

/* Problems */
.problem-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  margin-bottom: 22px;
}

.bullet-list {
  display: flex;
  flex-direction: column;
  gap: 11px;
  margin-top: 12px;
}

.bullet-list li {
  position: relative;
  padding-left: 16px;
  font-size: 0.91rem;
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
  gap: 20px 28px;
  padding-top: 18px;
  border-top: 1px solid var(--synthesis-border);
}

.contradiction-item {
  display: flex;
  gap: 14px;
}

.contradiction-num {
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--accent-primary);
  padding-top: 2px;
}

.contradiction-axis {
  margin: 0 0 6px;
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

/* Stitch Asymmetric Empirical Bento (1.25fr / 1fr) */
.metrics-bento {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  gap: 18px;
  margin-bottom: 20px;
}

.metrics-stack {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.metric-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.metric-card--featured {
  justify-content: space-between;
  padding: 28px 30px;
  border-radius: var(--radius-lg);
}

.metric-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.metric-delta {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
}

.metric-value {
  font-size: clamp(1.38rem, 2.2vw, 1.7rem);
  font-weight: 600;
  color: var(--ink-primary);
  letter-spacing: -0.025em;
}

.metric-value--lg {
  font-size: clamp(2rem, 3.2vw, 2.75rem);
  color: var(--accent-primary);
  margin: 8px 0 4px;
}

.metric-label {
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.metric-detail {
  font-size: 0.89rem;
  line-height: 1.7;
  color: var(--ink-secondary);
}

.arguments-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  margin-bottom: 22px;
}

.takeaways-list {
  display: flex;
  flex-direction: column;
}

.takeaway-row {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 16px 0;
  border-top: 1px solid var(--synthesis-border);
}

.takeaway-heading {
  display: block;
  font-size: 0.95rem;
  color: var(--ink-primary);
  margin-bottom: 5px;
}

.takeaway-body {
  font-size: 0.9rem;
  line-height: 1.74;
  color: var(--ink-secondary);
}

@media (max-width: 900px) {
  .metrics-bento {
    grid-template-columns: 1fr;
  }

  .mini-step-row {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .contrast-two-col,
  .source-cards-grid,
  .problem-grid,
  .contradictions-grid,
  .arguments-grid,
  .synthesis-divider-row {
    grid-template-columns: 1fr;
  }

  .filter-tabs {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .filter-btn {
    min-height: var(--tap-min);
    padding: 6px 8px;
    font-size: 0.8rem;
  }

  .drawer-toggle-btn {
    width: 100%;
  }

  .intuition-panel,
  .synthesis-block,
  .mini-contrast-card,
  .sources-drawer {
    padding: 20px 18px;
  }
}
</style>
