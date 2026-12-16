<script setup>
import { ref, computed, nextTick, watch, onMounted } from 'vue'
import gsap from 'gsap'
import CiteLink from './CiteLink.vue'
import { PART2_META, BUILD_STAGES } from '../data/part2Data'

const STORAGE_KEY = 'agent-harness-acceptance-checks-v1'

const viewMode = ref('step') // 'step' | 'all'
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

const activeStage = computed(() => BUILD_STAGES[activeStageIndex.value])

const visibleStages = computed(() =>
  viewMode.value === 'all' ? BUILD_STAGES : [activeStage.value]
)

const totalChecks = computed(() =>
  BUILD_STAGES.reduce((acc, stage) => acc + stage.acceptance.length, 0)
)

const completedChecks = computed(() =>
  Object.values(checkedMap.value).filter(Boolean).length
)

const stageCheckedCount = (stage) =>
  stage.acceptance.filter((_, idx) => checkedMap.value[`${stage.id}-${idx}`]).length

const toggleCheck = (stageId, idx) => {
  const key = `${stageId}-${idx}`
  checkedMap.value[key] = !checkedMap.value[key]
}

const selectStage = async (idx) => {
  if (idx === activeStageIndex.value && viewMode.value === 'step') return
  activeStageIndex.value = idx
  if (viewMode.value !== 'step') {
    viewMode.value = 'step'
  }
  await nextTick()
  if (stageDetailRef.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.fromTo(
      stageDetailRef.value,
      { opacity: 0, y: 16 },
      { opacity: 1, y: 0, duration: 0.42, ease: 'power4.out' }
    )
  }
}

const switchMode = async (mode) => {
  if (mode === viewMode.value) return
  viewMode.value = mode
  await nextTick()
  if (stageDetailRef.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.fromTo(
      stageDetailRef.value,
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.38, ease: 'power4.out' }
    )
  }
}
</script>

<template>
  <section id="part-2" class="section-block reveal-section">
    <div class="container">
      <header class="section-header">
        <span class="section-eyebrow">PART 02 · 从零到一设计路线</span>
        <h2 class="section-title">如何从零到一实现自己的 Agent Harness</h2>
        <p class="section-lead">{{ PART2_META.principle }}</p>
      </header>

      <!-- Scope notice + view mode & checklist progress -->
      <div class="roadmap-bar">
        <div class="scope-notice">
          <span class="notice-tag mono">DESIGN ONLY · 无实现代码</span>
          <p class="notice-text">{{ PART2_META.noCodeNotice }}</p>
        </div>

        <div class="roadmap-controls">
          <div class="check-summary" aria-label="验收项学习进度">
            <span class="mono check-count">{{ completedChecks }} / {{ totalChecks }}</span>
            <span class="check-label">项验收标准已勾核</span>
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
              全景展开（6 阶段）
            </button>
          </div>
        </div>
      </div>

      <!-- Horizontal Stage Stepper -->
      <div class="stepper-rail" role="tablist" aria-label="从零到一六个建设阶段">
        <button
          v-for="(stage, idx) in BUILD_STAGES"
          :key="stage.id"
          type="button"
          role="tab"
          :aria-selected="viewMode === 'step' && activeStageIndex === idx"
          class="step-pill"
          :class="{
            'is-active': viewMode === 'step' && activeStageIndex === idx,
            'is-complete': stageCheckedCount(stage) === stage.acceptance.length,
          }"
          @click="selectStage(idx)"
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

      <!-- Stage Detail Cards -->
      <div ref="stageDetailRef" class="stages-container">
        <article
          v-for="stage in visibleStages"
          :key="stage.id"
          class="stage-card"
        >
          <div class="stage-card-head">
            <div class="stage-title-group">
              <span class="stage-code mono">STAGE {{ stage.index }} · {{ stage.phaseTag }}</span>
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
            <!-- Left column: Actions & Modules -->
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
              :disabled="activeStageIndex === 0"
              @click="selectStage(activeStageIndex - 1)"
            >
              ← 上一阶段
            </button>
            <span class="step-nav-indicator mono">
              {{ activeStageIndex + 1 }} / {{ BUILD_STAGES.length }}
            </span>
            <button
              type="button"
              class="step-nav-btn step-nav-btn--next"
              :disabled="activeStageIndex === BUILD_STAGES.length - 1"
              @click="selectStage(activeStageIndex + 1)"
            >
              下一阶段 →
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
                <th>阶段</th>
                <th>核心目标</th>
                <th>关键模块</th>
                <th>核心验收抓手</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(stage, idx) in BUILD_STAGES"
                :key="stage.id"
                class="matrix-row"
                @click="selectStage(idx)"
              >
                <td class="mono stage-col-cell">
                  <strong>{{ stage.index }}</strong> · {{ stage.phaseTag }}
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
.roadmap-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 18px;
  padding: 20px 24px;
  border-radius: var(--radius-lg);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  box-shadow: var(--shadow-card);
  margin-bottom: 24px;
}

.scope-notice {
  flex: 1 1 420px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.notice-tag {
  display: inline-block;
  width: fit-content;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 3px 10px;
  border-radius: var(--radius-pill);
}

.notice-text {
  font-size: 0.89rem;
  color: var(--ink-secondary);
  line-height: 1.66;
}

.roadmap-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}

.check-summary {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  min-height: var(--tap-min);
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--synthesis-bg);
  border: 1px solid var(--synthesis-border);
}

.check-count {
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--accent-primary);
}

.check-label {
  font-size: 0.81rem;
  color: var(--ink-secondary);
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
  padding: 6px 14px;
  border-radius: 6px;
  font-size: 0.84rem;
  font-weight: 500;
  color: var(--ink-secondary);
}

.mode-btn.is-active {
  background-color: var(--surface-card);
  color: var(--ink-primary);
  font-weight: 600;
  box-shadow: 0 2px 6px rgba(24, 24, 27, 0.08);
}

/* Stepper rail */
.stepper-rail {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 24px;
}

.step-pill {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 68px;
  text-align: left;
  padding: 13px 14px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
}

.step-pill:hover {
  border-color: var(--border-strong);
  transform: translateY(-2px);
}

.step-pill.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
  box-shadow: 0 12px 24px -12px rgba(24, 24, 27, 0.42);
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
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.step-pill.is-active .step-index,
.step-pill.is-active .step-progress {
  color: rgba(255, 255, 255, 0.78);
}

.step-pill.is-complete:not(.is-active) .step-progress {
  color: var(--accent-primary);
}

.step-pill-title {
  font-family: var(--font-display);
  font-size: 0.89rem;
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

.stage-code {
  display: inline-block;
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--accent-primary);
  letter-spacing: 0.06em;
  margin-bottom: 6px;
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

.stage-col-cell {
  white-space: nowrap;
}

@media (max-width: 1024px) {
  .stepper-rail {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .stage-body-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .stepper-rail {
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

  .roadmap-controls,
  .mode-switch {
    width: 100%;
  }

  .mode-switch {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .check-summary {
    width: 100%;
    justify-content: center;
  }
}
</style>
