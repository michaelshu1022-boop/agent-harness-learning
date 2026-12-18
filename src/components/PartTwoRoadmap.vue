<script setup>
import { ref, computed, nextTick, watch, onMounted } from 'vue'
import gsap from 'gsap'
import CiteLink from './CiteLink.vue'
import { PART2_META, PART2_TIERS, BUILD_STAGES } from '../data/part2Data'

const STORAGE_KEY = 'agent-harness-acceptance-checks-v1'

const viewMode = ref('step') // 'step' | 'all'
const tierFilter = ref('all') // 'all' | 'mvp' | 'prod'
const activeStageIndex = ref(0)
const stageDetailRef = ref(null)
const checkedMap = ref({})

onMounted(() => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) checkedMap.value = JSON.parse(saved)
  } catch {
    // ignore storage errors
  }
})

watch(
  checkedMap,
  (val) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(val))
    } catch {
      // ignore storage errors
    }
  },
  { deep: true }
)

const stagesWithIndex = computed(() =>
  BUILD_STAGES.map((stage, idx) => ({ ...stage, globalIdx: idx }))
)

const mvpStages = computed(() => stagesWithIndex.value.filter((s) => s.tier === 'mvp'))
const prodStages = computed(() => stagesWithIndex.value.filter((s) => s.tier === 'prod'))

const filteredStages = computed(() => {
  if (tierFilter.value === 'all') return stagesWithIndex.value
  return stagesWithIndex.value.filter((s) => s.tier === tierFilter.value)
})

const activeStage = computed(() => stagesWithIndex.value[activeStageIndex.value] || stagesWithIndex.value[0])

const visibleStages = computed(() =>
  viewMode.value === 'all' ? filteredStages.value : [activeStage.value]
)

const activeFilteredPos = computed(() =>
  filteredStages.value.findIndex((s) => s.globalIdx === activeStageIndex.value)
)

const stageCheckedCount = (stage) =>
  stage.acceptance.filter((_, idx) => checkedMap.value[`${stage.id}-${idx}`]).length

const countTierChecks = (stages) => ({
  total: stages.reduce((acc, s) => acc + s.acceptance.length, 0),
  done: stages.reduce((acc, s) => acc + stageCheckedCount(s), 0),
})

const totalChecks = computed(() => countTierChecks(BUILD_STAGES).total)
const completedChecks = computed(() => countTierChecks(BUILD_STAGES).done)
const mvpStats = computed(() => countTierChecks(mvpStages.value))
const prodStats = computed(() => countTierChecks(prodStages.value))

const toggleCheck = (stageId, idx) => {
  const key = `${stageId}-${idx}`
  checkedMap.value[key] = !checkedMap.value[key]
}

const animateStagePanel = async () => {
  await nextTick()
  if (stageDetailRef.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.fromTo(
      stageDetailRef.value,
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.4, ease: 'power4.out', clearProps: 'transform,opacity' }
    )
  }
}

const selectStage = async (globalIdx) => {
  const target = stagesWithIndex.value[globalIdx]
  if (!target) return
  if (tierFilter.value !== 'all' && target.tier !== tierFilter.value) {
    tierFilter.value = 'all'
  }
  const changed = globalIdx !== activeStageIndex.value || viewMode.value !== 'step'
  activeStageIndex.value = globalIdx
  if (viewMode.value !== 'step') {
    viewMode.value = 'step'
  }
  if (changed) {
    await animateStagePanel()
  }
}

const switchMode = async (mode) => {
  if (mode === viewMode.value) return
  viewMode.value = mode
  await animateStagePanel()
}

const switchTier = async (tier) => {
  if (tier === tierFilter.value) return
  tierFilter.value = tier
  if (tier !== 'all' && activeStage.value.tier !== tier) {
    const firstInTier = stagesWithIndex.value.find((s) => s.tier === tier)
    if (firstInTier) {
      activeStageIndex.value = firstInTier.globalIdx
    }
  }
  await animateStagePanel()
}

