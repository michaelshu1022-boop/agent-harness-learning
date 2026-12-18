<script setup>
import { ref, computed, nextTick } from 'vue'
import gsap from 'gsap'
import { MENTAL_MODEL_LAYERS } from '../data/part1Data'

const selectedLayerId = ref('loop-tools')
const detailPanelRef = ref(null)

const selectedLayer = computed(
  () => MENTAL_MODEL_LAYERS.find((item) => item.id === selectedLayerId.value) || MENTAL_MODEL_LAYERS[0]
)

const selectLayer = async (id) => {
  if (id === selectedLayerId.value) return
  selectedLayerId.value = id
  await nextTick()
  if (detailPanelRef.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.fromTo(
      detailPanelRef.value,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.36, ease: 'power4.out' }
    )
  }
}
</script>

<template>
  <section id="top" class="hero">
    <div class="container">
      <div class="hero-grid">
        <div class="hero-copy">
          <p class="hero-kicker mono hero-anim">AGENT HARNESS · 技术学习专著</p>
          <h1 class="hero-title hero-anim">
            Agent Harness
            <span class="title-inline-chip mono" aria-hidden="true">Model + Harness</span>
            学习指南
          </h1>
          <p class="hero-lead hero-anim">
            同一个大模型，在聊天框里只能“给你提建议”，装上 <strong>Agent Harness</strong> 后就能自己读代码、跑命令、看报错、反复改到测试通过——Harness 就是包裹在模型之外、让它安全干活的运行时与控制外骨骼。
          </p>
          <p class="hero-scope hero-anim">
            本指南串联“从懂原理到亲手做出”的完整闭环：先建立概念直觉并附一手来源核验，再以动态消息栈拆解<strong>7 步执行闭环</strong>，梳理区分 <strong>MVP 与生产进阶</strong> 的设计路线，解剖极简派标杆 <strong>Pi Agent</strong>，最后通过场景裁剪、约 <strong>220 行零框架 TypeScript 最小内核</strong>、红队攻防对照与 <code>HARNESS_SPEC.md</code> 导出一站式开工。
          </p>

          <!-- Stitch CTA Restraint: Single Primary CTA -->
          <div class="hero-actions hero-anim">
            <a href="#part-1" class="btn-primary">开始系统学习</a>
          </div>

          <div class="hero-toc hero-anim" aria-label="本页章节导览">
            <a href="#part-1" class="toc-link"><span class="mono">01</span> 核心认知与来源对照</a>
            <a href="#execution-flow" class="toc-link"><span class="mono">FLOW</span> 7 步端到端执行链路</a>
            <a href="#playground" class="toc-link"><span class="mono">PLAY</span> 交互沙盒与模型调用可视化</a>
            <a href="#part-2" class="toc-link"><span class="mono">02</span> 从零到一设计与验收</a>
            <a href="#part-3" class="toc-link"><span class="mono">03</span> 彻底吃透 Pi Agent</a>
            <a href="#part-4" class="toc-link toc-link--capstone"><span class="mono">04</span> 动手打造最小 Harness</a>
          </div>
        </div>

        <aside class="hero-blueprint hero-anim" aria-label="Agent 组成公式与分层心智模型">
          <div class="equation-box">
            <span class="equation-label mono">CORE IDENTITY · 核心组成公式</span>
            <div class="equation-row">
              <span class="eq-term eq-agent">Agent</span>
              <span class="eq-op">=</span>
              <span class="eq-term eq-model">Model<small>推理大脑</small></span>
              <span class="eq-op">+</span>
              <span class="eq-term eq-harness">Harness<small>运行时与控制系统</small></span>
            </div>
          </div>

          <div class="layer-explorer">
            <div class="explorer-header">
              <div class="explorer-title-group">
                <span class="mono explorer-title">交互心智模型 · 点击检视各层边界</span>
                <span class="explorer-meta-pill">教学综合模型 · 跨资料提炼</span>
              </div>
              <span class="explorer-loop mono">Reason → Act → Observe → Guard</span>
            </div>

            <div class="layer-stack" role="tablist" aria-label="Agent Harness 架构层级">
              <button
                v-for="layer in MENTAL_MODEL_LAYERS"
                :key="layer.id"
                type="button"
                role="tab"
                :aria-selected="selectedLayerId === layer.id"
                class="layer-item"
                :class="{
                  'is-selected': selectedLayerId === layer.id,
                  'is-core': layer.id === 'model',
                }"
                @click="selectLayer(layer.id)"
              >
                <span class="layer-order mono">{{ layer.order }}</span>
                <span class="layer-name">{{ layer.name }}</span>
                <span class="layer-role">{{ layer.role }}</span>
              </button>
            </div>

            <div ref="detailPanelRef" class="layer-detail" role="tabpanel">
              <div class="detail-top">
                <strong class="detail-title">{{ selectedLayer.name }}</strong>
                <span class="detail-tag">{{ selectedLayer.scopeTag }}</span>
              </div>
              <p class="detail-summary">{{ selectedLayer.summary }}</p>
              <p class="detail-missing">
                <span class="missing-label">缺少这一层会怎样：</span>{{ selectedLayer.withoutIt }}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  </section>
</template>

<style scoped>
.hero {
  padding: clamp(2.1rem, 4vw, 3.5rem) 0 clamp(3rem, 5.5vw, 4.75rem);
}

.hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  gap: clamp(2rem, 4.5vw, 4rem);
  align-items: start;
}

.hero-kicker {
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--accent-primary);
  margin-bottom: 16px;
}