const goRelativeStage = (delta) => {
  const pos = activeFilteredPos.value
  const nextItem = filteredStages.value[pos + delta]
  if (nextItem) {
    selectStage(nextItem.globalIdx)
  }
}

const nextStageLabel = computed(() => {
  const pos = activeFilteredPos.value
  const nextItem = filteredStages.value[pos + 1]
  if (!nextItem) return '下一阶段 →'
  if (activeStage.value.tier === 'mvp' && nextItem.tier === 'prod') {
    return `进入生产进阶 · Stage ${nextItem.index} →`
  }
  return `下一阶段 · Stage ${nextItem.index} →`
})
</script>

<template>
  <section id="part-2" class="section-block reveal-section">
    <div class="container">
      <header class="section-header">
        <span class="section-eyebrow">PART 02 · 从零到一设计路线</span>
        <h2 class="section-title">如何从零到一实现自己的 Agent Harness</h2>
        <p class="section-lead">{{ PART2_META.principle }}</p>
        <div class="principle-cites" aria-label="渐进路线方法论出处">
          <span class="principle-cites-label">方法论出处：</span>
          <CiteLink
            v-for="sid in PART2_META.principleSourceIds"
            :key="sid"
            :source-id="sid"
          />
        </div>
      </header>

      <!-- Scope notice + Dual progress + Track/Mode controls -->
      <div class="roadmap-bar">
        <div class="scope-notice">
          <div class="scope-badges">
            <span class="epistemic-badge epistemic-badge--synthesis">{{ PART2_META.scopeBadge }}</span>
            <span class="notice-tag mono">FRAMEWORK-AGNOSTIC · 含最小伪代码骨架</span>
          </div>
          <p class="notice-text">{{ PART2_META.frameworkNotice }}</p>
          <p class="track-guide-note">{{ PART2_META.trackGuide }}</p>
        </div>

        <div class="roadmap-controls">
          <div class="progress-pair" aria-label="验收项学习进度">
            <div class="check-summary check-summary--mvp">
              <span class="check-tier-tag mono">MVP 00–02</span>
              <span class="mono check-count">{{ mvpStats.done }} / {{ mvpStats.total }}</span>
            </div>
            <div class="check-summary">
              <span class="check-tier-tag mono">全量 00–05</span>
              <span class="mono check-count">{{ completedChecks }} / {{ totalChecks }}</span>
            </div>
          </div>

          <div class="controls-row">
            <div class="mode-switch tier-switch" role="group" aria-label="路线分层筛选">
              <button
                type="button"
                class="mode-btn"
                :aria-pressed="tierFilter === 'all'"
                :class="{ 'is-active': tierFilter === 'all' }"
                @click="switchTier('all')"
              >
                全部 6 阶段
              </button>
              <button
                type="button"
                class="mode-btn mode-btn--mvp"
                :aria-pressed="tierFilter === 'mvp'"
                :class="{ 'is-active': tierFilter === 'mvp' }"
                @click="switchTier('mvp')"
              >
                周末 MVP（00–02）
              </button>
              <button
                type="button"
                class="mode-btn"
                :aria-pressed="tierFilter === 'prod'"
                :class="{ 'is-active': tierFilter === 'prod' }"
                @click="switchTier('prod')"
              >
                生产进阶（03–05）
              </button>
            </div>

            <div class="mode-switch" role="group" aria-label="阅读模式切换">
              <button
                type="button"
                class="mode-btn"
                :aria-pressed="viewMode === 'step'"
                :class="{ 'is-active': viewMode === 'step' }"
                @click="switchMode('step')"
              >
                分步精读
              </button>
              <button
                type="button"
                class="mode-btn"
                :aria-pressed="viewMode === 'all'"
                :class="{ 'is-active': viewMode === 'all' }"
                @click="switchMode('all')"
              >
                全景展开（{{ filteredStages.length }}）
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Two-Track Grouped Stage Stepper -->
      <div class="stepper-tracks" role="tablist" aria-label="从零到一六个建设阶段（分周末 MVP 与生产进阶两层）">
        <!-- Track A: Weekend MVP (Stage 00–02) -->
        <div
          class="track-group track-group--mvp"
          :class="{ 'is-muted': tierFilter === 'prod' }"
        >
          <div class="track-group-head">
            <div>
              <span class="track-code mono">{{ PART2_TIERS.mvp.code }}</span>
              <strong class="track-title">{{ PART2_TIERS.mvp.label }}</strong>
              <p class="track-tagline">{{ PART2_TIERS.mvp.tagline }}</p>
            </div>
            <span class="track-progress mono">{{ mvpStats.done }}/{{ mvpStats.total }}</span>
          </div>

          <div class="track-pills">
            <button
              v-for="stage in mvpStages"
              :key="stage.id"
              type="button"
              role="tab"
              :aria-selected="viewMode === 'step' && activeStageIndex === stage.globalIdx"
              class="step-pill step-pill--mvp"
              :class="{
                'is-active': viewMode === 'step' && activeStageIndex === stage.globalIdx,
                'is-complete': stageCheckedCount(stage) === stage.acceptance.length,
              }"
              @click="selectStage(stage.globalIdx)"
            >
              <span class="step-pill-top">
                <span class="step-index mono">STAGE {{ stage.index }}</span>
                <span class="step-progress mono">
                  {{ stageCheckedCount(stage) }}/{{ stage.acceptance.length }}
                </span>
              </span>
              <span class="step-pill-title">{{ stage.phaseTag }}</span>
            </button>
          </div>
        </div>

        <!-- Track B: Production Evolution (Stage 03–05) -->
        <div
          class="track-group track-group--prod"
          :class="{ 'is-muted': tierFilter === 'mvp' }"
        >
          <div class="track-group-head">
            <div>
              <span class="track-code mono">{{ PART2_TIERS.prod.code }}</span>
              <strong class="track-title">{{ PART2_TIERS.prod.label }}</strong>
              <p class="track-tagline">{{ PART2_TIERS.prod.tagline }}</p>
            </div>
            <span class="track-progress mono">{{ prodStats.done }}/{{ prodStats.total }}</span>
          </div>

          <div class="track-pills">
            <button
              v-for="stage in prodStages"
              :key="stage.id"
              type="button"
              role="tab"
              :aria-selected="viewMode === 'step' && activeStageIndex === stage.globalIdx"
              class="step-pill"
              :class="{
                'is-active': viewMode === 'step' && activeStageIndex === stage.globalIdx,
                'is-complete': stageCheckedCount(stage) === stage.acceptance.length,
              }"
              @click="selectStage(stage.globalIdx)"
            >
              <span class="step-pill-top">
                <span class="step-index mono">STAGE {{ stage.index }}</span>
                <span class="step-progress mono">
                  {{ stageCheckedCount(stage) }}/{{ stage.acceptance.length }}
                </span>
              </span>
              <span class="step-pill-title">{{ stage.phaseTag }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Stage Detail Cards -->
      <div ref="stageDetailRef" class="stages-container">
        <article
          v-for="stage in visibleStages"
          :key="stage.id"
          class="stage-card"
        >
          <div class="stage-card-head">
            <div class="stage-title-group">
              <div class="stage-meta-badges">
                <span class="stage-code mono">STAGE {{ stage.index }} · {{ stage.phaseTag }}</span>
                <span
                  class="stage-tier-pill"
                  :class="stage.tier === 'mvp' ? 'stage-tier-pill--mvp' : 'stage-tier-pill--prod'"
                >
                  {{ PART2_TIERS[stage.tier].label }}
                </span>
              </div>
              <h3 class="stage-title">{{ stage.title }}</h3>
              <p class="stage-subtitle">{{ stage.subtitle }}</p>
            </div>
            <div class="stage-cites">
              <span class="stage-cites-label">方法论呼应</span>
              <div class="cite-row">
                <CiteLink
                  v-for="sid in stage.relatedSourceIds"
                  :key="sid"
                  :source-id="sid"
                  compact
                />
              </div>
            </div>
          </div>

          <div class="stage-framing">
            <div class="framing-cell">
              <span class="framing-kicker">阶段目标</span>
              <p>{{ stage.objective }}</p>
            </div>
            <div class="framing-cell">
              <span class="framing-kicker">为什么排在这一步</span>
              <p>{{ stage.whyOrderMatters }}</p>
            </div>
          </div>

          <div class="stage-body-grid">
            <!-- Left column: Actions, Optional Core Loop Pseudocode & Modules -->
            <div class="stage-col">
              <div class="pillar-block">
                <h4 class="pillar-title">
                  <span class="pillar-idx mono">A</span>
                  本阶段要做的事（按顺序推进）
                </h4>
                <ol class="ordered-actions">
                  <li v-for="(act, aIdx) in stage.actions" :key="aIdx">
                    <span class="act-num mono">{{ aIdx + 1 }}</span>
                    <span>{{ act }}</span>
                  </li>
                </ol>
              </div>

              <!-- Stage 01 Minimal Core Loop Pseudocode Figure -->
              <div v-if="stage.pseudocode" class="pseudocode-block" aria-label="最小 Agent Loop 核心伪代码骨架">
                <div class="pseudo-head">
                  <span class="pseudo-badge mono">{{ stage.pseudocode.badge }}</span>
                  <h4 class="pseudo-title">{{ stage.pseudocode.title }}</h4>
                </div>

                <div class="pseudo-code-plate" role="region" aria-label="14 行语言无关主循环伪代码">
                  <ol class="pseudo-lines mono">
                    <li
                      v-for="(line, lIdx) in stage.pseudocode.lines"
                      :key="lIdx"
                      class="pseudo-line"
                    >
                      <span class="pseudo-ln">{{ String(lIdx + 1).padStart(2, '0') }}</span>
                      <code class="pseudo-src">{{ line.code }}</code>
                      <span v-if="line.tag" class="pseudo-tag">{{ line.tag }}</span>
                    </li>
                  </ol>
                </div>

                <p class="pseudo-caption">{{ stage.pseudocode.caption }}</p>
              </div>

              <div class="pillar-block">
                <h4 class="pillar-title">
                  <span class="pillar-idx mono">B</span>
                  关键模块与职责边界
                </h4>
                <div class="modules-list">
                  <div v-for="mod in stage.modules" :key="mod.name" class="module-box">
                    <strong class="module-name">{{ mod.name }}</strong>
                    <p class="module-resp">{{ mod.responsibility }}</p>
                    <p class="module-contract mono">{{ mod.contract }}</p>
                  </div>
                </div>
              </div>
            </div>

            <!-- Right column: Acceptance & Anti-patterns -->
            <div class="stage-col">
              <div class="pillar-block acceptance-block">
                <div class="pillar-head-split">
                  <h4 class="pillar-title">
                    <span class="pillar-idx pillar-idx--accept mono">C</span>
                    验收方式与过关标准
                  </h4>
                  <span class="mono accept-counter">
                    {{ stageCheckedCount(stage) }} / {{ stage.acceptance.length }}
                  </span>
                </div>
                <p class="accept-hint">勾选下方客观验证项，确认本阶段设计已闭环后再进入下一阶段：</p>

                <ul class="checklist">
                  <li v-for="(criterion, cIdx) in stage.acceptance" :key="cIdx">
                    <label class="check-item" :class="{ 'is-checked': checkedMap[`${stage.id}-${cIdx}`] }">
                      <input
                        type="checkbox"
                        :checked="Boolean(checkedMap[`${stage.id}-${cIdx}`])"
                        @change="toggleCheck(stage.id, cIdx)"
                      />
                      <span class="check-box" aria-hidden="true"></span>
                      <span class="check-text">{{ criterion }}</span>
                    </label>
                  </li>
                </ul>
              </div>

              <div class="pillar-block antipattern-block">
                <h4 class="pillar-title">
                  <span class="pillar-idx pillar-idx--warn mono">!</span>
                  本阶段常见反模式
                </h4>
                <ul class="warn-list">
                  <li v-for="(item, wIdx) in stage.antiPatterns" :key="wIdx">{{ item }}</li>
                </ul>
              </div>
            </div>
          </div>

          <!-- Step navigation buttons in single-step view -->
          <div v-if="viewMode === 'step'" class="stage-footer-nav">
            <button
              type="button"
              class="step-nav-btn"
              :disabled="activeFilteredPos <= 0"
              @click="goRelativeStage(-1)"
            >
              ← 上一阶段
            </button>
            <span class="step-nav-indicator mono">
              {{ activeFilteredPos + 1 }} / {{ filteredStages.length }}
            </span>
            <button
              type="button"
              class="step-nav-btn step-nav-btn--next"
              :disabled="activeFilteredPos === -1 || activeFilteredPos >= filteredStages.length - 1"
              @click="goRelativeStage(1)"
            >
              {{ nextStageLabel }}
            </button>
          </div>
        </article>
      </div>

      <!-- Summary Matrix -->
      <div class="matrix-section reveal-card">
        <h3 class="matrix-title">六阶段建设总览矩阵（速查对照）</h3>
        <div class="study-table-wrap">
          <table class="study-table">
            <thead>
              <tr>
                <th>阶段与分层</th>
                <th>核心目标</th>
                <th>关键模块</th>
                <th>核心验收抓手</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="stage in stagesWithIndex"
                :key="stage.id"
                class="matrix-row"
                :class="{ 'is-current': viewMode === 'step' && activeStageIndex === stage.globalIdx }"
                @click="selectStage(stage.globalIdx)"
              >
                <td class="stage-col-cell">
                  <span
                    class="matrix-tier-tag"
                    :class="stage.tier === 'mvp' ? 'matrix-tier-tag--mvp' : 'matrix-tier-tag--prod'"
                  >
                    {{ stage.tier === 'mvp' ? 'MVP' : '进阶' }}
                  </span>
                  <span class="mono"><strong>{{ stage.index }}</strong> · {{ stage.phaseTag }}</span>
                </td>
                <td>{{ stage.objective }}</td>
                <td>
                  {{ stage.modules.map((m) => m.name.split('（')[0]).join('、') }}
                </td>
                <td>{{ stage.acceptance[0] }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.principle-cites {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
}

.principle-cites-label {
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--ink-muted);
}

.roadmap-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 18px 24px;
  padding: 22px 24px;
  border-radius: var(--radius-lg);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  box-shadow: var(--shadow-card);
  margin-bottom: 22px;
}

.scope-notice {
  flex: 1 1 440px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.scope-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.notice-tag {
  display: inline-block;
  width: fit-content;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  color: var(--ink-secondary);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  padding: 3px 10px;
  border-radius: var(--radius-pill);
}

.notice-text {
  font-size: 0.89rem;
  color: var(--ink-secondary);
  line-height: 1.68;
}

.track-guide-note {
  font-size: 0.86rem;
  font-weight: 500;
  color: var(--accent-primary);
  line-height: 1.6;
}

.roadmap-controls {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
}

.progress-pair {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.check-summary {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  min-height: 38px;
  padding: 7px 12px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
}

.check-summary--mvp {
  background-color: var(--synthesis-bg);
  border-color: var(--synthesis-border);
}

.check-tier-tag {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.check-summary--mvp .check-tier-tag {
  color: var(--accent-primary);
}

.check-count {
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.check-summary--mvp .check-count {
  color: var(--accent-primary);
}

.controls-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
}

.mode-switch {
  display: inline-flex;
  padding: 4px;
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  gap: 4px;
}

.mode-btn {
  border: none;
  background: transparent;
  min-height: 40px;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--ink-secondary);
  white-space: nowrap;
}

.mode-btn:hover {
  color: var(--ink-primary);
}

.mode-btn.is-active {
  background-color: var(--surface-card);
  color: var(--ink-primary);
  font-weight: 600;
  box-shadow: 0 2px 6px rgba(24, 24, 27, 0.08);
}

.mode-btn--mvp.is-active {
  color: var(--accent-primary);
}

/* Two-track grouped stepper */
.stepper-tracks {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

.track-group {
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
  background-color: var(--surface-card);
  padding: 14px 16px 16px;
  transition: opacity 0.22s ease;
}

.track-group--mvp {
  border-top: 2.5px solid var(--accent-primary);
  background-color: rgba(240, 253, 250, 0.45);
}

.track-group--prod {
  border-top: 2.5px solid var(--ink-primary);
}

.track-group.is-muted {
  opacity: 0.46;
}

.track-group.is-muted:hover {
  opacity: 0.85;
}

.track-group-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 12px;
}

.track-code {
  display: inline-block;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
  margin-right: 8px;
}

.track-group--mvp .track-code {
  color: var(--accent-primary);
}

.track-title {
  font-family: var(--font-display);
  font-size: 0.94rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.track-tagline {
  font-size: 0.79rem;
  color: var(--ink-muted);
  margin-top: 2px;
  line-height: 1.5;
}

.track-progress {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--ink-secondary);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  flex-shrink: 0;
}

.track-group--mvp .track-progress {
  color: var(--accent-primary);
  border-color: var(--accent-primary-border);
}

.track-pills {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.step-pill {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-height: 66px;
  text-align: left;
  padding: 11px 12px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
}

.step-pill:hover {
  border-color: var(--border-strong);
  transform: translateY(-1px);
}

.step-pill.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
  box-shadow: 0 10px 20px -12px rgba(24, 24, 27, 0.42);
}

.step-pill--mvp.is-active {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
}

.step-pill.is-complete:not(.is-active) {
  border-color: var(--synthesis-border);
  background-color: var(--synthesis-bg);
}

.step-pill-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
}

.step-index,
.step-progress {
  font-size: 0.69rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.step-pill.is-active .step-index,
.step-pill.is-active .step-progress {
  color: rgba(255, 255, 255, 0.8);
}

.step-pill.is-complete:not(.is-active) .step-progress {
  color: var(--accent-primary);
}

.step-pill-title {
  font-family: var(--font-display);
  font-size: 0.87rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.step-pill.is-active .step-pill-title {
  color: #ffffff;
}

/* Stage card */
.stages-container {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.stage-card {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: 30px 32px;
  box-shadow: var(--shadow-card);
}

.stage-card-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding-bottom: 22px;
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: 22px;
}

.stage-meta-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 7px;
}

.stage-code {
  display: inline-block;
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--accent-primary);
  letter-spacing: 0.06em;
}

.stage-tier-pill {
  display: inline-flex;
  align-items: center;
  font-size: 0.73rem;
  font-weight: 600;
  padding: 2px 10px;
  border-radius: var(--radius-pill);
}

.stage-tier-pill--mvp {
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
}

.stage-tier-pill--prod {
  color: var(--ink-secondary);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-strong);
}