.hero-title {
  font-size: clamp(2.1rem, 3.6vw, 3.1rem);
  font-weight: 700;
  line-height: 1.18;
  letter-spacing: -0.03em;
  text-wrap: balance;
  margin-bottom: 22px;
}

/* Signature Stitch inline visual punctuation at type-height */
.title-inline-chip {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  font-size: 0.36em;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 0.38em 0.72em;
  border-radius: var(--radius-pill);
  margin: 0 0.16em;
  transform: translateY(-0.14em);
}

.hero-lead {
  font-size: 1.08rem;
  line-height: 1.82;
  color: var(--ink-primary);
  max-width: var(--measure-prose);
  margin-bottom: 14px;
}

.hero-scope {
  font-size: 0.96rem;
  line-height: 1.82;
  color: var(--ink-secondary);
  max-width: var(--measure-prose);
  margin-bottom: 28px;
}

.hero-scope code {
  font-family: var(--font-mono);
  font-size: 0.86em;
  color: var(--ink-primary);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  padding: 1px 6px;
  border-radius: 5px;
}

.hero-actions {
  margin-bottom: 28px;
}

.btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 12px 26px;
  border-radius: var(--radius-sm);
  background-color: var(--accent-primary);
  color: #ffffff;
  border: 1px solid var(--accent-primary);
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: 0.01em;
}

.btn-primary:hover {
  background-color: var(--accent-primary-hover);
  border-color: var(--accent-primary-hover);
  color: #ffffff;
  transform: translateY(-1px);
}

.hero-toc {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 18px;
  padding-top: 20px;
  border-top: 1px solid var(--border-subtle);
  max-width: 560px;
}

.toc-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  font-size: 0.86rem;
  font-weight: 500;
  color: var(--ink-secondary);
}

.toc-link span {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--accent-primary);
}

.toc-link:hover {
  color: var(--ink-primary);
}

.toc-link--capstone {
  color: var(--ink-primary);
  font-weight: 600;
}

.toc-link--capstone:hover {
  color: var(--accent-primary);
}

.toc-link--muted,
.toc-link--muted span {
  color: var(--ink-muted);
}

/* Blueprint panel */
.hero-blueprint {
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: 26px;
  box-shadow: var(--shadow-card);
}

.equation-box {
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 16px 18px;
  margin-bottom: 20px;
}

.equation-label {
  display: block;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
  margin-bottom: 10px;
}

.equation-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.eq-term {
  display: inline-flex;
  flex-direction: column;
  padding: 7px 13px;
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.25;
}

.eq-term small {
  font-family: var(--font-sans);
  font-size: 0.72rem;
  font-weight: 500;
  opacity: 0.84;
  margin-top: 2px;
}

.eq-agent {
  background-color: var(--ink-primary);
  color: #ffffff;
}

.eq-model {
  background-color: var(--surface-card);
  color: var(--ink-primary);
  border: 1px solid var(--border-strong);
}

.eq-harness {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  border: 1px solid var(--accent-primary-border);
}

.eq-op {
  font-family: var(--font-mono);
  font-weight: 600;
  color: var(--ink-muted);
}

.explorer-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.explorer-title-group {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.explorer-title {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--ink-secondary);
}

.explorer-meta-pill {
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--synthesis-ink);
  background-color: var(--synthesis-badge-bg);
  border: 1px solid var(--synthesis-border);
  padding: 1px 8px;
  border-radius: var(--radius-pill);
}

.explorer-loop {
  font-size: 0.72rem;
  color: var(--accent-primary);
}

.layer-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.layer-item {
  display: grid;
  grid-template-columns: 50px minmax(0, 1fr);
  grid-template-rows: auto auto;
  column-gap: 12px;
  align-items: center;
  min-height: 54px;
  text-align: left;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
}

.layer-item:hover {
  border-color: var(--border-strong);
  background-color: var(--surface-hover);
}

.layer-item.is-selected {
  background-color: var(--accent-primary-soft);
  border-color: var(--accent-primary);
}

.layer-item.is-core.is-selected {
  background-color: var(--surface-subtle);
  border-color: var(--ink-primary);
}

.layer-order {
  grid-row: 1 / 3;
  align-self: center;
  font-size: 0.73rem;
  font-weight: 600;
  color: var(--ink-muted);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  text-align: center;
  padding: 4px 0;
}

.layer-item.is-selected .layer-order {
  color: var(--accent-primary);
  border-color: var(--accent-primary-border);
}

.layer-item.is-core.is-selected .layer-order {
  color: var(--ink-primary);
  border-color: var(--ink-primary);
}

.layer-name {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--ink-primary);
}

.layer-role {
  font-size: 0.8rem;
  color: var(--ink-muted);
}

.layer-detail {
  padding: 16px 18px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
}

.detail-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.detail-title {
  font-size: 0.94rem;
  color: var(--ink-primary);
}

.detail-tag {
  font-size: 0.74rem;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background-color: var(--surface-subtle);
  color: var(--ink-secondary);
}

.detail-summary {
  font-size: 0.88rem;
  line-height: 1.72;
  margin-bottom: 10px;
}

.detail-missing {
  font-size: 0.85rem;
  line-height: 1.66;
  color: var(--risk-ink);
  background-color: var(--risk-bg);
  border: 1px solid var(--risk-border);
  border-radius: var(--radius-sm);
  padding: 8px 12px;
}

.missing-label {
  font-weight: 600;
}

@media (max-width: 960px) {
  .hero-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .title-inline-chip {
    display: inline-flex;
    margin: 6px 0 2px;
    transform: none;
  }

  .btn-primary {
    width: 100%;
  }

  .hero-toc {
    grid-template-columns: 1fr;
  }

  .hero-blueprint {
    padding: 18px;
  }
}
</style>