.stage-title {
  font-size: clamp(1.32rem, 2.2vw, 1.56rem);
  font-weight: 700;
  margin-bottom: 6px;
}

.stage-subtitle {
  font-size: 0.94rem;
  color: var(--ink-muted);
}

.stage-cites {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.stage-cites-label {
  font-size: 0.74rem;
  color: var(--ink-muted);
}

.cite-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.stage-framing {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 26px;
}

.framing-cell {
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 16px 18px;
}

.framing-kicker {
  display: block;
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--accent-primary);
  margin-bottom: 6px;
}

.framing-cell p {
  font-size: 0.91rem;
  line-height: 1.72;
  color: var(--ink-primary);
}

.stage-body-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  gap: 24px;
  align-items: start;
}

.stage-col {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.pillar-block {
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 20px 22px;
  background-color: var(--surface-canvas);
}

.pillar-head-split {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.pillar-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-family: var(--font-display);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin-bottom: 16px;
}

.pillar-head-split .pillar-title {
  margin-bottom: 0;
}

.pillar-idx {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-strong);
  color: var(--ink-primary);
  font-size: 0.75rem;
  font-weight: 600;
  flex-shrink: 0;
}

.pillar-idx--accept {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.pillar-idx--warn {
  background-color: var(--risk-ink);
  border-color: var(--risk-ink);
  color: #ffffff;
}

/* Ordered actions */
.ordered-actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ordered-actions li {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  font-size: 0.91rem;
  line-height: 1.72;
  color: var(--ink-secondary);
}

.act-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background-color: var(--surface-card);
  border: 1px solid var(--border-strong);
  color: var(--ink-primary);
  font-size: 0.72rem;
  font-weight: 600;
  flex-shrink: 0;
  margin-top: 3px;
}

/* Minimal Agent Loop Pseudocode Block (Stage 01) */
.pseudocode-block {
  border: 1px solid var(--accent-primary-border);
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  padding: 18px 20px;
}

.pseudo-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 12px;
}

.pseudo-badge {
  display: inline-block;
  width: fit-content;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 2px 9px;
  border-radius: var(--radius-pill);
}

.pseudo-title {
  font-family: var(--font-display);
  font-size: 0.96rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.pseudo-code-plate {
  background-color: var(--ink-primary);
  border-radius: var(--radius-sm);
  padding: 14px 16px;
  overflow-x: auto;
  max-width: 100%;
}

.pseudo-lines {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: max-content;
}

.pseudo-line {
  display: flex;
  align-items: baseline;
  gap: 12px;
  font-size: 0.78rem;
  line-height: 1.55;
}

.pseudo-ln {
  color: #71717a;
  user-select: none;
  flex-shrink: 0;
  width: 20px;
  text-align: right;
}

.pseudo-src {
  font-family: var(--font-mono);
  color: #f4f4f5;
  white-space: pre;
  flex: 1;
}

.pseudo-tag {
  font-family: var(--font-sans);
  font-size: 0.69rem;
  font-weight: 500;
  color: #5eead4;
  background-color: rgba(15, 118, 110, 0.28);
  border: 1px solid rgba(94, 234, 212, 0.24);
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
  flex-shrink: 0;
}

.pseudo-caption {
  margin-top: 10px;
  font-size: 0.84rem;
  line-height: 1.65;
  color: var(--ink-secondary);
}

/* Modules: hairline border-top rows instead of over-nested boxes */
.modules-list {
  display: flex;
  flex-direction: column;
}

.module-box {
  padding: 14px 0;
  border-top: 1px solid var(--border-subtle);
}

.module-box:first-child {
  padding-top: 2px;
  border-top: none;
}

.module-name {
  display: block;
  font-size: 0.92rem;
  color: var(--ink-primary);
  margin-bottom: 5px;
}

.module-resp {
  font-size: 0.87rem;
  line-height: 1.66;
  color: var(--ink-secondary);
  margin-bottom: 7px;
}

.module-contract {
  font-size: 0.76rem;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  line-height: 1.5;
}

/* Acceptance block */
.acceptance-block {
  background-color: var(--synthesis-bg);
  border-color: var(--synthesis-border);
}

.accept-counter {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--accent-primary);
}

.accept-hint {
  font-size: 0.84rem;
  color: var(--ink-secondary);
  margin: 10px 0 14px;
}

.checklist {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.check-item {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  min-height: var(--tap-min);
  cursor: pointer;
  padding: 11px 13px;
  border-radius: var(--radius-sm);
  background-color: rgba(255, 255, 255, 0.86);
  border: 1px solid var(--synthesis-border);
}

.check-item:hover {
  background-color: #ffffff;
}

.check-item input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}

.check-box {
  width: 19px;
  height: 19px;
  border-radius: 5px;
  border: 1.5px solid var(--accent-primary);
  background-color: #ffffff;
  flex-shrink: 0;
  margin-top: 3px;
  position: relative;
  transition: background-color 0.16s ease;
}

.check-item.is-checked .check-box {
  background-color: var(--accent-primary);
}

.check-item.is-checked .check-box::after {
  content: '';
  position: absolute;
  left: 5px;
  top: 2px;
  width: 5px;
  height: 9px;
  border: solid #ffffff;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

.check-text {
  font-size: 0.89rem;
  line-height: 1.66;
  color: var(--ink-primary);
}

.check-item.is-checked .check-text {
  color: var(--ink-muted);
  text-decoration: line-through;
  text-decoration-color: rgba(15, 118, 110, 0.45);
}

/* Anti-patterns */
.antipattern-block {
  background-color: var(--risk-bg);
  border-color: var(--risk-border);
}

.warn-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.warn-list li {
  position: relative;
  padding-left: 16px;
  font-size: 0.88rem;
  line-height: 1.68;
  color: #881337;
}

.warn-list li::before {
  content: '×';
  position: absolute;
  left: 0;
  top: 0;
  font-weight: 700;
  color: var(--risk-ink);
}

/* Stage footer nav */
.stage-footer-nav {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 26px;
  padding-top: 20px;
  border-top: 1px solid var(--border-subtle);
}

.step-nav-btn {
  min-height: var(--tap-min);
  padding: 9px 18px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-primary);
  font-size: 0.88rem;
  font-weight: 600;
}

.step-nav-btn:hover:not(:disabled) {
  background-color: var(--surface-subtle);
}

.step-nav-btn--next:not(:disabled) {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.step-nav-btn--next:hover:not(:disabled) {
  background-color: var(--accent-primary-hover);
  border-color: var(--accent-primary-hover);
}

.step-nav-btn:disabled {
  opacity: 0.36;
  cursor: not-allowed;
}

.step-nav-indicator {
  font-size: 0.84rem;
  color: var(--ink-muted);
}

/* Summary Matrix */
.matrix-section {
  margin-top: 44px;
}

.matrix-title {
  font-family: var(--font-display);
  font-size: 1.2rem;
  font-weight: 700;
  margin-bottom: 16px;
}

.matrix-row {
  cursor: pointer;
}

.matrix-row.is-current td {
  background-color: var(--accent-primary-soft);
}

.stage-col-cell {
  white-space: nowrap;
}

.matrix-tier-tag {
  display: inline-block;
  font-size: 0.68rem;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  margin-right: 7px;
  vertical-align: middle;
}

.matrix-tier-tag--mvp {
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
}

.matrix-tier-tag--prod {
  color: var(--ink-secondary);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-strong);
}

@media (max-width: 1080px) {
  .stepper-tracks {
    grid-template-columns: 1fr;
  }

  .stage-body-grid {
    grid-template-columns: 1fr;
  }

  .roadmap-controls {
    align-items: flex-start;
    width: 100%;
  }

  .controls-row {
    justify-content: flex-start;
  }
}

@media (max-width: 768px) {
  .track-pills {
    grid-template-columns: 1fr;
  }

  .stage-framing {
    grid-template-columns: 1fr;
  }

  .stage-card {
    padding: 20px 18px;
  }

  .stage-cites {
    align-items: flex-start;
  }

  .progress-pair,
  .controls-row,
  .mode-switch {
    width: 100%;
  }

  .progress-pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .check-summary {
    justify-content: center;
  }

  .tier-switch {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .mode-switch:not(.tier-switch) {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .mode-btn {
    min-height: var(--tap-min);
    padding: 6px 8px;
    font-size: 0.78rem;
  }

  .stage-footer-nav {
    flex-wrap: wrap;
  }
}
</style>
